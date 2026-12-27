'use strict';

const assert = require('node:assert/strict');
const { test, beforeEach, afterEach } = require('node:test');

const luxtronik = require('../luxtronik');
const FakeHeatpump = require('./helpers/heatpump');

let heatpump;

beforeEach(async () => {
    heatpump = await new FakeHeatpump().start();
});

afterEach(() => heatpump.stop());

const connect = (options) => luxtronik.createConnection('127.0.0.1', heatpump.port, { timeout: 200, ...options });

const read = (pump) => new Promise((resolve, reject) => pump.read((error, data) => (error ? reject(error) : resolve(data))));

test('reads values and parameters of a recorded heat pump', async () => {
    const { values, parameters, additional } = await read(connect());

    assert.equal(values.temperature_supply, heatpump.values[10] / 10);
    assert.equal(values.temperature_outside, heatpump.values[15] / 10);
    assert.match(values.firmware, /^V\d\.\d+/);
    assert.equal(values.errors.length, 5);
    assert.equal(parameters.warmwater_temperature, heatpump.parameters[2] / 10);
    assert.equal(parameters.heatingOperationTimerTableWeek.length, 3);
    assert.equal(typeof additional.reading_calculated_time_ms, 'number');
    assert.deepEqual(
        heatpump.requests.map(([command]) => command),
        [3003, 3004, 3005],
    );
});

test('never returns undefined or NaN', async () => {
    const { values, parameters } = await read(connect());
    for (const [name, value] of Object.entries({ ...values, ...parameters })) {
        assert.ok(value !== undefined && !Number.isNaN(value), name);
    }
});

test('response may arrive in arbitrary small pieces', async () => {
    const expected = await read(connect());
    heatpump.send = async (socket, data) => {
        socket.setNoDelay(true);
        for (let position = 0; position < data.length; position += 333) {
            socket.write(data.subarray(position, position + 333));
            await new Promise(setImmediate);
        }
    };
    const { values, parameters } = await read(connect());
    assert.deepEqual(values, expected.values);
    assert.deepEqual(parameters, expected.parameters);
});

test('readRaw returns all numbers', async () => {
    const data = await new Promise((resolve, reject) => connect().readRaw((error, result) => (error ? reject(error) : resolve(result))));
    assert.deepEqual(JSON.parse(data.values), heatpump.values);
    assert.deepEqual(JSON.parse(data.parameters), heatpump.parameters);
});

test('hides values which are not visible at the heat pump', async () => {
    heatpump.values[136] = 311;
    heatpump.values[137] = 298;
    heatpump.visibilities[210] = heatpump.visibilities[211] = 0;
    assert.equal((await read(connect())).values.temperature_mixer3_flow, 'no');

    heatpump.visibilities[210] = heatpump.visibilities[211] = 1;
    const { values } = await read(connect());
    assert.equal(values.temperature_mixer3_target, 31.1);
    assert.equal(values.temperature_mixer3_flow, 29.8);
});

test('reads power, energy and frequency of newer firmwares only', async () => {
    const old = await read(connect());
    assert.equal(old.values.thermal_power, 'no');
    assert.equal(old.values.electrical_power, 'no');
    assert.equal(old.values.compressor_frequency, 'no');
    assert.equal(old.values.electricalenergy_heating, 'no');

    while (heatpump.values.length < 269) heatpump.values.push(0);
    while (heatpump.parameters.length < 1140) heatpump.parameters.push(0);
    heatpump.values[231] = 52;
    heatpump.values[236] = 55;
    heatpump.values[257] = 4420;
    heatpump.values[268] = 730;
    heatpump.parameters[1136] = 12345;
    heatpump.parameters[1137] = 678;

    const { values } = await read(connect());
    assert.equal(values.compressor_frequency, 52);
    assert.equal(values.compressor_frequency_target, 55);
    assert.equal(values.thermal_power, 4420);
    assert.equal(values.electrical_power, 730);
    assert.equal(values.electricalenergy_heating, 1234.5);
    assert.equal(values.electricalenergy_warmwater, 67.8);
    assert.equal(values.electricalenergy_cooling, 0);
});

