'use strict';

const assert = require('node:assert/strict');
const { test, beforeEach, afterEach } = require('node:test');

const luxtronik = require('../luxtronik');
const FakeHeatpump = require('./helpers/heatpump');

let heatpump;
let pump;

beforeEach(async () => {
    heatpump = await new FakeHeatpump().start();
    pump = luxtronik.createConnection('127.0.0.1', heatpump.port, { timeout: 200 });
});

afterEach(() => heatpump.stop());

const call = (method, ...args) => new Promise((resolve, reject) => pump[method](...args, (error, data) => (error ? reject(error) : resolve(data))));

const written = () => heatpump.requests.filter(([command]) => command === 3002).map(([, parameter, value]) => [parameter, value]);

// Expected telegrams. A mistake here ends up in the settings of a real heat pump.
const telegrams = [
    ['heating_target_temperature', -1.5, 1, -15],
    ['warmwater_target_temperature', 48, 2, 480],
    ['heating_operation_mode', 4, 3, 4],
    ['warmwater_operation_mode', 0, 4, 0],
    ['heating_curve_end_point', 26.5, 11, 265],
    ['heating_curve_parallel_offset', 20.5, 12, 205],
    ['deltaHeatingReduction', -5, 13, -50],
    ['mk1_curve_end_point', 27, 14, 270],
    ['mk1_curve_parallel_offset', 27, 15, 270],
    ['deltaMk1Reduction', -2, 16, -20],
    ['thermal_desinfection_on_monday', 1, 20, 1],
    ['thermal_desinfection_on_tuesday', 1, 21, 1],
    ['thermal_desinfection_on_wednesday', 1, 22, 1],
    ['thermal_desinfection_on_thursday', 1, 23, 1],
    ['thermal_desinfection_on_friday', 1, 24, 1],
    ['thermal_desinfection_on_saturday', 1, 25, 1],
    ['thermal_desinfection_on_sunday', 1, 26, 1],
    ['thermal_desinfection_continuous_operation', 0, 27, 0],
    ['hotwater_temperature_hysteresis', 5, 74, 50],
    ['return_temperature_hysteresis', 1.5, 88, 15],
    ['temperature_ZWE_possible', -5, 90, -50],
    ['heating_temperature_outside_2nd_compressor', 5, 95, 50],
    ['hotwater_temperature_forerun_2nd_compressor', 50, 96, 500],
    ['temperature_hot_water_target', 52, 105, 520],
    ['cooling_operation_mode', 1, 108, 1],
    ['cooling_release_temp', 20, 110, 200],
    ['cooling_inlet_temp', 20, 132, 200],
    ['mk2_curve_end_point', 31, 141, 310],
    ['mk2_curve_parallel_offset', 26, 142, 260],
    ['deltaMk2Reduction', 0, 143, 0],
    ['temperature_supply_limit', 57, 149, 570],
    ['runDeaerate', 1, 158, 1],
    ['hotWaterCircPumpDeaerate', 1, 684, 1],
    ['solarPumpDeaerate', 1, 688, 1],
    ['mk3_curve_end_point', 31, 774, 310],
    ['mk3_curve_parallel_offset', 21, 775, 210],
    ['deltaMk3Reduction', 0, 776, 0],
    ['cooling_start', 12, 850, 12],
    ['cooling_stop', 12, 851, 12],
    ['heating_system_circ_pump_voltage_nominal', 10, 867, 1000],
    ['heating_system_circ_pump_voltage_minimal', 4.1, 868, 410],
];

test('every writable parameter is sent with correct number and scaling', async () => {
    assert.deepEqual(telegrams.map(([name]) => name).sort(), [...luxtronik.writableParameters].sort());
    for (const [name, value, parameter, raw] of telegrams) {
        heatpump.requests = [];
        assert.deepEqual(await call('write', name, value), { msg: 'write ok', echo: parameter }, name);
        assert.deepEqual(heatpump.requests, [[3002, parameter, raw]], name);
    }
});

test('limits values to a safe range', async () => {
    await call('write', 'warmwater_target_temperature', 90);
    await call('write', 'warmwater_target_temperature', 10);
    await call('write', 'temperature_supply_limit', 100);
    assert.deepEqual(written(), [
        [2, 650],
        [2, 300],
        [149, 750],
    ]);
});

test('accepts numeric strings and booleans for switches', async () => {
    await call('write', 'warmwater_target_temperature', '48.5');
    await call('write', 'heating_operation_mode', '4');
    await call('write', 'runDeaerate', true);
    assert.deepEqual(written(), [
        [2, 485],
        [3, 4],
        [158, 1],
    ]);
});

test('never sends invalid values', async () => {
    for (const value of [undefined, null, NaN, Infinity, '', ' ', 'warm', {}, [], true]) {
        await assert.rejects(call('write', 'warmwater_target_temperature', value), /Wrong data/);
        await assert.rejects(call('write', 'heating_operation_mode', value), /Wrong data/);
    }
    await assert.rejects(call('write', 'heating_operation_mode', 5), /Wrong data/);
    await assert.rejects(call('write', 'heating_operation_mode', 1.5), /Wrong data/);
    await assert.rejects(call('write', 'unknown', 1), /unknown parameter/);
    await assert.rejects(call('write', 'toString', 1), /unknown parameter/);
    assert.equal(heatpump.connections, 0);
});

test('writeRaw sends the value unchanged', async () => {
    assert.deepEqual(await call('writeRaw', 507, 32400), { msg: 'write ok', echo: 507 });
    assert.deepEqual(written(), [[507, 32400]]);
});

test('writeRaw never sends invalid values', async () => {
    await assert.rejects(call('writeRaw', '507', 32400), /as number/);
    await assert.rejects(call('writeRaw', 507, '32400'), /as number/);
    await assert.rejects(call('writeRaw', 507, NaN), /out of range/);
    await assert.rejects(call('writeRaw', -1, 0), /out of range/);
    await assert.rejects(call('writeRaw', 1.5, 0), /out of range/);
    await assert.rejects(call('writeRaw', 507, 2 ** 31), /out of range/);
    assert.equal(heatpump.connections, 0);
});

test('callback is optional', async () => {
    pump.write('warmwater_target_temperature', 48);
    pump.writeRaw(507, 0);
    pump.write('unknown', 0);
    await call('write', 'heating_operation_mode', 0);
    assert.equal(written().length, 3);
});

test('error: heat pump rejects the parameter', async () => {
    heatpump.respond = () => FakeHeatpump.encode([3002, -1]);
    await assert.rejects(call('write', 'warmwater_target_temperature', 48), /rejected/);
});

test('error: unexpected or missing response', async () => {
    heatpump.respond = () => FakeHeatpump.encode([1, 2]);
    await assert.rejects(call('write', 'warmwater_target_temperature', 48), /Unexpected response/);
    heatpump.respond = () => null;
    await assert.rejects(call('write', 'warmwater_target_temperature', 48), /Timeout/);
});

test('reads and writes are executed in order', async () => {
    const before = call('read');
    const write = call('write', 'warmwater_target_temperature', 44);
    const after = call('read');
    await write;
    assert.notEqual((await before).parameters.warmwater_temperature, 44);
    assert.equal((await after).parameters.warmwater_temperature, 44);
    assert.equal(heatpump.maxOpenConnections, 1);
});
