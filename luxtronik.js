/**
 * @module luxtronik2
 * @copyright Sebastian B. <coolchip@gmx.de>
 */

'use strict';

const client = require('./client');
const utils = require('./utils');
const types = require('./types');

const DEFAULT_PORT = 8888;
const DEFAULT_TIMEOUT = 10000;
const DEFAULT_LANGUAGE = 'de';

function Luxtronik(host, port, options) {
    if (!(this instanceof Luxtronik)) {
        return new Luxtronik(host, port, options);
    }

    this.options = options || {};
    this._target = {
        host,
        port: port === undefined || port === '' ? DEFAULT_PORT : port,
        timeout: this.options.timeout || DEFAULT_TIMEOUT,
    };

    const language = this.options.language || DEFAULT_LANGUAGE;
    this._texts = utils.lookup(types.languages, language);
    if (this._texts === undefined) {
        throw new Error('Unsupported language: ' + language);
    }

    // The heat pump is accessed by one job after the other
    this._lastJob = Promise.resolve();
    this._waitingRead = null;
}

// Newer firmwares send more data. Returns 'no', if the entry isn't available at this heat pump.
function available(data, index, convert) {
    return index < data.length ? convert(data[index]) : 'no';
}

const identity = (value) => value;
const tenth = (value) => value / 10;

