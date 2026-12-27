'use strict';

const net = require('net');

const WRITE_PARAMETER = 3002;
const READ_PARAMETERS = 3003;
const READ_VALUES = 3004;
const READ_VISIBILITIES = 3005;

// The biggest known tables have about 1200 entries. Everything far beyond is not a Luxtronik.
const MAX_ENTRIES = 10000;

// Time in ms the heat pump gets to close its side of a finished connection
const CLOSE_TIMEOUT = 500;

/**
 * One tcp connection to the heat pump. All numbers on the wire are 32 bit big endian integers.
 */
class Connection {
    constructor(host, port, timeout) {
        this._buffer = Buffer.alloc(0);
        this._waiting = null;
        this._error = null;

        this._socket = net.createConnection({ host, port });
        this._socket.setTimeout(timeout);
        this._socket.on('data', (data) => {
            this._buffer = Buffer.concat([this._buffer, data]);
            this._serve();
        });
        this._socket.on('timeout', () => this._fail(new Error('Timeout: no response from heat pump at ' + host + ':' + port)));
        this._socket.on('error', (error) => this._fail(error));
        this._socket.on('close', () => this._fail(new Error('Connection closed by heat pump')));
    }

    send(numbers) {
        const buffer = Buffer.alloc(numbers.length * 4);
        numbers.forEach((number, index) => buffer.writeInt32BE(number, index * 4));
        this._socket.write(buffer);
    }

    receive(length) {
        return new Promise((resolve, reject) => {
            this._waiting = { length, resolve, reject };
            this._serve();
        });
    }

    async receiveInt() {
        return (await this.receive(4)).readInt32BE(0);
    }

    // Resolves when the connection is really closed, because the heat pump can handle only a few connections
    close() {
        return new Promise((resolve) => {
            if (this._socket.closed) {
                return resolve();
            }
            const giveUp = setTimeout(() => this._socket.destroy(), CLOSE_TIMEOUT);
            this._socket.once('close', () => {
                clearTimeout(giveUp);
                resolve();
            });
            this._socket.end();
        });
    }

    _serve() {
        if (this._waiting === null) {
            return;
        }
        const { length, resolve, reject } = this._waiting;
        if (this._buffer.length >= length) {
            const data = this._buffer.subarray(0, length);
            this._buffer = this._buffer.subarray(length);
            this._waiting = null;
            resolve(data);
        } else if (this._error !== null) {
            this._waiting = null;
            reject(this._error);
        }
    }

    _fail(error) {
        if (this._error === null) {
            this._error = error;
        }
        this._socket.destroy();
        this._serve();
    }
}

async function withConnection(target, task) {
    const connection = new Connection(target.host, target.port, target.timeout);
    try {
        return await task(connection);
    } finally {
        await connection.close();
    }
}

async function expectEcho(connection, command) {
    const echo = await connection.receiveInt();
    if (echo !== command) {
        throw new Error('Unexpected response from heat pump: expected ' + command + ', got ' + echo);
    }
}

async function readTable(connection, command) {
    connection.send([command, 0]);
    await expectEcho(connection, command);
    const status = command === READ_VALUES ? await connection.receiveInt() : 0;
    const count = await connection.receiveInt();
    if (count < 0 || count > MAX_ENTRIES) {
        throw new Error('Unexpected number of entries in response to ' + command + ': ' + count);
    }
    // visibilities are 8 bit values, all others 32 bit
    const payload = await connection.receive(command === READ_VISIBILITIES ? count : count * 4);
    return { status, payload };
}

function readAll(target) {
    return withConnection(target, async (connection) => {
        let parameters = await readTable(connection, READ_PARAMETERS);
        const values = await readTable(connection, READ_VALUES);
        if (values.status > 0) {
            // Someone else changed a parameter since the last request. The values are fine, but the parameters may be outdated.
            parameters = await readTable(connection, READ_PARAMETERS);
        }
        const visibilities = await readTable(connection, READ_VISIBILITIES);
        return { parameters: parameters.payload, values: values.payload, visibilities: visibilities.payload };
    });
}

function writeParameter(target, parameter, value) {
    return withConnection(target, async (connection) => {
        connection.send([WRITE_PARAMETER, parameter, value]);
        await expectEcho(connection, WRITE_PARAMETER);
        const echo = await connection.receiveInt();
        if (echo < 0) {
            throw new Error('Heat pump rejected writing of parameter ' + parameter);
        }
        return echo;
    });
}

module.exports = { readAll, writeParameter };
