'use strict';

const humanizeDuration = require('humanize-duration');

const types = require('./types');

function lookup(table, key, fallback) {
    return Object.prototype.hasOwnProperty.call(table, key) ? table[key] : fallback;
}

function createFirmwareString(buf) {
    return String.fromCharCode(...buf.filter((character) => character !== 0));
}

function int2ipAddress(value) {
    const part1 = value & 255;
    const part2 = (value >> 8) & 255;
    const part3 = (value >> 16) & 255;
    const part4 = (value >> 24) & 255;
    return part4 + '.' + part3 + '.' + part2 + '.' + part1;
}

function createStateString(values, texts) {
    const state1 = values[117];
    const state2 = values[118];
    const duration = values[120];

    const stateStr = lookup(texts.stateMessages, state1);
    if (stateStr === undefined) {
        return 'Unknown [' + state1 + ']';
    }
    if (state2 === 2) {
        // Sonderbehandlung bei WP-Fehlern - Zeitstempel des zuletzt aufgetretenen Fehlers nehmen
        return stateStr + texts.phrases.sinceDate + new Date(values[95] * 1000).toString();
    }
    const preposition = { 0: texts.phrases.since, 1: texts.phrases.in }[state2] || ' ';
    return stateStr + preposition + humanizeDuration(duration * 1000, texts.duration);
}

function createExtendedStateString(values, texts) {
    const defrostValve = values[37];
    const heatSourceMotor = values[43];
    const compressor1 = values[44];
    const latestError = values[100];
    const state3 = values[119];
    const ahpStufe = values[121];
    const ahpTemp = values[122] / 10;

    const stateStr = lookup(texts.extendedStateMessages, state3);
    if (stateStr === undefined) {
        return 'Unknown [' + state3 + ']';
    }
    if (state3 === 6) {
        // Estrich Programm
        return stateStr + texts.phrases.stage + ahpStufe + ' - ' + ahpTemp + ' °C';
    }
    if (state3 === 7) {
        // Abtauen
        if (defrostValve === 1) {
            return texts.phrases.cycleReversal;
        }
        if (compressor1 === 0 && heatSourceMotor === 1) {
            return texts.phrases.airDefrost;
        }
    }
    if (state3 === 15 && latestError > 0) {
        // Stoerung, Ursache ist der zuletzt aufgetretene Fehler
        return stateStr + ': ' + lookup(texts.errorCodes, latestError, latestError);
    }
    return stateStr;
}

function createOperationStateString(state, texts) {
    return lookup(texts.operationModes, state, 'Unknown [' + state + ']');
}

function createHotWaterStateString(values, texts) {
    const hotWaterBoilerValve = values[38];
    const opStateHotWater = values[124];
    if (opStateHotWater === 0) {
        return texts.phrases.lockTime;
    }
    if (opStateHotWater === 1 && hotWaterBoilerValve === 1) {
        return texts.phrases.heatingUp;
    }
    if (opStateHotWater === 1 && hotWaterBoilerValve === 0) {
        return texts.phrases.temperatureOk;
    }
    if (opStateHotWater === 3) {
        return texts.phrases.off;
    }
    return 'Unknown [' + opStateHotWater + '/' + hotWaterBoilerValve + ']';
}

function createHeatingStateString(values, parameters, texts) {
    // Consider also heating limit
    if (
        parameters.heating_operation_mode === 0 &&
        parameters.heatingLimit === 1 &&
        values.temperature_outside_avg >= parameters.thresholdHeatingLimit &&
        (values.temperature_target_return === parameters.returnTemperatureTargetMin ||
            (values.temperature_target_return === 20 && values.temperature_outside < 10))
    ) {
        return values.temperature_outside >= 10
            ? texts.phrases.heatingLimit + parameters.returnTemperatureTargetMin + ' °C)'
            : texts.phrases.frostProtection + '20 °C)';
    }

    const stateStr = lookup(texts.heatingStates, values.opStateHeating, texts.phrases.unknown + ' (' + values.opStateHeating + ')');

    // Consider heating reduction limit
    if (values.opStateHeating === 0) {
        return parameters.thresholdTemperatureSetBack <= values.temperature_outside
            ? stateStr + ' ' + parameters.deltaHeatingReduction + ' °C'
            : texts.phrases.normalBecause + parameters.thresholdTemperatureSetBack + ' °C';
    }
    return stateStr;
}

function createCodeList(timeArray, codeArray, codeTypes) {
    return Array.from(timeArray, (time, index) => ({
        code: codeArray[index],
        date: new Date(time * 1000),
        message: lookup(codeTypes, codeArray[index], codeTypes[-1]),
    }));
}

function createOutageCodeList(timeArray, codeArray, texts) {
    return createCodeList(timeArray, codeArray, texts.outageCodes);
}

function createErrorCodeList(timeArray, codeArray, texts) {
    return createCodeList(timeArray, codeArray, texts.errorCodes);
}

function toInt32ArrayReadBE(buffer) {
    const i32a = new Int32Array(buffer.length / 4);
    for (let i = 0; i < i32a.length; i++) {
        i32a[i] = buffer.readInt32BE(i * 4);
    }
    return i32a;
}

function createHeatPumpTypeString(value) {
    return lookup(types.heatpumpTypes, value, types.heatpumpTypes[-1]);
}

function averageMinutes(seconds, starts) {
    return starts > 0 ? Math.round(seconds / starts / 60) : 'no';
}

// Accepts numbers and numeric strings. Returns undefined for everything else, because this must never reach the heat pump as 0.
function toNumber(value) {
    const isConvertible = typeof value === 'number' || (typeof value === 'string' && value.trim() !== '');
    const number = isConvertible ? Number(value) : NaN;
    return Number.isFinite(number) ? number : undefined;
}

function isInt32(value) {
    return Number.isInteger(value) && value === (value | 0);
}

function createTimerTableTypeString(value, texts) {
    return lookup(texts.timerTableTypes, value, texts.phrases.unknown);
}

function secondsToTimeString(value) {
    return new Date(value * 1000).toISOString().slice(11, 16);
}

function createTimerTable(parameters, startindex, rows, swapOnOff = false) {
    const timerTable = [];

    for (let rowindex = 0; rowindex < rows; rowindex++) {
        let onTime = secondsToTimeString(parameters[startindex + rowindex * 2]);
        let offTime = secondsToTimeString(parameters[startindex + rowindex * 2 + 1]);
        if (swapOnOff === true) {
            const tmp = onTime;
            onTime = offTime;
            offTime = tmp;
        }
        timerTable.push({
            on: onTime,
            off: offTime,
        });
    }

    return timerTable;
}

module.exports = {
    lookup,
    createFirmwareString,
    int2ipAddress,
    createStateString,
    createExtendedStateString,
    createOperationStateString,
    createHotWaterStateString,
    createHeatingStateString,
    createOutageCodeList,
    createErrorCodeList,
    toInt32ArrayReadBE,
    createHeatPumpTypeString,
    createTimerTableTypeString,
    createTimerTable,
    averageMinutes,
    toNumber,
    isInt32,
};