function processValues(heatpumpValues, heatpumpVisibility, texts) {
    let additionalValues = {};
    if (typeof this.options.onProcessValues === 'function') {
        additionalValues = this.options.onProcessValues(heatpumpValues, heatpumpVisibility);
    }

    return {
        ...additionalValues,
        temperature_supply: heatpumpValues[10] / 10, // #15
        temperature_return: heatpumpValues[11] / 10, // #16
        temperature_target_return: heatpumpValues[12] / 10, // #17
        temperature_extern_return: heatpumpVisibility[24] === 1 ? heatpumpValues[13] / 10 : 'no', // #18
        temperature_hot_gas: heatpumpValues[14] / 10, // #26
        temperature_outside: heatpumpValues[15] / 10, // #12
        temperature_outside_avg: heatpumpValues[16] / 10, // #13
        temperature_hot_water: heatpumpValues[17] / 10, // #14
        temperature_hot_water_target: heatpumpValues[18] / 10, // #25
        temperature_heat_source_in: heatpumpValues[19] / 10, // #23
        temperature_heat_source_out: heatpumpValues[20] / 10, // #24
        temperature_mixer1_flow: heatpumpVisibility[31] === 1 ? heatpumpValues[21] / 10 : 'no', // #55
        temperature_mixer1_target: heatpumpVisibility[32] === 1 ? heatpumpValues[22] / 10 : 'no', // #56
        temperaturw_RFV: heatpumpVisibility[33] === 1 ? heatpumpValues[23] / 10 : 'no',
        temperature_mixer2_flow: heatpumpVisibility[34] === 1 ? heatpumpValues[24] / 10 : 'no', // #57
        temperature_mixer2_target: heatpumpVisibility[35] === 1 ? heatpumpValues[25] / 10 : 'no', // #48
        temperature_solar_collector: heatpumpVisibility[36] === 1 ? heatpumpValues[26] / 10 : 'no', // #50
        temperature_solar_storage: heatpumpVisibility[37] === 1 ? heatpumpValues[27] / 10 : 'no', // #51
        temperature_external_source: heatpumpVisibility[38] === 1 ? heatpumpValues[28] / 10 : 'no',

        temperature_intake_evaporation: heatpumpValues[175] / 10, // unit: °C
        temperature_intake_compressor1: heatpumpValues[176] / 10, // unit: °C
        temperature_compressor1_heating: heatpumpValues[177] / 10, // unit: °C
        temperature_overheating: heatpumpValues[178] / 10, // unit: Kelvin
        temperature_overheating_target: heatpumpValues[179] / 10, // unit: Kelvin

        ASDin: heatpumpValues[29], // Abtau, Soledruck, Durchfluss
        BWTin: heatpumpValues[30],
        EVUin: heatpumpValues[31], // Sperrzeit Energieversorger
        HDin: heatpumpValues[32], // Hochdruckpressostat, value 0: pressure OK
        HDin_pressure: heatpumpValues[180] / 100, // Hochdruckpressostat, unit: bar
        MOTin: heatpumpValues[33], // Motorschutz
        NDin: heatpumpValues[34], // Niederdruckpressostat, value 1: pressure OK
        NDin_pressure: heatpumpValues[181] / 100, // Niederdruckpressostat, unit: bar
        PEXin: heatpumpValues[35], // Fremdstromanode
        SWTin: heatpumpValues[36],

        AVout: heatpumpValues[37], // Abtauventil / Kreislaufumkehr
        BUPout: heatpumpValues[38], // Warmwasserumwälzpumpe
        HUPout: heatpumpValues[39], // Heizungsumwälzpumpe
        MA1out: heatpumpValues[40], // Mischer 1 auf
        MZ1out: heatpumpValues[41], // Mischer 1 zu
        VENout: heatpumpValues[42], // Ventilator Wärmepumpengehäuse
        VBOout: heatpumpValues[43], // Ventil BOSUP: Ventilator-, Brunnen- oder Soleumwälzpumpe
        VD1out: heatpumpValues[44], // Verdichter/Kompressor 1
        VD2out: heatpumpValues[45], // Verdichter/Kompressor 2
        ZIPout: heatpumpValues[46], // Zirkulationspumpe
        ZUPout: heatpumpValues[47], // Zusatzumwälzpumpe
        ZW1out: heatpumpValues[48], // Zweiter Wärmeerzeuger 1
        ZW2SSTout: heatpumpValues[49], // Zweiter Wärmeerzeuger 2 - Sammelstörung
        ZW3SSTout: heatpumpValues[50], // Zweiter Wärmeerzeuger 3 - Sammelstörung
        FP2out: heatpumpValues[51],
        SLPout: heatpumpValues[52],
        SUPout: heatpumpValues[53],
        MZ2out: heatpumpValues[54], // Mischer 2 zu
        MA2out: heatpumpValues[55], // Mischer 2 auf

        defrostValve: heatpumpVisibility[47] === 1 ? heatpumpValues[37] : 'no', // #67
        hotWaterBoilerValve: heatpumpValues[38], // #9
        heatingSystemCircPump: heatpumpValues[39] === 1 ? 'on' : 'off', // #27

        heatSourceMotor: heatpumpVisibility[54] === 1 ? heatpumpValues[43] : 'no', // #64
        compressor1: heatpumpValues[44],

        hotWaterCircPumpExtern: heatpumpVisibility[57] === 1 ? heatpumpValues[46] : 'no', // #28

        hours_compressor1: Math.round(heatpumpValues[56] / 3600),
        starts_compressor1: heatpumpValues[57],
        minutes_per_start_compressor1: utils.averageMinutes(heatpumpValues[56], heatpumpValues[57]), // Laufzeit Ø VD1
        hours_compressor2: Math.round(heatpumpValues[58] / 3600),
        starts_compressor2: heatpumpValues[59],
        minutes_per_start_compressor2: utils.averageMinutes(heatpumpValues[58], heatpumpValues[59]), // Laufzeit Ø VD2
        hours_2nd_heat_source1: heatpumpVisibility[84] === 1 ? Math.round(heatpumpValues[60] / 3600) : 'no', // #32
        hours_2nd_heat_source2: heatpumpVisibility[85] === 1 ? Math.round(heatpumpValues[61] / 3600) : 'no', // #38
        hours_2nd_heat_source3: heatpumpVisibility[86] === 1 ? Math.round(heatpumpValues[62] / 3600) : 'no', // #39
        hours_heatpump: heatpumpVisibility[87] === 1 ? Math.round(heatpumpValues[63] / 3600) : 'no', // #33
        hours_heating: heatpumpVisibility[195] === 1 ? Math.round(heatpumpValues[64] / 3600) : 'no', // #34
        hours_warmwater: heatpumpVisibility[196] === 1 ? Math.round(heatpumpValues[65] / 3600) : 'no', // #35
        hours_cooling: heatpumpVisibility[197] === 1 ? Math.round(heatpumpValues[66] / 3600) : 'no',

        Time_WPein_akt: heatpumpValues[67],
        Time_ZWE1_akt: heatpumpValues[68],
        Time_ZWE2_akt: heatpumpValues[69],
        Timer_EinschVerz: heatpumpValues[70],
        Time_SSPAUS_akt: heatpumpValues[71],
        Time_SSPEIN_akt: heatpumpValues[72],
        Time_VDStd_akt: heatpumpValues[73],
        Time_HRM_akt: heatpumpValues[74],
        Time_HRW_akt: heatpumpValues[75],
        Time_LGS_akt: heatpumpValues[76],
        Time_SBW_akt: heatpumpValues[77],

        typeHeatpump: utils.createHeatPumpTypeString(heatpumpValues[78]), // #31
        bivalentLevel: heatpumpValues[79], // #43

        WP_BZ_akt: heatpumpValues[80],

        firmware: utils.createFirmwareString(heatpumpValues.slice(81, 91)), // #20

        AdresseIP_akt: utils.int2ipAddress(heatpumpValues[91]),
        SubNetMask_akt: utils.int2ipAddress(heatpumpValues[92]),
        Add_Broadcast: utils.int2ipAddress(heatpumpValues[93]),
        Add_StdGateway: utils.int2ipAddress(heatpumpValues[94]),

        errors: utils.createErrorCodeList(heatpumpValues.slice(95, 100), heatpumpValues.slice(100, 105), texts), // #42 Time of first error

        error_count: heatpumpValues[105],

        switch_off: utils.createOutageCodeList(heatpumpValues.slice(111, 116), heatpumpValues.slice(106, 111), texts),

        Comfort_exists: heatpumpValues[116],

        heatpump_state1: heatpumpValues[117],
        heatpump_state2: heatpumpValues[118], // #40
        heatpump_state3: heatpumpValues[119],
        heatpump_duration: heatpumpValues[120], // #41
        heatpump_state_string: utils.createStateString(heatpumpValues, texts),
        heatpump_extendet_state_string: utils.createExtendedStateString(heatpumpValues, texts),

        ahp_Stufe: heatpumpValues[121],
        ahp_Temp: heatpumpValues[122],
        ahp_Zeit: heatpumpValues[123],

        opStateHotWater: heatpumpValues[124], // #8
        opStateHotWaterString: utils.createHotWaterStateString(heatpumpValues, texts),
        opStateHeating: heatpumpValues[125], // #46
        opStateMixer1: heatpumpValues[126],
        opStateMixer2: heatpumpValues[127],
        Einst_Kurzprogramm: heatpumpValues[128],
        StatusSlave_1: heatpumpValues[129],
        StatusSlave_2: heatpumpValues[130],
        StatusSlave_3: heatpumpValues[131],
        StatusSlave_4: heatpumpValues[132],
        StatusSlave_5: heatpumpValues[133],

        rawDeviceTimeCalc: new Date(heatpumpValues[134] * 1000).toString(), // #22

        opStateMixer3: heatpumpValues[135],
        temperature_mixer3_target: heatpumpVisibility[211] === 1 ? heatpumpValues[136] / 10 : 'no', // #60
        temperature_mixer3_flow: heatpumpVisibility[210] === 1 ? heatpumpValues[137] / 10 : 'no', // #59

        MZ3out: heatpumpValues[138],
        MA3out: heatpumpValues[139],
        FP3out: heatpumpValues[140],

        heatSourceDefrostTimer: heatpumpVisibility[219] === 1 ? heatpumpValues[141] : 'no', // #66

        Temperatur_RFV2: heatpumpValues[142] / 10,
        Temperatur_RFV3: heatpumpValues[143] / 10,
        SH_SW: heatpumpValues[144],
        Zaehler_BetrZeitSW: Math.round(heatpumpValues[145] / 3600),
        FreigabKuehl: heatpumpValues[146],
        AnalogIn: heatpumpValues[147],
        SonderZeichen: heatpumpValues[148],
        SH_ZIP: heatpumpValues[149],
        WebsrvProgrammWerteBeobarten: heatpumpValues[150],

        thermalenergy_heating: heatpumpVisibility[0] === 1 ? heatpumpValues[151] / 10 : 'no', // #36
        thermalenergy_warmwater: heatpumpVisibility[1] === 1 ? heatpumpValues[152] / 10 : 'no', // #37
        thermalenergy_pool: heatpumpVisibility[2] === 1 ? heatpumpValues[153] / 10 : 'no', // #62
        thermalenergy_total: heatpumpValues[154] / 10,

        analogOut1: heatpumpValues[156],
        analogOut2: heatpumpValues[157],
        Time_Heissgas: heatpumpValues[158],
        Temp_Lueftung_Zuluft: heatpumpValues[159] / 10,
        Temp_Lueftung_Abluft: heatpumpValues[160] / 10,

        hours_solar: heatpumpVisibility[248] === 1 ? Math.round(heatpumpValues[161] / 3600) : 'no', // #52
        analogOut3: heatpumpValues[162],
        analogOut4: heatpumpVisibility[267] === 1 ? heatpumpValues[163] : 'no', // #73 - Voltage heating system circulation pump

        Out_VZU: heatpumpValues[164],
        Out_VAB: heatpumpValues[165],
        Out_VSK: heatpumpValues[166],
        Out_FRH: heatpumpValues[167],
        AnalogIn2: heatpumpValues[168],
        AnalogIn3: heatpumpValues[169],
        SAXin: heatpumpValues[170],
        SPLin: heatpumpValues[171],
        Compact_exists: heatpumpValues[172],
        Durchfluss_WQ: heatpumpValues[173],
        LIN_exists: heatpumpValues[174],
        LIN_TUE: heatpumpValues[175],
        LIN_TUE1: heatpumpValues[176],
        LIN_VDH: heatpumpValues[177],
        LIN_UH: heatpumpValues[178],
        LIN_UH_Soll: heatpumpValues[179],
        LIN_HD: heatpumpValues[180],
        LIN_ND: heatpumpValues[181],
        LIN_VDH_out: heatpumpValues[182],

        // Only available with newer firmwares
        compressor_frequency: available(heatpumpValues, 231, identity), // Verdichterfrequenz, unit: Hz
        compressor_frequency_target: available(heatpumpValues, 236, identity), // unit: Hz
        thermal_power: available(heatpumpValues, 257, identity), // Heizleistung Ist, unit: W
        electrical_power: available(heatpumpValues, 268, identity), // Leistungsaufnahme, unit: W
    };
}

