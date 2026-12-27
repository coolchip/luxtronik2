'use strict';

const fs = require('fs');

const luxtronik = require('./luxtronik');

// Usage: node example.js <ip address of your heat pump> [port]
const [host = '127.0.0.1', port = 8888] = process.argv.slice(2);
const pump = luxtronik.createConnection(host, port);

pump.read(function (err, data) {
    if (err) {
        return console.log(err);
    }
    console.log(data);
    console.log(data.values.errors);

    fs.writeFileSync('data.json', JSON.stringify(data, null, 4));
});

/*
pump.write('warmwater_target_temperature', 60);
pump.write('heating_operation_mode', 0, function (err, data) {
    if (err) {
        return console.log(err);
    }
    console.log(data);
});
*/
