/*
 * BeSafe - share.js
 * Timed location sharing with email updates and a live tracking link.
 */
(function () {
  'use strict';

  var BeSafe = (window.BeSafe = window.BeSafe || {});
  var KEY = 'sr_share';
  var LABELS = { 15: '15 minutes', 60: '1 hour', 120: '2 hours' };
  var PUBLISH_INTERVAL_MS = 10000;
  var timerId = null;
  var watchId = null;
  var lastPos = null;
  var lastPublishedAt = 0;
  var sending = false;
  var liveWarning = '';
  var pendingPublish = Promise.resolve();

  function getSession() {
    try {
      var session = BeSafe.storage.get(KEY, null);
      return session && typeof session.startedAt === 'number' &&
        typeof session.endsAt === 'number' && typeof session.sessionId === 'string'
        ? session
        : null;
    } catch (e) {
      throw new Error('The saved location share could not be read.');
    }
  }

  function isActive() {
    try {
      var session = getSession();
      return Boolean(session && session.endsAt > Date.now());
    } catch (e) {
      throw new Error('The location share status could not be checked.');
    }
  }

  function selectedMinutes() {
    try {
      var select = document.getElementById('select-duration');
      var value = select ? Number(select.value) : 0;
      return LABELS[value] ? value : 0;
    } catch (e) {
      throw new Error('The sharing duration could not be read.');
    }
  }

  function trackingLink(session) {
    try {
      return window.location.origin + window.location.pathname +
        '?track=' + encodeURIComponent(session.sessionId);
    } catch (e) {
      throw new Error('The live tracking link could not be created.');
    }
  }

  function showShareStatus(session, message) {
    try {
      var status = document.getElementById('share-status');
      if (!status) return;
      if (!session) {
        status.textContent = message || 'Location sharing is off.';
        return;
      }
      var text = message ? message + ' ' : '';
      status.textContent = text + 'Live tracking link: ' + trackingLink(session);
    } catch (e) {
      throw new Error('The sharing status could not be shown.');
    }
  }

  function buildMessage(kind, session, position) {
    try {
      var name = BeSafe.contacts.displayName();
      var mapLink = BeSafe.loc.mapsLink(position);
      var until = BeSafe.util.formatTime(session.endsAt);
      var where = mapLink ? 'Current location: ' + mapLink : 'Current location is not available.';
      var liveLink = 'Live tracking link: ' + trackingLink(session);
      if (position && position.stale) where += ' (last known position)';
      if (kind === 'start') {
        return name + ' started sharing their location until ' + until + '. ' +
          where + ' ' + liveLink;
      }
      if (kind === 'update') {
        return 'Location update from ' + name + '. Sharing ends at ' + until + '. ' +
          where + ' ' + liveLink;
      }
      if (kind === 'ended') {
        return name + '\'s location share has ended as planned. ' + where + ' ' + liveLink;
      }
      return name + ' stopped sharing their location. ' + where + ' ' + liveLink;
    } catch (e) {
      throw new Error('The location-sharing email could not be prepared.');
    }
  }

  function subjectFor(kind) {
    try {
      var name = BeSafe.contacts.displayName();
      if (kind === 'start') return name + ' is sharing their location';
      if (kind === 'update') return 'Location update from ' + name;
      return name + ' stopped sharing location';
    } catch (e) {
      throw new Error('The location-sharing email subject could not be prepared.');
    }
  }

  async function currentPosition() {
    try {
      if (lastPos && Date.now() - lastPos.time < 120000) return lastPos;
      return await BeSafe.loc.getBest(10000);
    } catch (e) {
      return lastPos;
    }
  }

  function publishPosition(sessionId, position) {
    try {
      if (!position || typeof position.lat !== 'number' || typeof position.lng !== 'number') return;
      if (!window.Live || typeof window.Live.publish !== 'function') {
        BeSafe.util.notify('Live tracking is unavailable because Firebase did not load.', 'error');
        return;
      }
      pendingPublish = pendingPublish.catch(function () {
        return false;
      }).then(function () {
        return window.Live.publish(sessionId, position.lat, position.lng);
      });
      pendingPublish.catch(function () {
        BeSafe.util.notify('Live location could not be updated. Check the Firebase configuration.', 'error');
      });
      return pendingPublish;
    } catch (e) {
      BeSafe.util.notify('Live location could not be updated.', 'error');
    }
  }

  function onPosition(position) {
    try {
      lastPos = position;
      var session = getSession();
      if (!session || session.endsAt <= Date.now()) return;
      var now = Date.now();
      if (now - lastPublishedAt < PUBLISH_INTERVAL_MS) return;
      lastPublishedAt = now;
      publishPosition(session.sessionId, position);
    } catch (e) {
      BeSafe.util.notify('The live location update could not be processed.', 'error');
    }
  }

  function onWatchError(error) {
    try {
      var status = document.getElementById('share-status');
      var session = getSession();
      var message = error && error.message ? error.message : 'Location tracking could not continue.';
      if (status) status.textContent = session
        ? message + ' Live tracking link: ' + trackingLink(session)
        : message;
    } catch (e) {
      BeSafe.util.notify('Location tracking could not continue.', 'error');
    }
  }

  function checkLiveSetup() {
    try {
      if (!window.Live || !window.Live.init()) {
        liveWarning = ' Live tracking is unavailable until Firebase is configured.';
        return;
      }
      liveWarning = '';
    } catch (e) {
      liveWarning = ' Live tracking could not connect to Firebase.';
    }
  }

  function stopTracking() {
    try {
      if (timerId) window.clearInterval(timerId);
      timerId = null;
      BeSafe.loc.clearWatch(watchId);
      watchId = null;
    } catch (e) {
      throw new Error('Location tracking could not be stopped.');
    }
  }

  async function sendUpdate(kind, sessionOverride) {
    try {
      var session = sessionOverride || getSession();
      if (!session || (sending && kind === 'update')) return;
      sending = true;
      var position = await currentPosition();
      var result = await BeSafe.mail.sendToContacts(BeSafe.contacts.list(), {
        fromName: BeSafe.contacts.displayName(),
        subject: subjectFor(kind),
        message: buildMessage(kind, session, position),
        mapLink: BeSafe.loc.mapsLink(position)
      });
      if (kind === 'start' || kind === 'update') {
        var latest = getSession();
        if (latest) {
          latest.lastSentAt = Date.now();
          latest.lastResult = BeSafe.mail.describeResult(result);
          BeSafe.storage.set(KEY, latest);
        }
      }
      if (kind !== 'update' && result.disabled) {
        BeSafe.util.notify(result.reason + ' The live tracking link is included in the message.', 'error');
      }
      render();
    } catch (e) {
      BeSafe.util.notify('The location update email could not be sent.', 'error');
    } finally {
      sending = false;
    }
  }

  function startTracking(session, position) {
    try {
      stopTracking();
      watchId = BeSafe.loc.watch(onPosition, onWatchError);
      lastPublishedAt = Date.now();
      publishPosition(session.sessionId, position);
      timerId = window.setInterval(tick, 1000);
    } catch (e) {
      throw new Error('Live location sharing could not start.');
    }
  }

  function validateStart() {
    try {
      var minutes = selectedMinutes();
      if (!minutes) {
        BeSafe.util.notify('Choose a sharing duration of 15, 60, or 120 minutes.', 'error');
        return 0;
      }
      if (BeSafe.contacts.list().length === 0) {
        BeSafe.util.notify('Add at least one trusted contact before sharing.', 'error');
        return 0;
      }
      return minutes;
    } catch (e) {
      BeSafe.util.notify('The sharing settings could not be checked.', 'error');
      return 0;
    }
  }

  async function start() {
    var button = document.getElementById('btn-share-start');
    try {
      if (isActive()) return;
      var minutes = validateStart();
      if (!minutes) return;
      if (button) {
        button.disabled = true;
        button.textContent = 'Starting';
      }

      var position;
      try {
        position = await BeSafe.loc.getBest(10000);
      } catch (locationError) {
        BeSafe.util.notify(locationError.message + ' Sharing did not start.', 'error');
        return;
      }

      lastPos = position;
      var now = Date.now();
      var session = {
        sessionId: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
        startedAt: now,
        endsAt: now + minutes * 60000,
        minutes: minutes,
        lastSentAt: now,
        lastResult: 'Sending first update'
      };
      if (!BeSafe.storage.set(KEY, session)) {
        BeSafe.util.notify('The location share could not be saved.', 'error');
        return;
      }

      checkLiveSetup();
      startTracking(session, position);
      showShareStatus(session, 'Sharing for ' + LABELS[minutes] + '.' + liveWarning);
      BeSafe.util.notify('Sharing started for ' + LABELS[minutes] + '.', 'success');
      await sendUpdate('start', session);
    } catch (e) {
      BeSafe.util.notify('Location sharing could not start. Try again.', 'error');
    } finally {
      if (button) {
        button.disabled = false;
        button.textContent = 'Start sharing';
      }
      render();
    }
  }

  async function stop(reason) {
    try {
      var session = getSession();
      stopTracking();
      BeSafe.storage.remove(KEY);
      showShareStatus(null, 'Location sharing is off.');
      render();
      if (!session) return;

      try {
        if (window.Live && typeof window.Live.stop === 'function') {
          await pendingPublish.catch(function () { return false; });
          await window.Live.stop(session.sessionId);
        }
      } catch (e) {
        BeSafe.util.notify('The live tracking session could not be stopped in Firebase.', 'error');
      }

      var kind = reason === 'ended' ? 'ended' : 'stopped';
      BeSafe.util.notify(kind === 'ended' ? 'Location sharing ended.' : 'Location sharing stopped.', 'success');
      await sendUpdate(kind, session);
    } catch (e) {
      BeSafe.util.notify('Location sharing could not be stopped cleanly. Reload the app to check.', 'error');
    }
  }

  function tick() {
    try {
      var session = getSession();
      if (!session) {
        stopTracking();
        render();
        return;
      }
      if (Date.now() >= session.endsAt) {
        stop('ended');
        return;
      }
      var lastSentAt = session.lastSentAt || session.startedAt;
      var updateMinutes = Number(BeSafe.util.config().SHARE_UPDATE_MINUTES);
      var emailInterval = (updateMinutes >= 1 ? updateMinutes : 10) * 60000;
      if (!sending && Date.now() - lastSentAt >= emailInterval) sendUpdate('update');
      render();
    } catch (e) {
      BeSafe.util.notify('The share timer had a problem. Stop and start sharing again.', 'error');
    }
  }

  function render() {
    try {
      var session = getSession();
      var active = Boolean(session && session.endsAt > Date.now());
      var startButton = document.getElementById('btn-share-start');
      var stopButton = document.getElementById('btn-share-stop');
      if (startButton) startButton.disabled = active;
      if (stopButton) stopButton.disabled = !active;
      if (!active) {
        showShareStatus(null, 'Location sharing is off.');
        return;
      }
      showShareStatus(session, 'Sharing is on until ' + BeSafe.util.formatTime(session.endsAt) + '.' + liveWarning);
    } catch (e) {
      BeSafe.util.notify('The location-sharing status could not be shown.', 'error');
    }
  }

  function init() {
    try {
      var startButton = document.getElementById('btn-share-start');
      var stopButton = document.getElementById('btn-share-stop');
      if (startButton) startButton.addEventListener('click', start);
      if (stopButton) stopButton.addEventListener('click', function () { stop('manual'); });

      var session = getSession();
      if (session && session.endsAt > Date.now()) {
        checkLiveSetup();
        lastPos = BeSafe.loc.getLast();
        startTracking(session, lastPos);
        showShareStatus(session, 'Sharing is on until ' + BeSafe.util.formatTime(session.endsAt) + '.' + liveWarning);
        tick();
      } else if (session) {
        stop('ended');
      }
      render();
    } catch (e) {
      BeSafe.util.notify('The location-sharing controls could not start.', 'error');
    }
  }

  var api = {
    init: init,
    start: start,
    stop: stop,
    isActive: isActive
  };
  window.Share = api;
  BeSafe.share = api;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
