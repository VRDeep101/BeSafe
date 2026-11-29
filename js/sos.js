/*
 * BeSafe - sos.js
 * Three-second SOS hold with email and SMS alerts.
 */
(function () {
  'use strict';

  var BeSafe = (window.BeSafe = window.BeSafe || {});
  var HOLD_MS = 3000;
  var CIRCUMFERENCE = 2 * Math.PI * 74;
  var sending = false;
  var initialized = false;

  function setStatus(message) {
    try {
      var status = document.getElementById('sos-status');
      if (status) status.textContent = message || '';
    } catch (e) {
      throw new Error('The SOS status could not be displayed.');
    }
  }

  function setProgress(ring, fraction) {
    try {
      var value = Math.min(1, Math.max(0, fraction));
      ring.style.strokeDashoffset = String(CIRCUMFERENCE * (1 - value));
    } catch (e) {
      setStatus('SOS hold could not start. Call 112 if you need help now.');
    }
  }

  function setLabel(label, text) {
    try {
      label.textContent = text;
    } catch (e) {
      setStatus('SOS button status could not be updated.');
    }
  }

  function resetButton(button, ring, label) {
    try {
      sending = false;
      button.disabled = false;
      button.removeAttribute('aria-busy');
      button.classList.remove('is-holding');
      setProgress(ring, 0);
      setLabel(label, 'Hold 3 sec');
    } catch (e) {
      setStatus('SOS button could not be reset.');
    }
  }

  function buildMessage(position) {
    try {
      var name = BeSafe.contacts.displayName();
      if (!position) {
        return 'SOS from ' + name + '. I need help. My location could not be found. Please call me now.';
      }
      var link = BeSafe.loc.mapsLink(position);
      var detail = ' (' + (position.stale ? 'last known position, ' : '') +
        (position.accuracy ? 'within ' + position.accuracy + ' m, ' : '') +
        BeSafe.util.formatTime(position.time) + ')';
      return 'SOS from ' + name + '. I need help. My location: ' + link + detail + '. Please call me now.';
    } catch (e) {
      throw new Error('The SOS message could not be prepared.');
    }
  }

  async function fetchSosLocation() {
    try {
      return await BeSafe.loc.getBest(15000);
    } catch (e) {
      setStatus('Could not get your location. Alert sent without location.');
      return null;
    }
  }

  async function dispatchSosAlerts(contacts, position) {
    try {
      var smsLink = document.getElementById('sos-sms-link');
      var href = BeSafe.contacts.smsLink(buildMessage(position));
      var statusMessages = [];
      if (!position) {
        statusMessages.push('Could not get your location. Alert sent without location.');
      }
      statusMessages.push('Opening SMS to ' + contacts.length +
        (contacts.length === 1 ? ' contact. Press Send in your SMS app.' : ' contacts. Press Send in your SMS app.'));
      smsLink.href = href;
      smsLink.hidden = false;
      setStatus(statusMessages.join(' '));

      var result = await BeSafe.mail.sendToContacts(contacts, {
        fromName: BeSafe.contacts.displayName(),
        subject: 'SOS from ' + BeSafe.contacts.displayName(),
        message: buildMessage(position),
        mapLink: BeSafe.loc.mapsLink(position)
      });

      if (result.disabled && /email is not set up|emailjs keys/i.test(result.reason || '')) {
        statusMessages.push('Email is not set up yet. Add EmailJS keys in js/config.js.');
      } else if (result.disabled) {
        statusMessages.push(result.reason || 'Email alerts could not be sent.');
      }
      setStatus(statusMessages.join(' '));
      window.setTimeout(function () {
        try {
          window.location.href = href;
        } catch (e) {
          setStatus('SMS app could not open. Use the Open SMS link.');
        }
      }, 400);
    } catch (e) {
      throw new Error('SOS alerts could not be prepared.');
    }
  }

  async function trigger(button, ring, label) {
    if (sending) return;
    try {
      sending = true;
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      setLabel(label, 'Sending');

      var contacts = BeSafe.contacts.list();
      if (contacts.length === 0) {
        setStatus('No emergency contacts saved. Call 112 now, or add contacts first.');
        resetButton(button, ring, label);
        return;
      }

      var position = await fetchSosLocation();
      await dispatchSosAlerts(contacts, position);
    } catch (e) {
      setStatus('SOS could not finish. Call 112 now.');
    } finally {
      resetButton(button, ring, label);
    }
  }

  function wireButton(button) {
    try {
      var ring = button.querySelector('[data-sos-ring]');
      var label = button.querySelector('[data-sos-label]');
      if (!ring || !label) throw new Error('The SOS button is missing its progress ring or label.');
      var holding = false;
      var holdStart = 0;
      var frame = 0;
      ring.style.strokeDasharray = String(CIRCUMFERENCE);
      setProgress(ring, 0);

      function resetHold() {
        try {
          if (!holding) return;
          holding = false;
          window.cancelAnimationFrame(frame);
          button.classList.remove('is-holding');
          setProgress(ring, 0);
          setLabel(label, 'Hold 3 sec');
        } catch (e) {
          setStatus('SOS hold could not be cancelled.');
        }
      }

      function step(now) {
        try {
          if (!holding) return;
          var fraction = (now - holdStart) / HOLD_MS;
          setProgress(ring, fraction);
          if (fraction >= 1) {
            holding = false;
            button.classList.remove('is-holding');
            trigger(button, ring, label);
            return;
          }
          frame = window.requestAnimationFrame(step);
        } catch (e) {
          holding = false;
          setStatus('SOS hold failed. Call 112 if you need help now.');
          resetButton(button, ring, label);
        }
      }

      function beginHold(event) {
        try {
          if (sending || holding) return;
          if (event && event.type === 'pointerdown') {
            if (event.button !== undefined && event.button !== 0) return;
            event.preventDefault();
            if (button.setPointerCapture && event.pointerId !== undefined) {
              button.setPointerCapture(event.pointerId);
            }
          }
          holding = true;
          holdStart = performance.now();
          button.classList.add('is-holding');
          setLabel(label, 'Keep holding');
          frame = window.requestAnimationFrame(step);
        } catch (e) {
          setStatus('SOS hold could not start. Call 112 if you need help now.');
        }
      }

      function onKeyDown(event) {
        if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
          event.preventDefault();
          beginHold(event);
        }
      }

      function onKeyUp(event) {
        if (event.key === ' ' || event.key === 'Enter') {
          event.preventDefault();
          resetHold();
        }
      }

      button.addEventListener('pointerdown', beginHold);
      button.addEventListener('pointerup', resetHold);
      button.addEventListener('pointercancel', resetHold);
      button.addEventListener('lostpointercapture', resetHold);
      button.addEventListener('keydown', onKeyDown);
      button.addEventListener('keyup', onKeyUp);
      button.addEventListener('blur', resetHold);
      button.addEventListener('contextmenu', function (event) { event.preventDefault(); });
    } catch (e) {
      setStatus('The SOS button could not start. Call 112 if you need help.');
    }
  }

  function init() {
    try {
      if (initialized) return;
      var buttons = document.querySelectorAll('[data-sos-button]');
      if (!buttons.length) throw new Error('No SOS buttons were found.');
      Array.prototype.forEach.call(buttons, wireButton);
      initialized = true;
    } catch (e) {
      setStatus('The SOS buttons could not start. Call 112 if you need help.');
    }
  }

  BeSafe.sos = {
    init: init,
    trigger: function () {
      try {
        var button = document.querySelector('[data-sos-button]');
        if (!button) throw new Error('No SOS button was found.');
        trigger(button, button.querySelector('[data-sos-ring]'), button.querySelector('[data-sos-label]'));
      } catch (e) {
        setStatus('SOS could not start. Call 112 if you need help.');
      }
    }
  };
  window.SOS = BeSafe.sos;
})();