function processParameters(heatpumpParameters, heatpumpVisibility, texts) {
    let additionalParameters = {};
    if (typeof this.options.onProcessParameters === 'function') {
        additionalParameters = this.options.onProcessParameters(heatpumpParameters, heatpumpVisibility);
    }

    return {
        ...additionalParameters,
        heating_temperature: heatpumpParameters[1] / 10, // #54 - returnTemperatureSetBack
        warmwater_temperature: heatpumpParameters[2] / 10,
        heating_operation_mode: heatpumpParameters[3], // #10
        warmwater_operation_mode: heatpumpParameters[4], // #7

        heating_operation_mode_string: utils.createOperationStateString(heatpumpParameters[3], texts),
        warmwater_operation_mode_string: utils.createOperationStateString(heatpumpParameters[4], texts),

        heating_curve_end_point: heatpumpVisibility[207] === 1 ? heatpumpParameters[11] / 10 : 'no', // #69
        heating_curve_parallel_offset: heatpumpVisibility[207] === 1 ? heatpumpParameters[12] / 10 : 'no', // #70
        deltaHeatingReduction: heatpumpParameters[13] / 10, // #47

        mk1_curve_end_point: heatpumpVisibility[207] === 1 ? heatpumpParameters[14] / 10 : 'no', // #69
        mk1_curve_parallel_offset: heatpumpVisibility[207] === 1 ? heatpumpParameters[15] / 10 : 'no', // #70
        deltaMk1Reduction: heatpumpParameters[16] / 10, // #47

        mk2_curve_end_point: heatpumpParameters[141] / 10,
        mk2_curve_parallel_offset: heatpumpParameters[142] / 10,
        deltaMk2Reduction: heatpumpParameters[143] / 10,

        mk3_curve_end_point: heatpumpParameters[774] / 10,
        mk3_curve_parallel_offset: heatpumpParameters[775] / 10,
        deltaMk3Reduction: heatpumpParameters[776] / 10,

        heatSourcedefrostAirThreshold: heatpumpVisibility[97] === 1 ? heatpumpParameters[44] / 10 : 'no', // #71

        hotWaterTemperatureHysteresis: heatpumpParameters[74] / 10, // #49

        returnTemperatureHysteresis: heatpumpVisibility[93] === 1 ? heatpumpParameters[88] / 10 : 'no', // #68

        // Freig. 2.VD: Einstellung der minimalen Außentemperatur, von der ab der 2. Verdichter bedarfsgerecht freigegeben werden kann. Oberhalb der eingestellten Außentemperatur bleibt der 2. Verdichter gesperrt.
        heatingTemperatureOutside2ndCompressor: heatpumpParameters[95] / 10,
        // Vorl 2.VD WW: Vorlauf 2. Verdichter Trinkwarmwasser Einstellung der Vorlauftemperatur, von der ab mit dem zweiten Verdichter Trinkwarmwasser bereitet wird zur Optimierung der Ladezeit und der erreichbaren Trinkwarmwassertemperaturen.
        hotwaterTemperatureForerun2ndCompressor: heatpumpParameters[96] / 10,

        heatSourcedefrostAirEnd: heatpumpVisibility[105] === 1 ? heatpumpParameters[98] / 10 : 'no', // #72

        temperature_hot_water_target: heatpumpParameters[105] / 10,

        cooling_operation_mode: heatpumpParameters[108],

        cooling_release_temperature: heatpumpParameters[110] / 10,
        thresholdTemperatureSetBack: heatpumpParameters[111] / 10, // #48

        cooling_inlet_temp: heatpumpParameters[132] / 10,

        hotWaterCircPumpDeaerate: heatpumpVisibility[167] === 1 ? heatpumpParameters[684] : 'no', // #61

        solarPumpDeaerate: heatpumpVisibility[167] === 1 ? heatpumpParameters[688] : 'no',

        runDeaerate: heatpumpVisibility[167] === 1 ? heatpumpParameters[158] : 'no',

        heatingLimit: heatpumpParameters[699], // #11
        thresholdHeatingLimit: heatpumpParameters[700] / 10, // #21

        cooling_start_after_hours: heatpumpParameters[850],
        cooling_stop_after_hours: heatpumpParameters[851],

        typeSerial:
            heatpumpParameters[874].toString().substr(0, 4) +
            '/' +
            heatpumpParameters[874].toString().substr(4) +
            '-' +
            heatpumpParameters[875].toString(16).toUpperCase(),

        returnTemperatureTargetMin: heatpumpParameters[979] / 10, // #63

        temperature_supply_limit: heatpumpParameters[149] / 10, // unit °C
        temperature_return_limit: heatpumpParameters[87] / 10, // unit °C
        temperature_outdoor_max: heatpumpParameters[91] / 10, // unit °C
        temperature_outdoor_min: heatpumpParameters[92] / 10, // unit °C
        temperature_ZWE_possible: heatpumpParameters[90] / 10, // unit °C

        temperature_hot_water_limit: heatpumpParameters[47] / 10,
        //'possible_temperature_hot_water_limit2': heatpumpParameters[84] / 10,
        //'possible_temperature_hot_water_limit3': heatpumpParameters[973] / 10,

        heating_system_circ_pump_voltage_nominal: heatpumpParameters[867] / 100,
        heating_system_circ_pump_voltage_minimal: heatpumpParameters[868] / 100,

        // ---- Timer table configurations ----

        // Activated timer table for heating operation.
        // Possible values: 0=week (monday-sunday), 1=5+2 (monday-friday), 2=days (mo, tue, ...)
        heatingOperationTimerTableSelected: heatpumpParameters[222],
        heatingOperationTimerTableSelectedString: utils.createTimerTableTypeString(heatpumpParameters[222], texts), // string representation
        // heating operation table 0: week
        heatingOperationTimerTableWeek: utils.createTimerTable(heatpumpParameters, 223, 3), // 223..528
        // heating operation table 1: 5+2
        heatingOperationTimerTable52MonFri: utils.createTimerTable(heatpumpParameters, 229, 3), // 229..234
        heatingOperationTimerTable52SatSun: utils.createTimerTable(heatpumpParameters, 235, 3), // 235..240
        // heating operation table 2: day
        heatingOperationTimerTableDaySunday: utils.createTimerTable(heatpumpParameters, 241, 3), // 241..246
        heatingOperationTimerTableDayMonday: utils.createTimerTable(heatpumpParameters, 247, 3), // 247..252
        heatingOperationTimerTableDayTuesday: utils.createTimerTable(heatpumpParameters, 253, 3), // 253..258
        heatingOperationTimerTableDayWednesday: utils.createTimerTable(heatpumpParameters, 259, 3), // 259..264
        heatingOperationTimerTableDayThursday: utils.createTimerTable(heatpumpParameters, 265, 3), // 265..270
        heatingOperationTimerTableDayFriday: utils.createTimerTable(heatpumpParameters, 271, 3), // 271..276
        heatingOperationTimerTableDaySaturday: utils.createTimerTable(heatpumpParameters, 277, 3), // 277..282

        // Activated timer table for hot water operation.
        // Possible values: 0=week (monday-sunday), 1=5+2 (monday-friday), 2=days (mo, tue, ...)
        hotWaterOperationTimerTableSelected: heatpumpParameters[405],
        hotWaterOperationTimerTableSelectedString: utils.createTimerTableTypeString(heatpumpParameters[405], texts), // string representation

        // Important: hot water operation table specifies operation in inverse logic. Therefore swap the on/off times.
        // hot water operation table 0: week.
        hotWaterOperationTimerTableWeek: utils.createTimerTable(heatpumpParameters, 406, 5, true), // 406..415
        // hot water operation table 1: 5+2
        hotWaterOperationTimerTable52MonFri: utils.createTimerTable(heatpumpParameters, 416, 5, true), // 416..425
        hotWaterOperationTimerTable52SatSun: utils.createTimerTable(heatpumpParameters, 426, 5, true), // 426..435
        // hot water operation table 2: day
        hotWaterOperationTimerTableDaySunday: utils.createTimerTable(heatpumpParameters, 436, 5, true), // 436..445
        hotWaterOperationTimerTableDayMonday: utils.createTimerTable(heatpumpParameters, 446, 5, true), // 446..455
        hotWaterOperationTimerTableDayTuesday: utils.createTimerTable(heatpumpParameters, 456, 5, true), // 456..465
        hotWaterOperationTimerTableDayWednesday: utils.createTimerTable(heatpumpParameters, 466, 5, true), // 466..475
        hotWaterOperationTimerTableDayThursday: utils.createTimerTable(heatpumpParameters, 476, 5, true), // 476..485
        hotWaterOperationTimerTableDayFriday: utils.createTimerTable(heatpumpParameters, 486, 5, true), // 486..495
        hotWaterOperationTimerTableDaySaturday: utils.createTimerTable(heatpumpParameters, 496, 5, true), // 496..505

        // Activated timer table for hot water circulation pump.
        // Possible values: 0=week (monday-sunday), 1=5+2 (monday-friday), 2=days (mo, tue, ...)
        hotWaterCircPumpTimerTableSelected: heatpumpParameters[506],
        hotWaterCircPumpTimerTableSelectedString: utils.createTimerTableTypeString(heatpumpParameters[506], texts), // string representation
        // hot water circulation pump table 0: week
        hotWaterCircPumpTimerTableWeek: utils.createTimerTable(heatpumpParameters, 507, 5), // 507..516
        // hot water circulation pump table 1: 5+2
        hotWaterCircPumpTimerTable52MonFri: utils.createTimerTable(heatpumpParameters, 517, 5), // 517..526
        hotWaterCircPumpTimerTable52SatSun: utils.createTimerTable(heatpumpParameters, 527, 5), // 527..536
        // hot water circulation pump table 2: day
        hotWaterCircPumpTimerTableDaySunday: utils.createTimerTable(heatpumpParameters, 537, 5), // 537..546
        hotWaterCircPumpTimerTableDayMonday: utils.createTimerTable(heatpumpParameters, 547, 5), // 547..556
        hotWaterCircPumpTimerTableDayTuesday: utils.createTimerTable(heatpumpParameters, 557, 5), // 557..566
        hotWaterCircPumpTimerTableDayWednesday: utils.createTimerTable(heatpumpParameters, 567, 5), // 567..576
        hotWaterCircPumpTimerTableDayThursday: utils.createTimerTable(heatpumpParameters, 577, 5), // 577..586
        hotWaterCircPumpTimerTableDayFriday: utils.createTimerTable(heatpumpParameters, 587, 5), // 587..596
        hotWaterCircPumpTimerTableDaySaturday: utils.createTimerTable(heatpumpParameters, 597, 5), // 597..606

        hotWaterCircPumpOnTime: heatpumpParameters[697], // Time in minutes the circ pump is turned on within one cycle.
        hotWaterCircPumpOffTime: heatpumpParameters[698], // Time in minutes the circ pump is turned off within one cycle.

        // thermal desinfection
        thermal_desinfection_on_monday: heatpumpParameters[20],
        thermal_desinfection_on_tuesday: heatpumpParameters[21],
        thermal_desinfection_on_wednesday: heatpumpParameters[22],
        thermal_desinfection_on_thursday: heatpumpParameters[23],
        thermal_desinfection_on_friday: heatpumpParameters[24],
        thermal_desinfection_on_saturday: heatpumpParameters[25],
        thermal_desinfection_on_sunday: heatpumpParameters[26],
        thermal_desinfection_continuous_operation: heatpumpParameters[27],
    };
}

