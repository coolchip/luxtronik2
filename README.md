# Luxtronik2

Luxtronik2 reads and controls heat pumps based on the Luxtronik 2.0 control unit with **Node.js**.

This work is based on the fantastic [FHEM module 'LUXTRONIK2'](https://wiki.fhem.de/wiki/Luxtronik_2.0), the very useful [openHAB binding 'Novelan Luxtronic heat pump'](https://github.com/openhab/openhab1-addons/wiki/Novelan-Luxtronic-heat-pump-binding), the extensive [cbrandlehner/homebridge-luxtronik2](https://github.com/cbrandlehner/homebridge-luxtronik2) and a little bit research of my own. Hope you will like it.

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
| License          | [![npm](https://img.shields.io/npm/l/luxtronik2.svg)](https://www.npmjs.com/package/luxtronik2)                           |

## Installation

```shell
npm install luxtronik2
```

Node.js 18.5 or newer is required.

## How to use

Connect your heat pump via LAN and configure its IP address at the control unit. The port is 8888 by default.

### Read

```javascript
const luxtronik = require('luxtronik2');

const hostIp = '127.0.0.1'; // <- Enter the IP address of your heat pump here
const pump = luxtronik.createConnection(hostIp, 8888);

pump.read(function (err, data) {
    if (err) {
        return console.log(err.message);
    }
    console.log(data.values); // measured values and states
    console.log(data.parameters); // settings
    console.log(data.values.errors); // latest errors
});
```

If something goes wrong, the first argument of the callback is an `Error` object and there is no data.

`pump.readRaw()` returns the numbers of the heat pump without any conversion. `values` and `parameters` are JSON strings,
the index is the number of the value or parameter:

```javascript
pump.readRaw(function (err, data) {
    if (err) {
        return console.log(err.message);
    }
    const parameters = JSON.parse(data.parameters);
    console.log(parameters[105] / 10); // hot water target temperature in °C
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

```javascript
// set the hot water target temperature to 48 °C
pump.write('temperature_hot_water_target', 48, function (err, res) {
    if (err) {
        return console.log(err.message);
    }
    console.log(res); // { msg: 'write ok', echo: 105 }
});

// set the heating operation mode to 'Automatic', the callback is optional
pump.write('heating_operation_mode', 0);
```

**Attention:** The heat pump stores every written value permanently. So only write a value when it has changed, not
cyclically.

The following names are available, also as array `luxtronik.writableParameters`. Values outside of the given range are
**set to the nearest limit** without an error. If there is no range, only the type of the value is checked. Unknown
operation modes and values which aren't numbers return an error. Some parameters have a different name in the result of
`read()`.

| Name for `write()`                            | No. | Value                                                                     | Name in `data.parameters`                 |
| --------------------------------------------- | --- | ------------------------------------------------------------------------- | ----------------------------------------- |
| `heating_target_temperature`                  | 1   | -10...10 °C, offset to the heating curve                                  | `heating_temperature`                     |
| `warmwater_target_temperature`                | 2   | 30...65 °C, see [below](#hot-water-target-temperature)                    | `warmwater_temperature`                   |
| `heating_operation_mode`                      | 3   | operation mode 0...4                                                      | same                                      |
| `warmwater_operation_mode`                    | 4   | operation mode 0...4                                                      | same                                      |
| `heating_curve_end_point`                     | 11  | 20...70 °C                                                                | same                                      |
| `heating_curve_parallel_offset`               | 12  | 5...35 °C                                                                 | same                                      |
| `deltaHeatingReduction`                       | 13  | -15...10 °C                                                               | same                                      |
| `mk1_curve_end_point`                         | 14  | 20...70 °C                                                                | same                                      |
| `mk1_curve_parallel_offset`                   | 15  | 5...35 °C                                                                 | same                                      |
| `deltaMk1Reduction`                           | 16  | -15...10 °C                                                               | same                                      |
| `thermal_desinfection_on_monday`              | 20  | switch                                                                    | same                                      |
| `thermal_desinfection_on_tuesday`             | 21  | switch                                                                    | same                                      |
| `thermal_desinfection_on_wednesday`           | 22  | switch                                                                    | same                                      |
| `thermal_desinfection_on_thursday`            | 23  | switch                                                                    | same                                      |
| `thermal_desinfection_on_friday`              | 24  | switch                                                                    | same                                      |
| `thermal_desinfection_on_saturday`            | 25  | switch                                                                    | same                                      |
| `thermal_desinfection_on_sunday`              | 26  | switch                                                                    | same                                      |
| `thermal_desinfection_continuous_operation`   | 27  | switch                                                                    | same                                      |
| `hotwater_temperature_hysteresis`             | 74  | K                                                                         | `hotWaterTemperatureHysteresis`           |
| `return_temperature_hysteresis`               | 88  | K                                                                         | `returnTemperatureHysteresis`             |
| `temperature_ZWE_possible`                    | 90  | -20...20 °C, second heat generator allowed below this outside temperature | same                                      |
| `heating_temperature_outside_2nd_compressor`  | 95  | -20...30 °C                                                               | `heatingTemperatureOutside2ndCompressor`  |
| `hotwater_temperature_forerun_2nd_compressor` | 96  | 10...70 °C                                                                | `hotwaterTemperatureForerun2ndCompressor` |
| `temperature_hot_water_target`                | 105 | °C, see [below](#hot-water-target-temperature)                            | same                                      |
| `cooling_operation_mode`                      | 108 | switch                                                                    | same                                      |
| `cooling_release_temp`                        | 110 | °C                                                                        | `cooling_release_temperature`             |
| `cooling_inlet_temp`                          | 132 | °C                                                                        | same                                      |
| `mk2_curve_end_point`                         | 141 | 20...70 °C                                                                | same                                      |
| `mk2_curve_parallel_offset`                   | 142 | 5...35 °C                                                                 | same                                      |
| `deltaMk2Reduction`                           | 143 | -15...10 °C                                                               | same                                      |
| `temperature_supply_limit`                    | 149 | 35...75 °C                                                                | same                                      |
| `runDeaerate`                                 | 158 | switch, see [below](#deaerate)                                            | same                                      |
| `hotWaterCircPumpDeaerate`                    | 684 | switch                                                                    | same                                      |
| `solarPumpDeaerate`                           | 688 | switch                                                                    | same                                      |
| `mk3_curve_end_point`                         | 774 | 20...70 °C                                                                | same                                      |
| `mk3_curve_parallel_offset`                   | 775 | 5...35 °C                                                                 | same                                      |
| `deltaMk3Reduction`                           | 776 | -15...10 °C                                                               | same                                      |
| `cooling_start`                               | 850 | hours above the release temperature                                       | `cooling_start_after_hours`               |
| `cooling_stop`                                | 851 | hours below the release temperature                                       | `cooling_stop_after_hours`                |
| `heating_system_circ_pump_voltage_nominal`    | 867 | V                                                                         | same                                      |
| `heating_system_circ_pump_voltage_minimal`    | 868 | V                                                                         | same                                      |

Operation modes: 0 = automatic, 1 = auxiliary heating, 2 = party, 3 = holidays, 4 = off. Switches: 0 = off, 1 = on, `true`
and `false` are possible too.

### Write any parameter

Every other parameter can be written by its number with `pump.writeRaw()`. The numbers are the same as in the web portal
of the heat pump. You find a list [here](https://github.com/Bouni/python-luxtronik/blob/main/luxtronik/definitions/parameters.py).

**Attention:** Raw values are sent without any check or conversion, and the heat pump accepts nearly everything. Temperatures
have to be multiplied by 10, times are seconds since midnight. Number and value have to be of type `number`, strings are
rejected.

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

### Add your own values

You can add your own values with the options `onProcessValues` and `onProcessParameters` of `createConnection()`. The functions get
the raw numbers of the heat pump. They can't replace regular values with the same name. See the example below:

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

### Deaerate

You have to set `runDeaerate` directly after you set the related pump, otherwise the heat pump doesn't start it:

```javascript
const value = 1;
pump.write('solarPumpDeaerate', value, function (err, data) {
    if (err) {
        return console.log(err);
    }
    console.log(data);

    pump.write('runDeaerate', value, function (err, data) {
        if (err) {
            return console.log(err);
        }
        console.log(data);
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
