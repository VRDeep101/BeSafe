/*
 * BeSafe - live.js
 * Firebase live-location publishing and tracking-link display.
 */
(function () {
  'use strict';

  var database = null;
  var initialized = false;

  // TEST MODE ONLY: Firestore rules for live_sessions may use
  // match /live_sessions/{sessionId} { allow read, write: if true; }.
  function isPlaceholder(value) {
    try {
      return typeof value !== 'string' || value.indexOf('YOUR_') === 0;
    } catch (e) {
      throw new Error('Firebase configuration could not be checked.');
    }
  }

  function init() {
    try {
      if (initialized) return true;

      var config = window.CONFIG && window.CONFIG.firebase;
      if (!config || isPlaceholder(config.apiKey) || isPlaceholder(config.authDomain) ||
          isPlaceholder(config.projectId) || isPlaceholder(config.appId)) {
        return false;
      }
      if (!window.firebase || typeof window.firebase.initializeApp !== 'function') {
        throw new Error('Firebase SDK is unavailable.');
      }

      var app = window.firebase.apps && window.firebase.apps.length
        ? window.firebase.app()
        : window.firebase.initializeApp(config);
      database = app.firestore();
      initialized = true;
      return true;
    } catch (e) {
      throw new Error('Firebase could not be initialized. Check the Firebase configuration and SDK.');
    }
  }

  async function publish(sessionId, lat, lng) {
    try {
      if (!sessionId || typeof lat !== 'number' || typeof lng !== 'number') {
        throw new Error('A session and valid coordinates are required.');
      }
      if (!init()) return false;
      await database.collection('live_sessions').doc(sessionId).set({
        lat: lat,
        lng: lng,
        updatedAt: Date.now(),
        active: true
      }, { merge: true });
      return true;
    } catch (e) {
      throw new Error('Live location could not be published. Check your connection and Firebase settings.');
    }
  }

  async function stop(sessionId) {
    try {
      if (!sessionId) throw new Error('A session ID is required.');
      if (!init()) return false;
      await database.collection('live_sessions').doc(sessionId).set({
        active: false,
        updatedAt: Date.now()
      }, { merge: true });
      return true;
    } catch (e) {
      throw new Error('Live location could not be stopped in Firebase.');
    }
  }

  function watchSession(sessionId, callback) {
    try {
      if (!sessionId || typeof callback !== 'function') {
        throw new Error('A session ID and update callback are required.');
      }
      if (!init()) {
        callback({ lat: null, lng: null, updatedAt: null, active: false });
        return function () {};
      }
      return database.collection('live_sessions').doc(sessionId).onSnapshot(function (snapshot) {
        try {
          var data = snapshot.exists ? snapshot.data() : null;
          callback({
            lat: data && typeof data.lat === 'number' ? data.lat : null,
            lng: data && typeof data.lng === 'number' ? data.lng : null,
            updatedAt: data && typeof data.updatedAt === 'number' ? data.updatedAt : null,
            active: Boolean(data && data.active)
          });
        } catch (e) {
          throw new Error('Live tracking update could not be displayed.');
        }
      }, function () {
        try {
          callback({ lat: null, lng: null, updatedAt: null, active: false });
          if (window.BeSafe && window.BeSafe.util) {
            window.BeSafe.util.notify('Live tracking could not be loaded from Firebase.', 'error');
          }
        } catch (e) {
          throw new Error('Live tracking could not be loaded from Firebase.');
        }
      });
    } catch (e) {
      throw new Error('Live tracking could not start. Check the session link and Firebase settings.');
    }
  }

  function createTrackingCard() {
    try {
      var card = document.getElementById('track-card');
      if (card) return card;

      card = document.createElement('section');
      card.id = 'track-card';
      card.className = 'card';
      card.setAttribute('aria-labelledby', 'track-card-title');

      var title = document.createElement('h2');
      title.id = 'track-card-title';
      title.className = 'card-title';
      title.textContent = 'Live tracking';

      var status = document.createElement('p');
      status.id = 'track-status';
      status.className = 'help';
      status.setAttribute('aria-live', 'polite');
      status.textContent = 'Live tracking is off';

      card.appendChild(title);
      card.appendChild(status);
      var grid = document.querySelector('.cards-grid') || document.getElementById('main');
      if (!grid) throw new Error('The tracking card has no page container.');
      grid.insertBefore(card, grid.firstChild);
      return card;
    } catch (e) {
      throw new Error('The live tracking card could not be shown.');
    }
  }

  function showTrackingSession(sessionId) {
    try {
      var card = createTrackingCard();
      card.hidden = false;
      if (!init()) return;

      watchSession(sessionId, function (position) {
        try {
          var status = document.getElementById('track-status');
          if (!position.active || typeof position.lat !== 'number' || typeof position.lng !== 'number') {
            status.textContent = 'Live tracking is off';
            return;
          }
          status.textContent = position.updatedAt
            ? 'Live location updated at ' + new Date(position.updatedAt).toLocaleTimeString() + '.'
            : 'Live location is updating.';
          if (window.MapView && typeof window.MapView.addPin === 'function') {
            window.MapView.addPin({ lat: position.lat, lng: position.lng });
          }
        } catch (e) {
          throw new Error('The live tracking position could not be displayed.');
        }
      });
    } catch (e) {
      var status = document.getElementById('track-status');
      if (status) status.textContent = 'Live tracking is off';
      if (window.BeSafe && window.BeSafe.util) {
        window.BeSafe.util.notify('Live tracking could not be started.', 'error');
      }
    }
  }

  try {
    if (window.MapView && typeof window.MapView.addPin !== 'function' &&
        typeof window.MapView.showUser === 'function') {
      window.MapView.addPin = function (position) {
        try {
          window.MapView.showUser(position);
        } catch (e) {
          throw new Error('The live location pin could not be added to the map.');
        }
      };
    }
  } catch (e) {
    throw new Error('The map could not prepare live tracking.');
  }

  window.Live = {
    init: init,
    publish: publish,
    stop: stop,
    watchSession: watchSession
  };

  function initializeTrackingLink() {
    try {
      var sessionId = new URLSearchParams(window.location.search).get('track');
      if (sessionId) showTrackingSession(sessionId);
    } catch (e) {
      throw new Error('The live tracking link could not be opened.');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeTrackingLink);
  } else {
    initializeTrackingLink();
  }
})();
