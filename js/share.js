/*
 * BeSafe - share.js
 * Timed live-location sharing, with local session recovery.
 */
(function () {
  'use strict';

  var LOCAL_KEY = 'sr_share';
  var PUBLISH_INTERVAL_MS = 10000;
  var ALLOWED_MINUTES = [15, 60, 120];
  var watchId = null;
  var timerId = null;
  var lastPublishedAt = 0;
  var activeSession = null;
  var pendingPublish = Promise.resolve();
  var initialized = false;

  function readSession() {
    try {
      var raw = window.localStorage.getItem(LOCAL_KEY);
      if (!raw) return null;
      var session = JSON.parse(raw);
      if (!session || typeof session.sessionId !== 'string' ||
          typeof session.endsAt !== 'number' || typeof session.active !== 'boolean') return null;
      return session;
    } catch (e) {
      throw new Error('The saved location share could not be read.');
    }
  }

  function saveSession(session) {
    try {
      window.localStorage.setItem(LOCAL_KEY, JSON.stringify(session));
      activeSession = session;
      return true;
    } catch (e) {
      throw new Error('The location share could not be saved on this device.');
    }
  }

  function makeLink(session) {
    try {
      return window.location.origin + window.location.pathname +
        '?track=' + encodeURIComponent(session.sessionId);
    } catch (e) {
      throw new Error('The live tracking link could not be created.');
    }
  }

  function showStatus(message, session) {
    try {
      var status = document.getElementById('share-status');
      var link = document.getElementById('share-link');
      if (session) {
        var url = makeLink(session);
        if (link) {
          link.href = url;
          link.textContent = url;
          link.hidden = false;
        }
        if (status) {
          status.textContent = (message || 'Location sharing is on.') +
            ' Live tracking link: ' + url;
        }
      } else {
        if (link) {
          link.removeAttribute('href');
          link.textContent = '';
          link.hidden = true;
        }
        if (status) status.textContent = message || 'Location sharing is off.';
      }
    } catch (e) {
      throw new Error('The sharing status could not be displayed.');
    }
  }

  function updateButtons() {
    try {
      var startButton = document.getElementById('btn-share-start');
      var stopButton = document.getElementById('btn-share-stop');
      var session = activeSession || readSession();
      var sharing = Boolean(session && session.active && session.endsAt > Date.now());
      if (startButton) startButton.disabled = sharing;
      if (stopButton) stopButton.disabled = !sharing;
    } catch (e) {
      throw new Error('The sharing controls could not be updated.');
    }
  }

  function publishPosition(session, position, force) {
    try {
      if (!position || typeof position.lat !== 'number' || typeof position.lng !== 'number') {
        return Promise.resolve(false);
      }
      var now = Date.now();
      if (!force && now - lastPublishedAt < PUBLISH_INTERVAL_MS) return Promise.resolve(false);
      lastPublishedAt = now;
      pendingPublish = pendingPublish.catch(function () {
        return false;
      }).then(function () {
        if (!window.Live || typeof window.Live.publish !== 'function') {
          throw new Error('Firebase live tracking did not load.');
        }
        return window.Live.publish(session.sessionId, position.lat, position.lng);
      });
      return pendingPublish.catch(function (error) {
        var text = error && error.message ? error.message : 'Live location could not be updated.';
        showStatus(text, session);
        return false;
      });
    } catch (e) {
      var message = e.message || 'Live location could not be updated.';
      showStatus(message, session);
      return Promise.resolve(false);
    }
  }

  function onPosition(position) {
    try {
      var session = activeSession || readSession();
      if (!session || !session.active || session.endsAt <= Date.now()) return;
      publishPosition(session, position, false);
    } catch (e) {
      showStatus(e.message || 'The live location update could not be processed.', activeSession);
    }
  }

  function onPositionError(error) {
    try {
      var session = activeSession || readSession();
      var message = error && error.message
        ? error.message
        : 'Location tracking could not continue.';
      showStatus(message, session);
    } catch (e) {
      showStatus('Location tracking could not continue.', null);
    }
  }

  function clearTracking() {
    try {
      if (timerId) window.clearInterval(timerId);
      timerId = null;
      if (watchId !== null && watchId !== undefined && window.BeSafe &&
          window.BeSafe.loc && typeof window.BeSafe.loc.clearWatch === 'function') {
        window.BeSafe.loc.clearWatch(watchId);
      }
      watchId = null;
    } catch (e) {
      timerId = null;
      watchId = null;
      throw new Error('Location tracking could not be stopped.');
    }
  }

  async function getStartPosition(providedPosition, skipLocationLookup) {
    try {
      if (providedPosition && typeof providedPosition.lat === 'number' &&
          typeof providedPosition.lng === 'number') return providedPosition;
      if (skipLocationLookup) return null;
      return await window.BeSafe.loc.getCurrent(15000);
    } catch (e) {
      throw new Error(e.message || 'Your location could not be found.');
    }
  }

  function makeSession(minutes) {
    try {
      var now = Date.now();
      var cryptoApi = window.crypto;
      if (!cryptoApi || typeof cryptoApi.getRandomValues !== 'function') {
        throw new Error('Secure live-location links are not available in this browser.');
      }
      var random = new Uint8Array(16);
      cryptoApi.getRandomValues(random);
      var sessionId = Array.prototype.map.call(random, function (byte) {
        return byte.toString(16).padStart(2, '0');
      }).join('');
      return {
        active: true,
        startedAt: now,
        endsAt: now + minutes * 60000,
        sessionId: sessionId
      };
    } catch (e) {
      throw new Error('A live tracking session could not be created.');
    }
  }

  function watchSession(session) {
    try {
      clearTracking();
      var loc = window.BeSafe.loc;
      watchId = loc.watch(onPosition, onPositionError);
      lastPublishedAt = 0;
      timerId = window.setInterval(checkExpiry, 1000);
      activeSession = session;
    } catch (e) {
      throw new Error(e.message || 'Live location sharing could not start.');
    }
  }

  function checkExpiry() {
    try {
      var session = activeSession || readSession();
      if (!session || !session.active) {
        clearTracking();
        updateButtons();
        return;
      }
      if (session.endsAt <= Date.now()) {
        stop('ended').catch(function () {
          showStatus('Location sharing time ended, but the live session could not be closed.', session);
        });
      }
    } catch (e) {
      showStatus(e.message || 'The share timer could not be checked.', activeSession);
    }
  }

  async function start(minutes, position, skipLocationLookup, deferInitialPublish) {
    try {
      var duration = Number(minutes);
      if (ALLOWED_MINUTES.indexOf(duration) === -1) {
        throw new Error('Choose a sharing duration of 15, 60, or 120 minutes.');
      }
      var existing = readSession();
      if (existing && existing.active && existing.endsAt > Date.now()) {
        activeSession = existing;
        showStatus('Location sharing is already on.', existing);
        updateButtons();
        return Object.assign({}, existing, { link: makeLink(existing) });
      }

      showStatus('Starting live location sharing.', null);
      var currentPosition = await getStartPosition(position, skipLocationLookup);
      var session = makeSession(duration);
      saveSession(session);
      watchSession(session);
      showStatus('Sharing is on until ' + new Date(session.endsAt).toLocaleTimeString() + '.', session);
      if (currentPosition) {
        var firstPublish = publishPosition(session, currentPosition, true);
        if (!deferInitialPublish) await firstPublish;
      }
      updateButtons();
      return Object.assign({}, session, {
        link: makeLink(session),
        position: currentPosition
      });
    } catch (e) {
      var message = e.message || 'Location sharing could not start.';
      showStatus(message, activeSession && activeSession.active ? activeSession : null);
      updateButtons();
      throw new Error(message);
    }
  }

  async function stop(reason) {
    try {
      var session = activeSession || readSession();
      clearTracking();
      if (session) {
        session.active = false;
        session.stoppedAt = Date.now();
        saveSession(session);
        if (window.Live && typeof window.Live.stop === 'function') {
          try {
            await window.Live.stop(session.sessionId);
          } catch (e) {
            showStatus(e.message || 'Live location could not be stopped in Firebase.', session);
            updateButtons();
            return false;
          }
        }
      }
      activeSession = session;
      showStatus(reason === 'ended' ? 'Location sharing time ended.' : 'Location sharing is off.', null);
      updateButtons();
      return true;
    } catch (e) {
      showStatus(e.message || 'Location sharing could not be stopped.', activeSession);
      throw new Error(e.message || 'Location sharing could not be stopped.');
    }
  }

  async function resume() {
    try {
      var session = readSession();
      if (!session || !session.active) {
        activeSession = session;
        updateButtons();
        showStatus('Location sharing is off.', null);
        return false;
      }
      if (session.endsAt <= Date.now()) {
        activeSession = session;
        await stop('ended');
        return false;
      }
      activeSession = session;
      watchSession(session);
      showStatus('Location sharing resumed.', session);
      var lastPosition = window.BeSafe.loc.getLast();
      if (lastPosition) await publishPosition(session, lastPosition, true);
      updateButtons();
      return true;
    } catch (e) {
      showStatus(e.message || 'Saved location sharing could not resume.', activeSession);
      return false;
    }
  }

  function selectedDuration() {
    try {
      var select = document.getElementById('select-duration');
      return select ? Number(select.value) : 60;
    } catch (e) {
      throw new Error('The sharing duration could not be read.');
    }
  }

  function init() {
    if (initialized) return;
    initialized = true;
    try {
      var startButton = document.getElementById('btn-share-start');
      var stopButton = document.getElementById('btn-share-stop');
      if (startButton) {
        startButton.addEventListener('click', function () {
          start(selectedDuration()).catch(function (error) {
            showStatus(error.message || 'Location sharing could not start.', null);
          });
        });
      }
      if (stopButton) {
        stopButton.addEventListener('click', function () {
          stop('manual').catch(function () {});
        });
      }
      resume();
    } catch (e) {
      showStatus(e.message || 'Location-sharing controls could not start.', null);
    }
  }

  window.Share = {
    init: init,
    start: start,
    stop: stop,
    isActive: function () {
      try {
        var session = activeSession || readSession();
        return Boolean(session && session.active && session.endsAt > Date.now());
      } catch (e) {
        return false;
      }
    },
    getSession: function () {
      try {
        return activeSession || readSession();
      } catch (e) {
        return null;
      }
    },
    getLink: function () {
      try {
        var session = activeSession || readSession();
        return session ? makeLink(session) : '';
      } catch (e) {
        return '';
      }
    }
  };
  window.BeSafe = window.BeSafe || {};
  window.BeSafe.share = window.Share;
})();