function onOff(value) {
    return value === 'no' ? 'no' : value ? 'on' : 'off';
}

Luxtronik.prototype._processData = function (data, duration, rawdata) {
    const heatpumpParameters = utils.toInt32ArrayReadBE(data.parameters);
    const heatpumpValues = utils.toInt32ArrayReadBE(data.values);
    const heatpumpVisibility = data.visibilities;

    if (rawdata) {
        return {
            values: '[' + heatpumpValues + ']',
            parameters: '[' + heatpumpParameters + ']',
        };
    }

    const values = processValues.call(this, heatpumpValues, heatpumpVisibility, this._texts);
    const parameters = processParameters.call(this, heatpumpParameters, heatpumpVisibility, this._texts);

    // Consumed energy (Eingesetzte Energie), unit: kWh. Only available with newer firmwares.
    // These counters are values, but the heat pump offers them as parameters.
    values.electricalenergy_heating = available(heatpumpParameters, 1136, tenth);
    values.electricalenergy_warmwater = available(heatpumpParameters, 1137, tenth);
    values.electricalenergy_cooling = available(heatpumpParameters, 1139, tenth);

    // flow rate
    values.flowRate = heatpumpParameters[870] !== 0 ? heatpumpValues[155] : 'no'; // #19

    // skips inconsistent flow rates (known problem of the used flow measurement devices)
    if (values.flowRate === 0 && values.heatingSystemCircPump === 'on') {
        values.flowRate = 'inconsistent';
    }

    parameters.hotWaterCircPumpDeaerate = onOff(parameters.hotWaterCircPumpDeaerate);
    parameters.solarPumpDeaerate = onOff(parameters.solarPumpDeaerate);
    parameters.runDeaerate = onOff(parameters.runDeaerate);

    values.opStateHeatingString = utils.createHeatingStateString(values, parameters, this._texts);

    return {
        values,
        parameters,
        additional: {
            reading_calculated_time_ms: duration,
        },
    };
};

