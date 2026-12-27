v3.0.0 [see migrating guide](MIGRATING.md)
========================================================
  * fix crash "Cannot read properties of null (reading 'end')" on connection errors (#39, #44)
  * callback is called exactly once, also if the heat pump doesn't respond or closes the connection. New option `timeout`
  * reads and writes of one connection object are queued. They no longer disturb each other
  * read parameters again instead of returning the error "heatpump busy", if someone else changed a parameter
  * return an error if the heat pump rejects a written parameter
  * never write invalid values (undefined, NaN, empty strings...). They were sent as 0
  * add thermal and electrical power, consumed energy and compressor frequency of newer firmwares (#33, #41, #55)
  * add average runtime of the compressors (#51)
  * add extended state 15 "Stoerung", including the text of the latest error (#57)
  * add english texts. New option `language` (#46)
  * read and write heating curves of mixing circuits 2 and 3 (#58)
  * write limits of supply temperature and second heat generator, write thermal disinfection
  * correct texts "AbtauenAbtauen (Kreisumkehr)", "AbtauenLuftabtauen" and "Lauftabtau". Empty entries of the error list are "Kein Fehler"
  * remove dependency "net" and all unused development dependencies
  * new tests with a simulated heat pump, replace Travis CI with GitHub Actions
  * require Node.js 18.5

v1.0.0 / 25 Jul 2017 [see migrating guide](MIGRATING.md) 
========================================================
  * create object with luxtronik.createConnection() instead of "new"
  * return errors in callback instead of winston.log them
  * use error-first standard for handling callback parameters
  * correct spelling of "temperature" at write function
  * add early returns for cleaner functions
  * add installation how-to and rewrite example code
  * update dev-dependecies

v0.1.2 / 13 Apr 2017
====================
  * enable strict mode in all js files (**thanks to marcus**)

v0.1.1 / 13 Apr 2017
====================
  * insert roadmap
  * use of luxtronik always creates a new object - even without "new"
  * moved some code, renamed some functions and rewrite some passages to make the code more readable
  * add eslint to project and fix some eslint problems

v0.1.0 / 12 Apr 2017
====================
  * added missing error event handlers for client connection (**thanks to marcus**)
  * fixed handling, when heatpump is busy (**thanks to marcus**)
  * return plain text for error code and outage codes (**thanks to bakito**)

v0.0.2 / 11 Apr 2017
====================
  * add readRaw() function to get the raw data from the pump
  * code correctness

v0.0.1 / 06 Apr 2017
====================
  * first official release