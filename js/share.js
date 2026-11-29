/*
 * BeSafe - share.js
 * Timed location sharing with trusted contacts (15 min, 1 hour, 2 hours).
 * The session is saved in localStorage, resumes after a reload and stops
 * automatically when the time ends. Email updates are sent at a fixed
 * interval while the app is open.
 */
(function () {
  'use strict';

  var BeSafe = (window.BeSafe = window.BeSafe || {});
  var KEY = 'share_session';
  var LABELS = { 15: '15 minutes', 60: '1 hour', 120: '2 hours' };
  var tickTimer = null;
  var watchId = null;
  var lastPos = null;
  var sending = false;

  function intervalMs() {
    try {
      var min = Number(BeSafe.util.config().SHARE_UPDATE_MINUTES);
      return (min >= 1 ? min : 10) * 60000;
    } catch (e) {
      return 600000;
    }
  }

  function getSession() {
    try {
      var s = BeSafe.storage.get(KEY, null);
      if (s && typeof s.endsAt === 'number' && typeof s.startedAt === 'number') return s;
      return null;
    } catch (e) {
      return null;
    }
  }

  function isActive() {
    try {
      var s = getSession();
      return Boolean(s && s.endsAt > Date.now());
    } catch (e) {
      return false;
    }
  }

  function selectedMinutes() {
    try {
      var checked = document.querySelector('input[name="share-duration"]:checked');
      var value = checked ? Number(checked.value) : 0;
      return LABELS[value] ? value : 0;
    } catch (e) {
      return 0;
    }
  }

  function buildMessage(kind, session, pos) {
    try {
      var name = BeSafe.contacts.displayName();
      var link = BeSafe.loc.mapsLink(pos);
      var until = BeSafe.util.formatTime(session.endsAt);
      var where = link ? 'Current location: ' + link : 'Current location is not available.';
      if (pos && pos.stale) where += ' (last known position)';
      if (kind === 'start') {
        return name + ' started sharing their location with you until ' + until + '. ' + where;
      }
      if (kind === 'update') {
        return 'Location update from ' + name + '. Sharing ends at ' + until + '. ' + where;
      }
      if (kind === 'ended') {
        return name + '\'s location share has ended as planned. ' + where;
      }
      return name + ' stopped sharing their location. ' + where;
    } catch (e) {
      return 'Location share update from BeSafe.';
    }
  }

  function subjectFor(kind) {
    try {
      var name = BeSafe.contacts.displayName();
      if (kind === 'start') return name + ' is sharing their location';
      if (kind === 'update') return 'Location update from ' + name;
      return name + ' stopped sharing location';
    } catch (e) {
      return 'BeSafe location share';
    }
  }

  async function currentPos() {
    try {
      if (lastPos && Date.now() - lastPos.time < 120000) return lastPos;
      return await BeSafe.loc.getBest(10000);
    } catch (e) {
      return lastPos;
    }
  }

  async function sendUpdate(kind, sessionOverride) {
    try {
      var session = sessionOverride || getSession();
      if (!session) return;
      if (sending && kind === 'update') return;
      sending = true;
      var pos = await currentPos();
      var result = await BeSafe.mail.sendToContacts(BeSafe.contacts.list(), {
        fromName: BeSafe.contacts.displayName(),
        subject: subjectFor(kind),
        message: buildMessage(kind, session, pos),
        mapLink: BeSafe.loc.mapsLink(pos)
      });
      if (kind === 'start' || kind === 'update') {
        var latest = getSession();
        if (latest) {
          latest.lastSentAt = Date.now();
          latest.lastResult = BeSafe.mail.describeResult(result);
          BeSafe.storage.set(KEY, latest);
        }
      }
      updateSmsLink(pos);
      render();
      if (kind !== 'update' && result.disabled) {
        BeSafe.util.notify(result.reason + ' Use "Send SMS" to share by text.', 'error');
      }
    } catch (e) {
      BeSafe.util.notify('The location update could not be sent.', 'error');
    } finally {
      sending = false;
    }
  }

  function updateSmsLink(pos) {
    try {
      var link = BeSafe.util.byId('share-sms-link');
      var session = getSession();
      if (!link || !session) return;
      var body = buildMessage('update', session, pos || lastPos || BeSafe.loc.getLast());
      link.setAttribute('href', BeSafe.contacts.smsLink(body));
    } catch (e) {
      /* The SMS link keeps its previous value. */
    }
  }

  function onPosition(pos) {
    try {
      lastPos = pos;
    } catch (e) {
      /* Position update skipped. */
    }
  }

  function onWatchError(err) {
    try {
      var el = BeSafe.util.byId('share-gps');
      if (el) el.textContent = err.message;
    } catch (e) {
      /* GPS status is a hint only. */
    }
  }

  function begin() {
    try {
      stopTimers();
      watchId = BeSafe.loc.watch(onPosition, onWatchError);
      tickTimer = window.setInterval(tick, 1000);
      tick();
    } catch (e) {
      BeSafe.util.notify('Location sharing could not resume.', 'error');
    }
  }

  function stopTimers() {
    try {
      if (tickTimer) window.clearInterval(tickTimer);
      tickTimer = null;
      BeSafe.loc.clearWatch(watchId);
      watchId = null;
    } catch (e) {
      /* Timers cleared as far as possible. */
    }
  }

  function tick() {
    try {
      var s = getSession();
      if (!s) {
        stopTimers();
        render();
        return;
      }
      if (Date.now() >= s.endsAt) {
        stop('ended');
        return;
      }
      var last = s.lastSentAt || s.startedAt;
      if (!sending && Date.now() - last >= intervalMs()) {
        sendUpdate('update');
      }
      render();
    } catch (e) {
      BeSafe.util.notify('The share timer had a problem. Stop and start sharing again.', 'error');
    }
  }

  async function start() {
    var btn = BeSafe.util.byId('share-start');
    try {
      if (isActive()) return;
      var minutes = selectedMinutes();
      var err = BeSafe.util.byId('err-share-duration');
      if (!minutes) {
        err.textContent = 'Choose how long to share.';
        err.hidden = false;
        return;
      }
      err.hidden = true;
      if (BeSafe.contacts.list().length === 0) {
        BeSafe.util.notify('Add at least one emergency contact before sharing.', 'error');
        return;
      }
      btn.disabled = true;
      btn.textContent = 'Starting';
      var pos;
      try {
        pos = await BeSafe.loc.getBest(10000);
      } catch (locErr) {
        BeSafe.util.notify(locErr.message + ' Sharing did not start.', 'error');
        return;
      }
      lastPos = pos;
      var now = Date.now();
      var session = { startedAt: now, endsAt: now + minutes * 60000, minutes: minutes, lastSentAt: now, lastResult: 'Sending first update' };
      if (!BeSafe.storage.set(KEY, session)) return;
      begin();
      updateSmsLink(pos);
      BeSafe.util.notify('Sharing started for ' + LABELS[minutes] + '.', 'success');
      await sendUpdate('start', session);
    } catch (e) {
      BeSafe.util.notify('Location sharing could not start. Try again.', 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Start sharing';
      render();
    }
  }

  async function stop(reason) {
    try {
      var session = getSession();
      stopTimers();
      BeSafe.storage.remove(KEY);
      render();
      if (!session) return;
      var kind = reason === 'ended' ? 'ended' : 'stopped';
      BeSafe.util.notify(kind === 'ended' ? 'Location sharing ended.' : 'Location sharing stopped.', 'success');
      await sendUpdate(kind, session);
    } catch (e) {
      BeSafe.util.notify('Location sharing could not be stopped cleanly. Reload the app to check.', 'error');
    }
  }

  function onStopClick() {
    try {
      stop('manual');
    } catch (e) {
      BeSafe.util.notify('Location sharing could not be stopped.', 'error');
    }
  }

  function render() {
    try {
      var s = getSession();
      var active = Boolean(s && s.endsAt > Date.now());
      BeSafe.util.byId('share-setup').hidden = active;
      BeSafe.util.byId('share-active').hidden = !active;
      var nav = document.querySelector('[data-nav="share"]');
      if (nav) nav.classList.toggle('is-live', active);
      if (!active) return;
      BeSafe.util.byId('share-remaining').textContent = BeSafe.util.formatDuration(s.endsAt - Date.now());
      BeSafe.util.byId('share-ends').textContent = BeSafe.util.formatTime(s.endsAt);
      BeSafe.util.byId('share-last').textContent = s.lastSentAt
        ? BeSafe.util.formatTime(s.lastSentAt) + '. ' + (s.lastResult || '')
        : 'Not sent yet';
    } catch (e) {
      /* Status display failed; the share keeps running. */
    }
  }

  function onVisible() {
    try {
      if (document.visibilityState === 'visible' && getSession()) tick();
    } catch (e) {
      /* Next tick will catch up. */
    }
  }

  function init() {
    try {
      var note = BeSafe.util.byId('share-interval-note');
      note.textContent = 'Your contacts get an email when sharing starts, every ' +
        Math.round(intervalMs() / 60000) + ' minutes while this app is open, and when it stops.';
      BeSafe.util.byId('share-start').addEventListener('click', start);
      BeSafe.util.byId('share-stop').addEventListener('click', onStopClick);
      document.addEventListener('visibilitychange', onVisible);

      var s = getSession();
      if (s && s.endsAt > Date.now()) {
        begin();
        updateSmsLink(BeSafe.loc.getLast());
        BeSafe.util.notify('Location sharing resumed. Ends at ' + BeSafe.util.formatTime(s.endsAt) + '.', 'info');
      } else if (s) {
        BeSafe.storage.remove(KEY);
        BeSafe.util.notify('Your last location share ended at ' + BeSafe.util.formatTime(s.endsAt) + '.', 'info');
        sendUpdate('ended', s);
      }
      render();
    } catch (e) {
      BeSafe.util.notify('The share screen could not start.', 'error');
    }
  }

  BeSafe.share = {
    init: init,
    start: start,
    stop: stop,
    isActive: isActive
  };
})();
