# Luxtronik2

Luxtronik2 reads and controls heat pumps based on the Luxtronik 2.0 control unit with **Node.js**.

This work based on the fantastic [FHEM module 'LUXTRONIK2'](https://wiki.fhem.de/wiki/Luxtronik_2.0), the very usefull [openHAB binding 'Novelan Luxtronic heat pump'](
https://github.com/openhab/openhab1-addons/wiki/Novelan-Luxtronic-heat-pump-binding), the extensively [cbrandlehner/homebridge-luxtronik2](https://github.com/cbrandlehner/homebridge-luxtronik2) and a little bit research of my own. Hope you will like it.

**Supports the following heat pumps**

* Alpha Innotec
* Siemens Novelan (WPR NET)
* Roth (ThermoAura(r), ThermoTerra)
* Elco
* Buderus (Logamatic HMC20, HMC20 Z)
* Nibe (AP-AW10)
* Wolf Heiztechnik (BWL/BWS) 
* CTA (Aeroheat AH CI 1-16iL)

## Status

| Category         | Status                                                                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Version          | [![npm version](https://badge.fury.io/js/luxtronik2.svg)](https://badge.fury.io/js/luxtronik2)                            |
| License          | [![npm](https://img.shields.io/npm/l/express.svg)](https://www.npmjs.com/package/luxtronik2)                              |
## Installation

```shell
npm install luxtronik2
```

## How to use

Connect your unit via lan and configure the ip parameters at your unit. The port number of your unit is 8888 by default.
Clone this code via git or simply via npm. You will get a package named luxtronik. You can require this at your code to
read and write to your heat pump.

## Examples

```javascript
const luxtronik = require('luxtronik2');

const hostIp = '127.0.0.1';  // <- Enter your Luxtronik IP here
const pump = luxtronik.createConnection(hostIp, 8888);

// read all readable data
pump.read(function (err, data) {
    if (err) {
        return console.log(err);
    }
    console.log(data);
    console.log(data.values.errors);
});

// set heating target temperature to 0 °C
pump.write('heating_target_temperature', 0);

// set warm water target temperature to 60 °C and use callback
pump.write('warmwater_target_temperature', 60, function (err, res) {
    if (err) {
        return console.log(err);
    }
    console.log(res);
});

// set heating operation mode to 'Auto'
pump.write('heating_operation_mode', 0);

// set warm water operation mode to 'Auto'
pump.write('warmwater_operation_mode', 0);

// set heating target temperature and use callback
pump.write('heating_target_temperature', 0, function (err, res) {
    if (err) {
        return console.log(err);
    }
    console.log(res);
});

```

### Options

```javascript
const pump = luxtronik.createConnection('192.168.0.190', 8889, {
    language: 'en', // language of all texts: 'de' (default) or 'en'
    timeout: 10000, // time in ms without any response until an error is returned
});
```

Most heat pumps offer the same data at port 8888 and 8889. If one of them doesn't work, try the other one.

### Available values

Values which are not available at your heat pump are `'no'`. The following values need a newer firmware. The heat pump
of the author doesn't offer them, they are based on the reports of other users and the project
[python-luxtronik](https://github.com/Bouni/python-luxtronik).

| Value                                                                                       | Unit | Description                             |
| ------------------------------------------------------------------------------------------- | ---- | --------------------------------------- |
| `thermal_power`                                                                             | W    | current heat output (Heizleistung Ist)  |
| `electrical_power`                                                                          | W    | current power input (Leistungsaufnahme) |
| `electricalenergy_heating`<br>`electricalenergy_warmwater`<br>`electricalenergy_cooling`    | kWh  | consumed energy (Eingesetzte Energie)   |
| `compressor_frequency`<br>`compressor_frequency_target`                                     | Hz   | frequency of the compressor             |

### Write

All names for `pump.write()` are listed in `luxtronik.writableParameters`. Every other parameter can be written by its
number with `pump.writeRaw()`. The numbers are the same as in the web portal of the heat pump. You find a list
[here](https://github.com/Bouni/python-luxtronik/blob/main/luxtronik/definitions/parameters.py).

**Attention:** Raw values are sent without any check or conversion, and the heat pump accepts nearly everything. Temperatures
have to be multiplied by 10, times are seconds since midnight. The heat pump stores every written value permanently. So
only write a value when it has changed, not cyclically.

```javascript
// Circulation pump, timer table "week": turn on at 09:00...
pump.writeRaw(507, 9 * 60 * 60, function (err, res) {
    if (err) {
        return console.log(err);
    }
    console.log(res);
});

// ...and off at 22:00
pump.writeRaw(508, 22 * 60 * 60);
```

Reads and writes of one connection object are executed one after the other. You don't need to wait for the callback.

### Hot water target temperature

There are two parameters. `temperature_hot_water_target` is the value you set at the display or app (Wunschwert).
`warmwater_target_temperature` is the value the control unit is working with. It may be lowered automatically, if the
heat pump can't reach the desired one.

### Ability to plug in to processing data

It is possible to plug in to data processing by passing third option into `createConnection` function (or Luxtronik constructor). See the example below:

```javascript
const pump = luxtronik.createConnection('192.168.0.190', 8889, {
    onProcessValues: function (heatpumpValues, heatpumpVisibility) {
        return {
            additional_value: (heatpumpVisibility[24] === 1) ? heatpumpValues[13] / 10 : 'no',
        };
    },
    onProcessParameters: function (heatpumpParameters, heatpumpVisibility) {
        return {
            additional_parameter: (heatpumpVisibility[207] === 1) ? heatpumpParameters[11] / 10 : 'no',
        };
    },
});

pump.read(function (err, data) {
    if (err) {
        return console.log(err);
    }
    console.log(data);
    console.log(data.values.errors);
});
```

Output:

```javascript
{
  values: {
    additional_value: 'no',
    // ...regular values
  },
  parameters: {
    additional_parameter: 26.5,
    // ...regular parameters
  }
}
[
  // ...errors will go here
]

```

### Estimate the power consumption

Older firmwares don't offer the power consumption. [mojo2012](https://github.com/coolchip/luxtronik2/pull/53) found a
way to estimate it by the hot gas temperature. The factors are determined with a LWD70A, you have to adjust them to your heat
pump:

```javascript
const pump = luxtronik.createConnection('192.168.0.190', 8889, {
    onProcessValues: function (heatpumpValues) {
        const hotGasTemperature = heatpumpValues[14] / 10;
        const state = heatpumpValues[119];
        const isHeating = [0, 8, 17].includes(state);
        const isHotWater = [5, 9, 19].includes(state);
        const factor = isHotWater ? 44 : isHeating ? 37 : 0;
        return { estimated_power: hotGasTemperature * factor }; // unit: W
    },
});
```

### read/set runDearate

Note: you need to set "runDearate" directly after you set the related pump, otherwise the Lux will not start the pump!

Example code:

```javascript
const value= 1;
pump.write('solarPumpDeaerate', value, function (err, data) {
    if (err) {
        return console.log(err);
    }
    console.log(data);
    console.log("done");

    pump.write('runDeaerate', value, function (err, data) {
        if (err) {
            return console.log(err);
        }
        console.log(data);
        console.log("done");
    });
});
```

## Development

```shell
npm test
npm run lint
```

The tests run against a simulated heat pump with recorded data. A real one isn't needed.

## Migrating to version 3.0.0

[See migrating guide](MIGRATING.md) for all changes between version 2.x and version 3.0.0.

## Migrating to version 2.0.0

The API changed between version 1.0.3 and version 2.0.0. [See migrating guide](MIGRATING.md) for information on how to migrate your application to the new API.

## Migrating to version 1.0.0

The API changed between version 0.1.2 and version 1.0.0. [See migrating guide](MIGRATING.md) for information on how to migrate your application to the new API.