// Calls back outside of any promise, so that exceptions of the callback stay exceptions of the application
function callBack(callback, error, data) {
    process.nextTick(callback, error, data);
}

Luxtronik.prototype._enqueue = function (job) {
    const result = this._lastJob.then(job);
    this._lastJob = result.catch(() => {});
    return result;
};

Luxtronik.prototype._startRead = function (rawdata, callback) {
    if (this._waitingRead !== null) {
        // There is already a read waiting for execution. Share its result, instead of letting the queue grow.
        this._waitingRead.push({ rawdata, callback });
        return;
    }

    const readers = [{ rawdata, callback }];
    this._waitingRead = readers;

    this._enqueue(async () => {
        if (this._waitingRead === readers) {
            this._waitingRead = null;
        }
        const startTime = Date.now();
        const data = await client.readAll(this._target);
        return { data, duration: Date.now() - startTime };
    }).then(
        ({ data, duration }) => {
            for (const reader of readers) {
                let result;
                try {
                    result = this._processData(data, duration, reader.rawdata);
                } catch (error) {
                    callBack(reader.callback, error);
                    continue;
                }
                callBack(reader.callback, null, result);
            }
        },
        (error) => {
            for (const reader of readers) {
                callBack(reader.callback, error);
            }
        },
    );
};

