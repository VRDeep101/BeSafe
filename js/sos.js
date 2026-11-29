/*
 * BeSafe - sos.js
 * Hold the SOS button for 3 seconds. Then it gets your location, emails
 * all contacts through EmailJS and opens an SMS with a Google Maps link.
 * Works with touch, mouse and keyboard (hold Space or Enter).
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
    try {
      var f = Math.min(1, Math.max(0, fraction));
      ring.style.strokeDashoffset = String(CIRCUMFERENCE * (1 - f));
    } catch (e) {
      /* Progress ring is visual only. */
    }
  }

  function setLabel(text) {
    try {
      sub.textContent = text;
    } catch (e) {
      /* Label is visual only; aria-label stays correct. */
    }
  }

  function beginHold(event) {
    try {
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
    } catch (e) {
      BeSafe.util.notify('SOS hold could not start. Call 112 if you need help now.', 'error');
    }
  }

  function step(now) {
    try {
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
    } catch (e) {
      holding = false;
      BeSafe.util.notify('SOS hold failed. Call 112 if you need help now.', 'error');
    }
  }

  function cancelHold() {
    try {
      if (!holding) return;
      holding = false;
      window.cancelAnimationFrame(frame);
      btn.classList.remove('is-holding');
      setProgress(0);
      setLabel('Hold 3 sec');
    } catch (e) {
      /* Reset failed; next hold resets again. */
    }
  }

  function onKeyDown(event) {
    try {
      if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
        event.preventDefault();
        beginHold(event);
      }
    } catch (e) {
      BeSafe.util.notify('SOS keyboard hold could not start.', 'error');
    }
  }

  function onKeyUp(event) {
    try {
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        cancelHold();
      }
    } catch (e) {
      /* Release handling failed; hold resets on blur. */
    }
  }

  function buildMessage(pos) {
    try {
      var name = BeSafe.contacts.displayName();
      if (!pos) {
        return 'SOS from ' + name + '. I need help. My location could not be found. Please call me now.';
      }
      var link = BeSafe.loc.mapsLink(pos);
      var detail = ' (' + (pos.stale ? 'last known position, ' : '') +
        (pos.accuracy ? 'within ' + pos.accuracy + ' m, ' : '') +
        BeSafe.util.formatTime(pos.time) + ')';
      return 'SOS from ' + name + '. I need help. My location: ' + link + detail + '. Please call me now.';
    } catch (e) {
      return 'SOS. I need help. Please call me now.';
    }
  }

  function addResultLine(text) {
    try {
      var li = document.createElement('li');
      li.textContent = text;
      BeSafe.util.byId('sos-result-list').appendChild(li);
      return li;
    } catch (e) {
      return null;
    }
  }

  function showResultPanel() {
    try {
      var panel = BeSafe.util.byId('sos-result');
      BeSafe.util.byId('sos-result-list').textContent = '';
      panel.hidden = false;
      return panel;
    } catch (e) {
      return null;
    }
  }

  function closeResult() {
    try {
      BeSafe.util.byId('sos-result').hidden = true;
      btn.focus();
    } catch (e) {
      /* Panel close is cosmetic. */
    }
  }

  function vibrate(pattern) {
    try {
      if (navigator.vibrate) navigator.vibrate(pattern);
    } catch (e) {
      /* Vibration is optional. */
    }
  }

  function openSms(href) {
    try {
      window.location.href = href;
    } catch (e) {
      BeSafe.util.notify('SMS app could not open. Use the "Open SMS" button.', 'error');
    }
  }

  function resetButton() {
    try {
      sending = false;
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
      setProgress(0);
      setLabel('Hold 3 sec');
    } catch (e) {
      sending = false;
    }
  }

  async function trigger() {
    try {
      sending = true;
      btn.disabled = true;
      btn.setAttribute('aria-busy', 'true');
      setLabel('Sending');
      vibrate([200, 100, 200]);
      showResultPanel();
      var smsLink = BeSafe.util.byId('sos-sms-link');

      var contacts = BeSafe.contacts.list();
      if (contacts.length === 0) {
        addResultLine('No emergency contacts saved. Call 112 now, or add contacts in the Contacts tab.');
        smsLink.hidden = true;
        BeSafe.util.notify('No emergency contacts saved. Call 112.', 'error');
        resetButton();
        return;
      }

      var locLine = addResultLine('Finding your location');
      var pos = null;
      try {
        pos = await BeSafe.loc.getBest(8000);
        locLine.textContent = pos.stale
          ? 'Using your last known location from ' + BeSafe.util.formatTime(pos.time) + '.'
          : 'Location found' + (pos.accuracy ? ', within ' + pos.accuracy + ' m.' : '.');
      } catch (locErr) {
        locLine.textContent = locErr.message + ' The alert is sent without a location.';
      }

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
      BeSafe.util.notify('SOS alert triggered. Check the status below.', 'info');
      resetButton();
    } catch (e) {
      BeSafe.util.notify('SOS could not finish. Call 112 now.', 'error');
      resetButton();
    }
  }

  function init() {
    try {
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
    } catch (e) {
      BeSafe.util.notify('The SOS button could not start. Call 112 if you need help.', 'error');
    }
  }

  BeSafe.sos = {
    init: init,
    trigger: trigger
  };
})();
