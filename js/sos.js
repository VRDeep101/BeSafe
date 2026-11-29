/*
 * BeSafe - sos.js
 * 3-second hold SOS trigger that emails saved contacts and opens an SMS draft.
 */
(function () {
  'use strict';

  var BeSafe = (window.BeSafe = window.BeSafe || {});
  var HOLD_MS = 3000;
  var RADIUS = 74;
  var CIRCUMFERENCE = 2 * Math.PI * RADIUS;
  var holding = false;
  var sending = false;
  var holdStart = 0;
  var frame = 0;
  var btn = null;
  var ring = null;
  var sub = null;

  function setProgress(fraction) {
    BeSafe.util.safe(function () {
      var f = Math.min(1, Math.max(0, fraction));
      ring.style.strokeDashoffset = String(CIRCUMFERENCE * (1 - f));
    });
  }

  function setLabel(text) {
    BeSafe.util.safe(function () {
      sub.textContent = text;
    });
  }

  function beginHold(event) {
    BeSafe.util.safe(function () {
      if (sending || holding) return;
      if (event && event.type === 'pointerdown') {
        if (event.button !== undefined && event.button !== 0) return;
        event.preventDefault();
        if (btn.setPointerCapture && event.pointerId !== undefined) btn.setPointerCapture(event.pointerId);
      }
      holding = true;
      holdStart = performance.now();
      btn.classList.add('is-holding');
      setLabel('Keep holding');
      frame = window.requestAnimationFrame(step);
    }, undefined, 'SOS hold could not start. Call 112 if you need help now.');
  }

  function step(now) {
    BeSafe.util.safe(function () {
      if (!holding) return;
      var fraction = (now - holdStart) / HOLD_MS;
      setProgress(fraction);
      if (fraction >= 1) {
        holding = false;
        btn.classList.remove('is-holding');
        trigger();
        return;
      }
      frame = window.requestAnimationFrame(step);
    }, undefined, function () {
      holding = false;
      BeSafe.util.notify('SOS hold failed. Call 112 if you need help now.', 'error');
    });
  }

  function cancelHold() {
    BeSafe.util.safe(function () {
      if (!holding) return;
      holding = false;
      window.cancelAnimationFrame(frame);
      btn.classList.remove('is-holding');
      setProgress(0);
      setLabel('Hold 3 sec');
    });
  }

  function onKeyDown(event) {
    BeSafe.util.safe(function () {
      if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
        event.preventDefault();
        beginHold(event);
      }
    }, undefined, 'SOS keyboard hold could not start.');
  }

  function onKeyUp(event) {
    BeSafe.util.safe(function () {
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        cancelHold();
      }
    });
  }

  function buildMessage(pos) {
    return BeSafe.util.safe(function () {
      var name = BeSafe.contacts.displayName();
      if (!pos) {
        return 'SOS from ' + name + '. I need help. My location could not be found. Please call me now.';
      }
      var link = BeSafe.loc.mapsLink(pos);
      var detail = ' (' + (pos.stale ? 'last known position, ' : '') +
        (pos.accuracy ? 'within ' + pos.accuracy + ' m, ' : '') +
        BeSafe.util.formatTime(pos.time) + ')';
      return 'SOS from ' + name + '. I need help. My location: ' + link + detail + '. Please call me now.';
    }, 'SOS. I need help. Please call me now.');
  }

  function addResultLine(text) {
    return BeSafe.util.safe(function () {
      var li = document.createElement('li');
      li.textContent = text;
      BeSafe.util.byId('sos-result-list').appendChild(li);
      return li;
    }, null);
  }

  function showResultPanel() {
    return BeSafe.util.safe(function () {
      var panel = BeSafe.util.byId('sos-result');
      BeSafe.util.byId('sos-result-list').textContent = '';
      panel.hidden = false;
      return panel;
    }, null);
  }

  function closeResult() {
    BeSafe.util.safe(function () {
      BeSafe.util.byId('sos-result').hidden = true;
      btn.focus();
    });
  }

  function vibrate(pattern) {
    BeSafe.util.safe(function () {
      if (navigator.vibrate) navigator.vibrate(pattern);
    });
  }

  function openSms(href) {
    BeSafe.util.safe(function () {
      window.location.href = href;
    }, undefined, 'SMS app could not open. Use the "Open SMS" button.');
  }

  function resetButton() {
    sending = false;
    BeSafe.util.safe(function () {
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
      setProgress(0);
      setLabel('Hold 3 sec');
    });
  }

  async function fetchSosLocation() {
    var locLine = addResultLine('Finding your location');
    try {
      var pos = await BeSafe.loc.getBest(8000);
      locLine.textContent = pos.stale
        ? 'Using your last known location from ' + BeSafe.util.formatTime(pos.time) + '.'
        : 'Location found' + (pos.accuracy ? ', within ' + pos.accuracy + ' m.' : '.');
      return pos;
    } catch (locErr) {
      locLine.textContent = locErr.message + ' The alert is sent without a location.';
      return null;
    }
  }

  async function dispatchSosAlerts(contacts, pos) {
    var smsLink = BeSafe.util.byId('sos-sms-link');
    var message = buildMessage(pos);
    var href = BeSafe.contacts.smsLink(message);
    smsLink.setAttribute('href', href);
    smsLink.hidden = false;

    var mailLine = addResultLine('Sending email alerts');
    var mailPromise = BeSafe.mail.sendToContacts(contacts, {
      fromName: BeSafe.contacts.displayName(),
      subject: 'SOS from ' + BeSafe.contacts.displayName(),
      message: message,
      mapLink: BeSafe.loc.mapsLink(pos)
    });

    addResultLine('Opening SMS to ' + contacts.length + (contacts.length === 1 ? ' contact.' : ' contacts.') + ' Press send in your SMS app.');
    window.setTimeout(function () { openSms(href); }, 400);

    var result = await mailPromise;
    mailLine.textContent = BeSafe.mail.describeResult(result);
  }

  async function trigger() {
    try {
      sending = true;
      btn.disabled = true;
      btn.setAttribute('aria-busy', 'true');
      setLabel('Sending');
      vibrate([200, 100, 200]);
      showResultPanel();

      var contacts = BeSafe.contacts.list();
      if (contacts.length === 0) {
        addResultLine('No emergency contacts saved. Call 112 now, or add contacts in the Contacts tab.');
        BeSafe.util.byId('sos-sms-link').hidden = true;
        BeSafe.util.notify('No emergency contacts saved. Call 112.', 'error');
        resetButton();
        return;
      }

      var pos = await fetchSosLocation();
      await dispatchSosAlerts(contacts, pos);
      BeSafe.util.notify('SOS alert triggered. Check the status below.', 'info');
      resetButton();
    } catch (e) {
      BeSafe.util.notify('SOS could not finish. Call 112 now.', 'error');
      resetButton();
    }
  }

  function init() {
    BeSafe.util.safe(function () {
      btn = BeSafe.util.byId('sos-btn');
      ring = BeSafe.util.byId('sos-ring-progress');
      sub = BeSafe.util.byId('sos-sub');
      ring.style.strokeDasharray = String(CIRCUMFERENCE);
      setProgress(0);

      btn.addEventListener('pointerdown', beginHold);
      btn.addEventListener('pointerup', cancelHold);
      btn.addEventListener('pointercancel', cancelHold);
      btn.addEventListener('lostpointercapture', cancelHold);
      btn.addEventListener('keydown', onKeyDown);
      btn.addEventListener('keyup', onKeyUp);
      btn.addEventListener('blur', cancelHold);
      btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      BeSafe.util.byId('sos-result-close').addEventListener('click', closeResult);
    }, undefined, 'The SOS button could not start. Call 112 if you need help.');
  }

  BeSafe.sos = {
    init: init,
    trigger: trigger
  };
  window.SOS = BeSafe.sos;
})();