Luxtronik.prototype._startWrite = function (setParameter, setValue, callback) {
    // Reads requested from now on have to see the new value
    this._waitingRead = null;

    this._enqueue(() => client.writeParameter(this._target, setParameter, setValue)).then(
        (echo) => callBack(callback, null, { msg: 'write ok', echo }),
        (error) => callBack(callback, error),
    );
};

const writeParameters = Object.freeze({
    heating_target_temperature: { parameter: 1, factor: 10, min: -10, max: 10 },
    warmwater_target_temperature: { parameter: 2, factor: 10, min: 30, max: 65 },
    heating_operation_mode: { parameter: 3, allowed: [0, 1, 2, 3, 4] },
    warmwater_operation_mode: { parameter: 4, allowed: [0, 1, 2, 3, 4] },
    heating_curve_end_point: { parameter: 11, factor: 10, min: 20, max: 70 },
    heating_curve_parallel_offset: { parameter: 12, factor: 10, min: 5, max: 35 },
    deltaHeatingReduction: { parameter: 13, factor: 10, min: -15, max: 10 },
    mk1_curve_end_point: { parameter: 14, factor: 10, min: 20, max: 70 },
    mk1_curve_parallel_offset: { parameter: 15, factor: 10, min: 5, max: 35 },
    deltaMk1Reduction: { parameter: 16, factor: 10, min: -15, max: 10 },
    thermal_desinfection_on_monday: { parameter: 20, isSwitch: true, allowed: [0, 1] },
    thermal_desinfection_on_tuesday: { parameter: 21, isSwitch: true, allowed: [0, 1] },
    thermal_desinfection_on_wednesday: { parameter: 22, isSwitch: true, allowed: [0, 1] },
    thermal_desinfection_on_thursday: { parameter: 23, isSwitch: true, allowed: [0, 1] },
    thermal_desinfection_on_friday: { parameter: 24, isSwitch: true, allowed: [0, 1] },
    thermal_desinfection_on_saturday: { parameter: 25, isSwitch: true, allowed: [0, 1] },
    thermal_desinfection_on_sunday: { parameter: 26, isSwitch: true, allowed: [0, 1] },
    thermal_desinfection_continuous_operation: { parameter: 27, isSwitch: true, allowed: [0, 1] },
    hotwater_temperature_hysteresis: { parameter: 74, factor: 10 },
    return_temperature_hysteresis: { parameter: 88, factor: 10 },
    temperature_ZWE_possible: { parameter: 90, factor: 10, min: -20, max: 20 },
    heating_temperature_outside_2nd_compressor: { parameter: 95, factor: 10, min: -20, max: 30 },
    hotwater_temperature_forerun_2nd_compressor: { parameter: 96, factor: 10, min: 10, max: 70 },
    temperature_hot_water_target: { parameter: 105, factor: 10 },
    cooling_operation_mode: { parameter: 108, isSwitch: true },
    cooling_release_temp: { parameter: 110, factor: 10 },
    cooling_inlet_temp: { parameter: 132, factor: 10 },
    mk2_curve_end_point: { parameter: 141, factor: 10, min: 20, max: 70 },
    mk2_curve_parallel_offset: { parameter: 142, factor: 10, min: 5, max: 35 },
    deltaMk2Reduction: { parameter: 143, factor: 10, min: -15, max: 10 },
    temperature_supply_limit: { parameter: 149, factor: 10, min: 35, max: 75 },
    runDeaerate: { parameter: 158, isSwitch: true },
    hotWaterCircPumpDeaerate: { parameter: 684, isSwitch: true },
    solarPumpDeaerate: { parameter: 688, isSwitch: true },
    mk3_curve_end_point: { parameter: 774, factor: 10, min: 20, max: 70 },
    mk3_curve_parallel_offset: { parameter: 775, factor: 10, min: 5, max: 35 },
    deltaMk3Reduction: { parameter: 776, factor: 10, min: -15, max: 10 },
    cooling_start: { parameter: 850 },
    cooling_stop: { parameter: 851 },
    heating_system_circ_pump_voltage_nominal: { parameter: 867, factor: 100 },
    heating_system_circ_pump_voltage_minimal: { parameter: 868, factor: 100 },
});

