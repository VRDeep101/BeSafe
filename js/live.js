/*
 * BeSafe - live.js
 * Firebase live-location publishing and tracking-link display.
 */
(function () {
  'use strict';

  var firestore = null;
  var initialized = false;
  var persistenceStarted = false;
  var trackingUnsubscribe = null;
  var trackingTimeout = null;
  var updateInterval = null;
  var trackingSessionId = null;
  var latestUpdateAt = null;
  var liveActive = false;
  var TRACKING_LIMIT_MS = 2 * 60 * 60 * 1000;

  function isPlaceholder(value) {
    try {
      return typeof value !== 'string' || value.trim() === '' || value.indexOf('YOUR_') === 0;
    } catch (e) {
      throw new Error('Firebase configuration could not be checked.');
    }
  }

  function init() {
    try {
      if (initialized) return firestore;
      var config = window.CONFIG && window.CONFIG.firebase;
      if (!config || isPlaceholder(config.apiKey) || isPlaceholder(config.authDomain) ||
          isPlaceholder(config.projectId) || isPlaceholder(config.appId)) return null;
      if (!window.firebase || typeof window.firebase.initializeApp !== 'function') {
        throw new Error('Firebase SDK did not load.');
      }
      var app = window.firebase.apps && window.firebase.apps.length
        ? window.firebase.app()
        : window.firebase.initializeApp(config);
      firestore = typeof app.firestore === 'function'
        ? app.firestore()
        : window.firebase.firestore();
      initialized = true;
      enableOfflinePersistence();
      return firestore;
    } catch (e) {
      throw new Error('Firebase could not be initialized. Check the Firebase configuration and SDK.');
    }
  }

  function enableOfflinePersistence() {
    try {
      if (persistenceStarted || !firestore ||
          typeof firestore.enablePersistence !== 'function') return;
      persistenceStarted = true;
      try {
        var persistence = firestore.enablePersistence({ synchronizeTabs: true });
        if (persistence && typeof persistence.catch === 'function') {
          persistence.catch(function () {
            if (window.BeSafe && window.BeSafe.util) {
              window.BeSafe.util.notify('Firestore offline storage could not be enabled.', 'error');
            }
          });
        }
      } catch (e) {
        if (window.BeSafe && window.BeSafe.util) {
          window.BeSafe.util.notify('Firestore offline storage could not be enabled.', 'error');
        }
      }
    } catch (e) {
      if (window.BeSafe && window.BeSafe.util) {
        window.BeSafe.util.notify('Firestore offline storage could not be enabled.', 'error');
      }
    }
  }

  async function ensureOwner() {
    try {
      if (!window.firebase || typeof window.firebase.auth !== 'function') {
        throw new Error('Firebase Authentication SDK did not load.');
      }
      var auth = window.firebase.auth();
      if (!auth.currentUser) {
        await auth.signInAnonymously();
      }
      if (!auth.currentUser || !auth.currentUser.uid) {
        throw new Error('A secure location-sharing session could not be created.');
      }
      return auth.currentUser.uid;
    } catch (e) {
      throw new Error(e.message || 'Firebase sign-in is required for private location sharing.');
    }
  }

  async function publish(sessionId, lat, lng) {
    try {
      if (!sessionId || typeof lat !== 'number' || typeof lng !== 'number' ||
          !isFinite(lat) || !isFinite(lng)) {
        throw new Error('A session and valid coordinates are required.');
      }
      var db = init();
      if (!db) throw new Error('Firebase is not configured.');
      var ownerUid = await ensureOwner();
      await db.collection('live_sessions').doc(sessionId).set({
        lat: lat,
        lng: lng,
        updatedAt: Date.now(),
        active: true,
        ownerUid: ownerUid
      }, { merge: true });
      return true;
    } catch (e) {
      throw new Error(e.message || 'Live location could not be published.');
    }
  }

  async function stop(sessionId) {
    try {
      if (!sessionId) throw new Error('A session ID is required.');
      var db = init();
      if (!db) throw new Error('Firebase is not configured.');
      var ownerUid = await ensureOwner();
      await db.collection('live_sessions').doc(sessionId).set({
        active: false,
        updatedAt: Date.now(),
        ownerUid: ownerUid
      }, { merge: true });
      return true;
    } catch (e) {
      throw new Error(e.message || 'Live location could not be stopped in Firebase.');
    }
  }

  function watchSession(sessionId, callback) {
    try {
      if (!sessionId || typeof callback !== 'function') {
        throw new Error('A session ID and update callback are required.');
      }
      var db = init();
      if (!db) {
        callback(null);
        return function () {};
      }
      return db.collection('live_sessions').doc(sessionId).onSnapshot(function (snapshot) {
        try {
          if (!snapshot.exists) {
            callback(null);
            return;
          }
          var data = snapshot.data() || {};
          callback({
            lat: typeof data.lat === 'number' ? data.lat : null,
            lng: typeof data.lng === 'number' ? data.lng : null,
            updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : null,
            active: Boolean(data.active)
          });
        } catch (e) {
          if (window.BeSafe && window.BeSafe.util) {
            window.BeSafe.util.notify('Live tracking could not be displayed.', 'error');
          }
        }
      }, function (error) {
        try {
          callback(null);
          if (error && error.code === 'permission-denied') {
            showTrackStatus('Live tracking is off');
            return;
          }
          if (window.BeSafe && window.BeSafe.util) {
            window.BeSafe.util.notify('Live tracking could not be loaded from Firebase.', 'error');
          }
        } catch (e) {
          if (window.BeSafe && window.BeSafe.util) {
            window.BeSafe.util.notify('Live tracking could not be loaded.', 'error');
          }
        }
      });
    } catch (e) {
      throw new Error(e.message || 'Live tracking could not start.');
    }
  }

  function stopWatching() {
    try {
      if (trackingUnsubscribe) trackingUnsubscribe();
      trackingUnsubscribe = null;
      if (trackingTimeout) window.clearTimeout(trackingTimeout);
      trackingTimeout = null;
      if (updateInterval) window.clearInterval(updateInterval);
      updateInterval = null;
      trackingSessionId = null;
    } catch (e) {
      trackingUnsubscribe = null;
      trackingTimeout = null;
      updateInterval = null;
      throw new Error('The live tracking listener could not be stopped.');
    }
  }

  function showTrackStatus(text) {
    try {
      var status = document.getElementById('track-status');
      if (status) status.textContent = text;
    } catch (e) {
      throw new Error('Live tracking status could not be displayed.');
    }
  }

  function showLiveIndicator(active) {
    try {
      var dot = document.getElementById('live-dot');
      if (dot) {
        dot.hidden = !active;
        dot.setAttribute('aria-label', active ? 'Live' : 'Not live');
      }
    } catch (e) {
      throw new Error('The live status indicator could not be updated.');
    }
  }

  function formatUpdatedAgo() {
    try {
      var label = document.getElementById('track-updated');
      if (!label) return;
      if (!liveActive || !latestUpdateAt) {
        label.textContent = '';
        return;
      }
      var seconds = Math.max(0, Math.floor((Date.now() - latestUpdateAt) / 1000));
      label.textContent = seconds < 5
        ? 'Updated just now.'
        : 'Updated ' + seconds + ' second' + (seconds === 1 ? '' : 's') + ' ago.';
    } catch (e) {
      throw new Error('The last update time could not be shown.');
    }
  }

  function updateTrackPosition(position) {
    try {
      if (window.App && typeof window.App.onTrackedPosition === 'function') {
        window.App.onTrackedPosition(position || null);
      }
    } catch (e) {
      showTrackStatus('Live tracking is off');
    }
  }

  function openFromUrl() {
    try {
      var sessionId = new URLSearchParams(window.location.search).get('track');
      if (!sessionId) return false;
      var card = document.getElementById('track-card');
      if (card) card.hidden = false;
      if (window.App && typeof window.App.switchPanel === 'function') {
        window.App.switchPanel('home');
      } else if (window.App && typeof window.App.switchTab === 'function') {
        window.App.switchTab('home');
      }
      if (trackingSessionId === sessionId && trackingUnsubscribe) return true;
      stopWatching();
      trackingSessionId = sessionId;
      liveActive = false;
      latestUpdateAt = null;
      showLiveIndicator(false);
      showTrackStatus('Live tracking is off');
      formatUpdatedAgo();

      trackingUnsubscribe = watchSession(sessionId, function (position) {
        try {
          if (!position || !position.active ||
              typeof position.lat !== 'number' || typeof position.lng !== 'number') {
            liveActive = false;
            latestUpdateAt = null;
            showLiveIndicator(false);
            showTrackStatus('Live tracking is off');
            formatUpdatedAgo();
            updateTrackPosition(null);
            return;
          }
          liveActive = true;
          latestUpdateAt = position.updatedAt || Date.now();
          showLiveIndicator(true);
          showTrackStatus('Live tracking');
          formatUpdatedAgo();
          if (window.MapView && typeof window.MapView.addPin === 'function') {
            window.MapView.addPin({ lat: position.lat, lng: position.lng });
          }
          updateTrackPosition(position);
        } catch (e) {
          liveActive = false;
          showLiveIndicator(false);
          showTrackStatus('Live tracking is off');
        }
      });

      updateInterval = window.setInterval(formatUpdatedAgo, 5000);
      trackingTimeout = window.setTimeout(function () {
        try {
          stopWatching();
          liveActive = false;
          latestUpdateAt = null;
          showLiveIndicator(false);
          showTrackStatus('Live tracking is off');
          formatUpdatedAgo();
          updateTrackPosition(null);
        } catch (e) {
          showTrackStatus('Live tracking is off');
        }
      }, TRACKING_LIMIT_MS);
      return true;
    } catch (e) {
      showLiveIndicator(false);
      showTrackStatus('Live tracking is off');
      return false;
    }
  }

  window.Live = {
    init: init,
    publish: publish,
    stop: stop,
    watchSession: watchSession,
    openFromUrl: openFromUrl,
    stopWatching: stopWatching
  };
})();
