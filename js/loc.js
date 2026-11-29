/*
 * BeSafe - loc.js
 * Geolocation helpers: current position, watching, last known position,
 * and Google Maps links.
 */
(function () {
  'use strict';

  var BeSafe = (window.BeSafe = window.BeSafe || {});
  var LAST_KEY = 'last_location';

  function isSupported() {
    try {
      return 'geolocation' in navigator;
    } catch (e) {
      return false;
    }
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
    try {
      if (!err) return 'Your location could not be found.';
      if (err.code === 1) return 'Location access is blocked. Allow location for this site in your browser settings.';
      if (err.code === 2) return 'Your location is not available right now. Try moving to an open area.';
      if (err.code === 3) return 'Finding your location took too long. Try again.';
      return 'Your location could not be found.';
    } catch (e) {
      return 'Your location could not be found.';
    }
  }

  function saveLast(pos) {
    try {
      BeSafe.storage.set(LAST_KEY, pos);
    } catch (e) {
      /* Not critical: the last position is only a fallback. */
    }
  }

  function getLast() {
    try {
      var pos = BeSafe.storage.get(LAST_KEY, null);
      if (pos && typeof pos.lat === 'number' && typeof pos.lng === 'number') return pos;
      return null;
    } catch (e) {
      return null;
    }
  }

  function getCurrent(timeoutMs) {
    return new Promise(function (resolve, reject) {
      try {
        if (!isSupported()) {
          reject(new Error('This device does not support location.'));
          return;
        }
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

  /* Current position, or the last known one (marked stale) if that fails. */
  async function getBest(timeoutMs) {
    try {
      return await getCurrent(timeoutMs);
    } catch (e) {
      var last = getLast();
      if (last) {
        return Object.assign({}, last, { stale: true });
      }
      throw e;
    }
  }

  function watch(onPos, onError) {
    try {
      if (!isSupported()) return null;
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
    } catch (e) {
      if (onError) onError(new Error('Location tracking could not start.'));
      return null;
    }
  }

  function clearWatch(id) {
    try {
      if (id !== null && id !== undefined && isSupported()) {
        navigator.geolocation.clearWatch(id);
      }
    } catch (e) {
      BeSafe.util.notify('Location tracking could not be stopped.', 'error');
    }
  }

  function mapsLink(pos) {
    try {
      if (!pos) return '';
      return 'https://www.google.com/maps?q=' + pos.lat.toFixed(6) + ',' + pos.lng.toFixed(6);
    } catch (e) {
      return '';
    }
  }

  function describe(pos) {
    try {
      if (!pos) return 'Not set';
      var text = pos.lat.toFixed(5) + ', ' + pos.lng.toFixed(5);
      if (pos.accuracy) text += ' (within ' + pos.accuracy + ' m)';
      return text;
    } catch (e) {
      return 'Unknown';
    }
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