Luxtronik.prototype._handleWriteCommand = function (parameterName, realValue, callback) {
    const definition = utils.lookup(writeParameters, parameterName);
    if (definition === undefined) {
        return callBack(callback, new Error('Wrong data: unknown parameter ' + parameterName));
    }

    const { parameter, factor = 1, min = -Infinity, max = Infinity, allowed, isSwitch } = definition;
    const value = utils.toNumber(isSwitch && typeof realValue === 'boolean' ? Number(realValue) : realValue);
    if (value === undefined || (allowed && !allowed.includes(value))) {
        return callBack(callback, new Error('Wrong data: invalid value for ' + parameterName));
    }
    this._writeInteger(parameter, Math.min(Math.max(value, min), max) * factor, callback);
};

Luxtronik.prototype._writeInteger = function (parameter, value, callback) {
    const rounded = Math.round(value);
    if (!utils.isInt32(parameter) || parameter < 0 || !utils.isInt32(rounded)) {
        return callBack(callback, new Error('Wrong data: parameter or value out of range'));
    }
    this._startWrite(parameter, rounded, callback);
};

Luxtronik.prototype.read = function (rawdata, callback) {
    if (rawdata instanceof Function) {
        callback = rawdata;
        rawdata = false;
    }
    this._startRead(rawdata, callback);
};

Luxtronik.prototype.readRaw = function (callback) {
    this._startRead(true, callback);
};

Luxtronik.prototype.write = function (parameterName, realValue, callback = function () {}) {
    this._handleWriteCommand(parameterName, realValue, callback);
};

Luxtronik.prototype.writeRaw = function (parameterNumber, rawValue, callback = function () {}) {
    if (typeof parameterNumber !== 'number' || typeof rawValue !== 'number') {
        return callBack(callback, new Error('RAW write operation requires parameter and value as number!'));
    }
    this._writeInteger(parameterNumber, rawValue, callback);
};

const createConnection = function (host, port, options) {
    return new Luxtronik(host, port, options);
};

module.exports.createConnection = createConnection;
module.exports.writableParameters = Object.freeze(Object.keys(writeParameters));
