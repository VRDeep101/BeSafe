/*
 * BeSafe - permissions.js
 * Requests location only after explaining why the app needs it.
 */
(function () {
  'use strict';

  var ANSWER_KEY = 'sr_perm_location';
  var LOCATION_KEY = 'sr_last_location';
  var activeResolver = null;
  var activeTrackMode = false;
  var initialized = false;

  function getAnswer() {
    try {
      return window.localStorage.getItem(ANSWER_KEY) || '';
    } catch (e) {
      throw new Error('Location permission settings could not be read.');
    }
  }

  function setAnswer(answer) {
    try {
      window.localStorage.setItem(ANSWER_KEY, answer);
    } catch (e) {
      updateSettingsStatus('Location settings could not be saved.');
    }
  }

  function updateSettingsStatus(message) {
    try {
      var status = document.getElementById('settings-location-status');
      if (status) {
        status.textContent = message ||
          (getAnswer() === 'granted' ? 'Location is on.' :
            'Location is off. SOS will send without location.');
      }
    } catch (e) {
      throw new Error('The location status could not be displayed.');
    }
  }

  function updatePermissionCopy(isTrack) {
    try {
      var message = document.getElementById('permission-message');
      if (!message) return;
      message.textContent = isTrack
        ? 'Allow your location to see the route to this person.'
        : 'BeSafe needs your location to send your position in an SOS and to show routes to a person you track. Allow location?';
    } catch (e) {
      throw new Error('The location permission message could not be shown.');
    }
  }

  function showCard(isTrack) {
    try {
      updatePermissionCopy(isTrack);
      var card = document.getElementById('permission-card');
      if (card) card.hidden = false;
    } catch (e) {
      throw new Error('The location permission card could not be opened.');
    }
  }

  function hideCard() {
    try {
      var card = document.getElementById('permission-card');
      if (card) card.hidden = true;
    } catch (e) {
      throw new Error('The location permission card could not be closed.');
    }
  }

  function saveLocation(position) {
    try {
      if (!position || typeof position.lat !== 'number' || typeof position.lng !== 'number') {
        throw new Error('A valid location is required.');
      }
      var saved = {
        lat: position.lat,
        lng: position.lng,
        accuracy: Number(position.accuracy) || 0,
        time: Number(position.time) || Date.now()
      };
      window.localStorage.setItem(LOCATION_KEY, JSON.stringify(saved));
      if (window.App && typeof window.App.onViewerLocation === 'function') {
        window.App.onViewerLocation(saved);
      }
      return saved;
    } catch (e) {
      throw new Error('Your last known location could not be saved.');
    }
  }

  function readLastLocation() {
    try {
      var raw = window.localStorage.getItem(LOCATION_KEY);
      var position = raw ? JSON.parse(raw) : null;
      return position && typeof position.lat === 'number' &&
        typeof position.lng === 'number' ? position : null;
    } catch (e) {
      throw new Error('Your last known location could not be read.');
    }
  }

  function resolveActive(position) {
    try {
      if (typeof activeResolver === 'function') activeResolver(position || null);
      activeResolver = null;
    } catch (e) {
      activeResolver = null;
      throw new Error('The location request could not be completed.');
    }
  }

  function requestLocation() {
    try {
      return new Promise(function (resolve) {
        if (!navigator.geolocation ||
            typeof navigator.geolocation.getCurrentPosition !== 'function') {
          setAnswer('not-now');
          updateSettingsStatus('Location is off. SOS will send without location.');
          hideCard();
          resolveActive(null);
          resolve(null);
          return;
        }
        navigator.geolocation.getCurrentPosition(function (result) {
          try {
            var position = saveLocation({
              lat: result.coords.latitude,
              lng: result.coords.longitude,
              accuracy: result.coords.accuracy,
              time: result.timestamp
            });
            setAnswer('granted');
            updateSettingsStatus('Location is on.');
            hideCard();
            resolveActive(position);
            resolve(position);
          } catch (e) {
            updateSettingsStatus('Your location could not be saved.');
            resolveActive(null);
            resolve(null);
          }
        }, function (error) {
          try {
            if (error && error.code === 1) setAnswer('denied');
            else setAnswer('not-now');
            updateSettingsStatus('Location is off. SOS will send without location.');
            hideCard();
            resolveActive(null);
            resolve(null);
          } catch (e) {
            resolveActive(null);
            resolve(null);
          }
        }, {
          enableHighAccuracy: true,
          timeout: 12000,
          maximumAge: 30000
        });
      });
    } catch (e) {
      throw new Error('The location permission request could not start.');
    }
  }

  function notNow() {
    try {
      setAnswer('not-now');
      updateSettingsStatus('Location is off. SOS will send without location.');
      hideCard();
      resolveActive(null);
    } catch (e) {
      resolveActive(null);
    }
  }

  function allow() {
    try {
      requestLocation().catch(function () {
        updateSettingsStatus('Location is off. SOS will send without location.');
        hideCard();
        resolveActive(null);
      });
    } catch (e) {
      updateSettingsStatus('Location is off. SOS will send without location.');
      hideCard();
      resolveActive(null);
    }
  }

  function askLocation(options) {
    try {
      var settings = typeof options === 'boolean' ? { track: options } : (options || {});
      activeTrackMode = Boolean(settings.track);
      var answer = getAnswer();

      if (answer === 'granted') return requestLocation();
      if (answer === 'denied' || (answer === 'not-now' && !settings.force)) {
        hideCard();
        updateSettingsStatus('Location is off. SOS will send without location.');
        var savedPosition = readLastLocation();
        if (savedPosition && window.App && typeof window.App.onViewerLocation === 'function') {
          window.App.onViewerLocation(savedPosition);
        }
        return Promise.resolve(savedPosition);
      }

      showCard(activeTrackMode);
      return new Promise(function (resolve) {
        activeResolver = resolve;
      });
    } catch (e) {
      updateSettingsStatus(e.message || 'Location is off. SOS will send without location.');
      return Promise.resolve(null);
    }
  }

  function turnOn() {
    try {
      activeResolver = null;
      return requestLocation();
    } catch (e) {
      updateSettingsStatus('Location is off. SOS will send without location.');
      return Promise.resolve(null);
    }
  }

  function init(isTrack) {
    try {
      if (!initialized) {
        var allowButton = document.getElementById('btn-allow-location');
        var notNowButton = document.getElementById('btn-not-now-location');
        var turnOnButton = document.getElementById('btn-settings-location');
        if (allowButton) allowButton.addEventListener('click', allow);
        if (notNowButton) notNowButton.addEventListener('click', notNow);
        if (turnOnButton) turnOnButton.addEventListener('click', function () {
          turnOn();
        });
        initialized = true;
      }
      updateSettingsStatus();
      return askLocation({ track: Boolean(isTrack), force: Boolean(isTrack) });
    } catch (e) {
      updateSettingsStatus('Location is off. SOS will send without location.');
      return Promise.resolve(null);
    }
  }

  window.Permissions = {
    init: init,
    askLocation: askLocation,
    turnOn: turnOn,
    getLastLocation: readLastLocation
  };
})();
