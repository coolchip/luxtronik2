'use strict';

const fs = require('fs');
const net = require('net');
const path = require('path');

const loadTable = (command) => fs.readFileSync(path.join(__dirname, '..', 'data', String(command)));

/**
 * Simulates the byte api (port 8888/8889) of a heat pump. The tables are recorded from a real one.
 */
class FakeHeatpump {
    constructor() {
        const parameters = loadTable(3003);
        const values = loadTable(3004);
        this.parameters = Array.from({ length: parameters.readInt32BE(4) }, (_, i) => parameters.readInt32BE(8 + i * 4));
        this.values = Array.from({ length: values.readInt32BE(8) }, (_, i) => values.readInt32BE(12 + i * 4));
        this.visibilities = Array.from(loadTable(3005).subarray(8));

        this.requests = []; // everything received, one array of numbers per request
        this.connections = 0;
        this.openConnections = 0;
        this.maxOpenConnections = 0;
        this.status = 0; // status field of the next response to 3004
        this.respond = null; // set to a function to replace the regular response
        this.allowHalfOpen = false; // true: don't close the connection when the client does
        this.send = (socket, data) => socket.write(data);
    }

    async start() {
        this._sockets = new Set();
        this._server = net.createServer({ allowHalfOpen: true }, (socket) => this._serve(socket));
        await new Promise((resolve) => this._server.listen(0, '127.0.0.1', resolve));
        this.port = this._server.address().port;
        return this;
    }

    async stop() {
        this._sockets.forEach((socket) => socket.destroy());
        await new Promise((resolve) => this._server.close(resolve));
    }

    _serve(socket) {
        this._sockets.add(socket);
        this.connections++;
        this.openConnections++;
        this.maxOpenConnections = Math.max(this.maxOpenConnections, this.openConnections);
        socket.on('error', () => {});
        socket.on('end', () => this.allowHalfOpen || socket.end());
        socket.on('close', () => {
            this._sockets.delete(socket);
            this.openConnections--;
        });

        let buffer = Buffer.alloc(0);
        socket.on('data', (data) => {
            buffer = Buffer.concat([buffer, data]);
            for (;;) {
                const length = buffer.length >= 4 && buffer.readInt32BE(0) === 3002 ? 12 : 8;
                if (buffer.length < length) {
                    return;
                }
                const request = Array.from({ length: length / 4 }, (_, i) => buffer.readInt32BE(i * 4));
                buffer = buffer.subarray(length);
                this.requests.push(request);
                const response = this.respond ? this.respond(request, socket) : this._regularResponse(request);
                if (response) {
                    this.send(socket, response);
                }
            }
        });
    }

    _regularResponse([command, parameter, value]) {
        if (command === 3002) {
            this.parameters[parameter] = value;
            return FakeHeatpump.encode([3002, parameter]);
        }
        if (command === 3003) {
            return FakeHeatpump.encode([3003, this.parameters.length, ...this.parameters]);
        }
        if (command === 3004) {
            const status = this.status;
            this.status = 0;
            return FakeHeatpump.encode([3004, status, this.values.length, ...this.values]);
        }
        return Buffer.concat([FakeHeatpump.encode([3005, this.visibilities.length]), Buffer.from(this.visibilities)]);
    }

    static encode(numbers) {
        const buffer = Buffer.alloc(numbers.length * 4);
        numbers.forEach((number, index) => buffer.writeInt32BE(number, index * 4));
        return buffer;
    }
}

module.exports = FakeHeatpump;
