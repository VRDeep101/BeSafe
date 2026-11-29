/*
 * BeSafe - loc.js
 * Geolocation helpers, last known fallback, and Google Maps link formatting.
 */
(function () {
  'use strict';

  var BeSafe = (window.BeSafe = window.BeSafe || {});
  var LAST_KEY = 'last_location';

  function isSupported() {
    return typeof navigator !== 'undefined' && 'geolocation' in navigator;
  }

  function toPos(p) {
    try {
      return {
        lat: p.coords.latitude,
        lng: p.coords.longitude,
        accuracy: Math.round(p.coords.accuracy || 0),
        time: p.timestamp || Date.now()
      };
    } catch (e) {
      throw new Error('Your location could not be read.');
    }
  }

  function errorText(err) {
    if (!err) return 'Your location could not be found.';
    if (err.code === 1) return 'Location access is blocked. Allow location for this site in your browser settings.';
    if (err.code === 2) return 'Your location is not available right now. Try moving to an open area.';
    if (err.code === 3) return 'Finding your location took too long. Try again.';
    return 'Your location could not be found.';
  }

  function saveLast(pos) {
    BeSafe.util.safe(function () {
      BeSafe.storage.set(LAST_KEY, pos);
    });
  }

  function getLast() {
    return BeSafe.util.safe(function () {
      var pos = BeSafe.storage.get(LAST_KEY, null);
      return pos && typeof pos.lat === 'number' && typeof pos.lng === 'number' ? pos : null;
    }, null);
  }

  function getCurrent(timeoutMs) {
    return new Promise(function (resolve, reject) {
      if (!isSupported()) {
        reject(new Error('This device does not support location.'));
        return;
      }
      try {
        navigator.geolocation.getCurrentPosition(
          function (p) {
            try {
              var pos = toPos(p);
              saveLast(pos);
              resolve(pos);
            } catch (e) {
              reject(new Error('Your location could not be read.'));
            }
          },
          function (err) {
            reject(new Error(errorText(err)));
          },
          { enableHighAccuracy: true, timeout: timeoutMs || 10000, maximumAge: 30000 }
        );
      } catch (e) {
        reject(new Error('Your location could not be requested.'));
      }
    });
  }

  async function getBest(timeoutMs) {
    try {
      return await getCurrent(timeoutMs);
    } catch (e) {
      var last = getLast();
      if (last) return Object.assign({}, last, { stale: true });
      throw e;
    }
  }

  function watch(onPos, onError) {
    if (!isSupported()) return null;
    return BeSafe.util.safe(function () {
      return navigator.geolocation.watchPosition(
        function (p) {
          try {
            var pos = toPos(p);
            saveLast(pos);
            onPos(pos);
          } catch (e) {
            if (onError) onError(new Error('Your location could not be read.'));
          }
        },
        function (err) {
          if (onError) onError(new Error(errorText(err)));
        },
        { enableHighAccuracy: true, maximumAge: 15000, timeout: 30000 }
      );
    }, null, function () {
      if (onError) onError(new Error('Location tracking could not start.'));
    });
  }

  function clearWatch(id) {
    BeSafe.util.safe(function () {
      if (id !== null && id !== undefined && isSupported()) {
        navigator.geolocation.clearWatch(id);
      }
    }, undefined, 'Location tracking could not be stopped.');
  }

  function mapsLink(pos) {
    return BeSafe.util.safe(function () {
      if (!pos) return '';
      return 'https://www.google.com/maps?q=' + pos.lat.toFixed(6) + ',' + pos.lng.toFixed(6);
    }, '');
  }

  function describe(pos) {
    return BeSafe.util.safe(function () {
      if (!pos) return 'Not set';
      var text = pos.lat.toFixed(5) + ', ' + pos.lng.toFixed(5);
      if (pos.accuracy) text += ' (within ' + pos.accuracy + ' m)';
      return text;
    }, 'Unknown');
  }

  BeSafe.loc = {
    isSupported: isSupported,
    getCurrent: getCurrent,
    getBest: getBest,
    getLast: getLast,
    watch: watch,
    clearWatch: clearWatch,
    mapsLink: mapsLink,
    describe: describe
  };
})();
