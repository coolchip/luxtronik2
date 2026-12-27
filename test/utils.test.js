'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');

const { languages } = require('../types');
const utils = require('../utils');

const { de, en } = languages;

function valuesWith(entries) {
    return Object.assign(new Int32Array(232), entries);
}

test('all languages have the same texts', () => {
    const structure = (texts) => Object.fromEntries(Object.entries(texts).map(([name, table]) => [name, Object.keys(table)]));
    assert.deepEqual(structure(en), structure(de));
});

test('state string', () => {
    assert.equal(utils.createStateString(valuesWith({ 117: 0, 118: 0, 120: 90 }), de), 'Waermepumpe laeuft seit 1 Minute und 30 Sekunden');
    assert.equal(utils.createStateString(valuesWith({ 117: 2, 118: 1, 120: 17 }), de), 'Waermepumpe kommt in 17 Sekunden');
    assert.match(utils.createStateString(valuesWith({ 95: 1786789680, 117: 4, 118: 2 }), de), /^Fehler seit .*2026/);
    assert.equal(utils.createStateString(valuesWith({ 117: 42 }), de), 'Unknown [42]');
});

test('extended state string', () => {
    const extended = (entries, texts = de) => utils.createExtendedStateString(valuesWith(entries), texts);
    assert.equal(extended({ 119: 5 }), 'Brauchwasser');
    assert.equal(extended({ 119: 6, 121: 2, 122: 305 }), 'Estrich Programm Stufe 2 - 30.5 °C');
    assert.equal(extended({ 119: 7 }), 'Abtauen');
    assert.equal(extended({ 37: 1, 119: 7 }), 'Abtauen (Kreisumkehr)');
    assert.equal(extended({ 43: 1, 119: 7 }), 'Luftabtauen');
    assert.equal(extended({ 119: 18 }), 'Unknown [18]');
});

test('extended state 15 names the latest error', () => {
    assert.equal(utils.createExtendedStateString(valuesWith({ 100: 718, 119: 15 }), de), 'Stoerung: Max. Aussentemp. - RESET automatisch');
    assert.equal(utils.createExtendedStateString(valuesWith({ 100: 718, 119: 15 }), en), 'Fault: Max. outdoor temperature - Automatic RESET');
    assert.equal(utils.createExtendedStateString(valuesWith({ 100: 999, 119: 15 }), de), 'Stoerung: 999');
    assert.equal(utils.createExtendedStateString(valuesWith({ 119: 15 }), de), 'Stoerung');
});

test('hot water state string', () => {
    const state = (valve, operation) => utils.createHotWaterStateString(valuesWith({ 38: valve, 124: operation }), de);
    assert.equal(state(0, 0), 'Sperrzeit');
    assert.equal(state(1, 1), 'Aufheizen');
    assert.equal(state(0, 1), 'Temp. OK');
    assert.equal(state(0, 3), 'Aus');
    assert.equal(state(0, 2), 'Unknown [2/0]');
});

test('heating state string', () => {
    const values = { opStateHeating: 1, temperature_outside_avg: 5, temperature_outside: 5, temperature_target_return: 30 };
    const parameters = {
        heating_operation_mode: 0,
        heatingLimit: 1,
        thresholdHeatingLimit: 15,
        returnTemperatureTargetMin: 15,
        thresholdTemperatureSetBack: -20,
        deltaHeatingReduction: -5,
    };
    const state = (v, p) => utils.createHeatingStateString({ ...values, ...v }, { ...parameters, ...p }, de);
    assert.equal(state(), 'Normal');
    assert.equal(state({ opStateHeating: 0 }), 'Abgesenkt -5 °C');
    assert.equal(state({ opStateHeating: 0, temperature_outside: -25 }), 'Normal da < -20 °C');
    assert.equal(state({ opStateHeating: 9 }), 'unbekannt (9)');
    assert.equal(state({ temperature_outside_avg: 18, temperature_outside: 20, temperature_target_return: 15 }), 'Heizgrenze (Soll 15 °C)');
    assert.equal(state({ temperature_outside_avg: 18, temperature_outside: 5, temperature_target_return: 20 }), 'Frostschutz (Soll 20 °C)');
});

test('error list', () => {
    const errors = utils.createErrorCodeList([1786789680, 0, 0], [718, 12345, 0], de);
    assert.deepEqual(errors[0], { code: 718, date: new Date(1786789680000), message: 'Max. Aussentemp. - RESET automatisch' });
    assert.equal(errors[1].message, 'Unbekannter Fehler');
    assert.equal(errors[2].message, 'Kein Fehler');
});

test('timer table', () => {
    assert.deepEqual(utils.createTimerTable([32400, 79200], 0, 1), [{ on: '09:00', off: '22:00' }]);
    assert.deepEqual(utils.createTimerTable([32400, 79200], 0, 1, true), [{ on: '22:00', off: '09:00' }]);
});

test('ip address, firmware and heat pump type', () => {
    assert.equal(utils.int2ipAddress(-1062731772), '192.168.0.4');
    assert.equal(utils.createFirmwareString(Int32Array.from([86, 49, 46, 56, 54, 0, 0])), 'V1.86');
    assert.equal(utils.createHeatPumpTypeString(7), 'L1A');
    assert.equal(utils.createHeatPumpTypeString(9999), 'Unbekannter Typ');
});