test('calculates the average runtime of the compressor', async () => {
    heatpump.values[56] = 77760940;
    heatpump.values[57] = 28621;
    heatpump.values[59] = 0;
    const { values } = await read(connect());
    assert.equal(values.minutes_per_start_compressor1, 45);
    assert.equal(values.minutes_per_start_compressor2, 'no');
});

test('reads the parameters again, if someone else changed them meanwhile', async () => {
    heatpump.status = 1;
    await read(connect());
    assert.deepEqual(
        heatpump.requests.map(([command]) => command),
        [3003, 3004, 3003, 3005],
    );
});

test('returns texts in the configured language', async () => {
    heatpump.values[117] = 1;
    heatpump.values[118] = 0;
    heatpump.values[119] = 1;
    heatpump.values[120] = 3660;
    const german = await read(connect());
    assert.equal(german.values.heatpump_state_string, 'Waermepumpe steht seit 1 Stunde und 1 Minute');
    assert.equal(german.values.heatpump_extendet_state_string, 'Keine Anforderung');
    const english = await read(connect({ language: 'en' }));
    assert.equal(english.values.heatpump_state_string, 'Heat pump idle for 1 hour and 1 minute');
    assert.equal(english.values.heatpump_extendet_state_string, 'No request');
    assert.throws(() => connect({ language: 'xx' }), /Unsupported language/);
});

test('plug in functions add own values', async () => {
    const { values, parameters } = await read(
        connect({
            onProcessValues: (heatpumpValues) => ({ own_value: heatpumpValues[10] }),
            onProcessParameters: (heatpumpParameters) => ({ own_parameter: heatpumpParameters[1] }),
        }),
    );
    assert.equal(values.own_value, heatpump.values[10]);
    assert.equal(parameters.own_parameter, heatpump.parameters[1]);
});

test('uses one connection at a time', async () => {
    const pump = connect();
    const first = read(pump);
    await new Promise(setImmediate); // first job is running now
    const results = await Promise.all([first, read(pump), read(pump), read(pump)]);
    assert.equal(results.length, 4);
    assert.equal(heatpump.maxOpenConnections, 1);
    // the three waiting reads share one result
    assert.equal(heatpump.connections, 2);
});

test('error: heat pump is offline', async () => {
    const pump = connect();
    await heatpump.stop();
    await assert.rejects(read(pump), { code: 'ECONNREFUSED' });
    heatpump = await new FakeHeatpump().start();
});

test('error: heat pump does not respond, next read works', async () => {
    const pump = connect();
    heatpump.respond = () => null;
    await assert.rejects(read(pump), /Timeout/);
    heatpump.respond = null;
    assert.ok((await read(pump)).values);
});

test('error: connection is closed in the middle of a response', async () => {
    heatpump.respond = (request, socket) => {
        socket.end(FakeHeatpump.encode([3003, 1086, 1, 2, 3]));
    };
    await assert.rejects(read(connect()), /Connection closed/);
});

test('heat pump keeps the finished connection open', async () => {
    heatpump.allowHalfOpen = true;
    const pump = connect();
    await read(pump);
    assert.ok((await read(pump)).values);
});

test('error: connection reset', async () => {
    heatpump.respond = (request, socket) => {
        socket.resetAndDestroy();
    };
    await assert.rejects(read(connect()));
});

test('error: garbage instead of a response', async () => {
    heatpump.respond = () => Buffer.from('HTTP/1.1 400 Bad Request\r\n\r\n');
    await assert.rejects(read(connect()), /Unexpected response/);
    heatpump.respond = () => FakeHeatpump.encode([3003, -5]);
    await assert.rejects(read(connect()), /Unexpected number of entries/);
});

test('error: too few parameters', async () => {
    heatpump.parameters.length = 10;
    await assert.rejects(read(connect()));
});

test('calls back exactly once', async () => {
    let calls = 0;
    heatpump.respond = (request, socket) => {
        socket.resetAndDestroy();
    };
    await new Promise((resolve) => {
        connect().read(() => {
            calls++;
            setTimeout(resolve, 300);
        });
    });
    assert.equal(calls, 1);
});
