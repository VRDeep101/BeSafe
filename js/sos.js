/*
 * BeSafe - sos.js
 * Three-second hold, live-link sharing, email alerts, and SMS handoff.
 */
(function () {
  'use strict';

  var BeSafe = (window.BeSafe = window.BeSafe || {});
  var HOLD_MS = 3000;
  var COOLDOWN_MS = 30000;
  var COOLDOWN_KEY = 'sr_last_sos';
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
      ring.style.strokeDashoffset = String(CIRCUMFERENCE * (1 - Math.max(0, Math.min(1, fraction))));
    } catch (e) {
      setStatus('The SOS hold could not start.');
    }
  }

  function currentUser() {
    try {
      if (window.Auth && window.Auth.currentUser) return window.Auth.currentUser;
      if (window.firebase && typeof window.firebase.auth === 'function') {
        return window.firebase.auth().currentUser || null;
      }
      return null;
    } catch (e) {
      return null;
    }
  }

  function senderDetails() {
    try {
      var user = currentUser();
      if (user && !user.isAnonymous) {
        return {
          fromName: user.displayName || user.email || 'BeSafe user',
          replyTo: user.email || ''
        };
      }
      var input = document.getElementById('user-name');
      var name = input ? String(input.value || '').trim() : '';
      if (!name && BeSafe.contacts && typeof BeSafe.contacts.getUserName === 'function') {
        name = BeSafe.contacts.getUserName();
      }
      return { fromName: name || 'BeSafe user', replyTo: '' };
    } catch (e) {
      return { fromName: 'BeSafe user', replyTo: '' };
    }
  }

  function buildMessage(position, trackingLink, fromName) {
    try {
      var sender = fromName || senderDetails().fromName;
      var lines = ['SOS alert from ' + sender + '. I need help.'];
      if (position) {
        var mapLink = BeSafe.loc.mapsLink(position);
        if (mapLink) lines.push('My location: ' + mapLink);
      } else {
        lines.push('My location could not be found.');
      }
      if (trackingLink) lines.push('Live tracking: ' + trackingLink);
      lines.push('Time: ' + new Date().toLocaleString());
      return lines.join('\n');
    } catch (e) {
      throw new Error('The SOS message could not be prepared.');
    }
  }

  function buildSmsLink(contacts, message, userAgent) {
    try {
      var recipients = (Array.isArray(contacts) ? contacts : [])
        .map(function (contact) { return contact && contact.phone ? contact.phone : ''; })
        .filter(Boolean);
      var agent = typeof userAgent === 'string' ? userAgent : navigator.userAgent;
      var separator = /iPhone|iPad|iPod/i.test(agent) ? ';' : ',';
      return 'sms:' + recipients.join(separator) + '?body=' + encodeURIComponent(message || '');
    } catch (e) {
      throw new Error('The SMS link could not be created.');
    }
  }

  function wait(ms) {
    try {
      return new Promise(function (resolve) {
        window.setTimeout(resolve, ms);
      });
    } catch (e) {
      return Promise.resolve();
    }
  }

  function getLastSentAt() {
    try {
      var value = Number(window.localStorage.getItem(COOLDOWN_KEY) || 0);
      return isFinite(value) ? value : 0;
    } catch (e) {
      throw new Error('The SOS cooldown could not be checked.');
    }
  }

  function recordSentAt(timestamp) {
    try {
      window.localStorage.setItem(COOLDOWN_KEY, String(timestamp));
    } catch (e) {
      throw new Error('The SOS cooldown could not be saved.');
    }
  }

  async function getLocation() {
    try {
      var loc = window.Loc || BeSafe.loc;
      if (loc && typeof loc.getOnce === 'function') return await loc.getOnce();
      if (loc && typeof loc.getCurrent === 'function') return await loc.getCurrent(15000);
      throw new Error('Location service is unavailable.');
    } catch (e) {
      setStatus('Could not get your location. Alert sent without location.');
      return null;
    }
  }

  async function startLiveShare(position) {
    try {
      if (!window.Share || typeof window.Share.start !== 'function') {
        throw new Error('Live sharing is unavailable.');
      }
      return await window.Share.start(60, position || undefined, !position, true);
    } catch (e) {
      var status = document.getElementById('share-status');
      if (status) status.textContent = e.message || 'Live location sharing could not start.';
      return null;
    }
  }

  function emailConfigured(mail) {
    try {
      return Boolean(mail && typeof mail.isConfigured === 'function' && mail.isConfigured());
    } catch (e) {
      return false;
    }
  }

  function vibrateOnAlert() {
    try {
      var setting = document.getElementById('toggle-vibrate');
      if (setting && setting.checked && navigator && typeof navigator.vibrate === 'function') {
        navigator.vibrate([180, 90, 180]);
      }
    } catch (e) {
      throw new Error('Vibration could not be started.');
    }
  }

  async function sendEmails(contacts, subject, message, sender) {
    try {
      var mail = window.Mail || BeSafe.mail;
      if (!emailConfigured(mail)) {
        var reason = mail && typeof mail.unavailableReason === 'function'
          ? mail.unavailableReason()
          : '';
        if (/YOUR_|not set up|keys/i.test(reason || '')) {
          return { configured: false, sent: 0 };
        }
        return { configured: false, sent: 0, reason: reason };
      }
      var results = await Promise.all(contacts.map(function (contact) {
        return mail.send(
          contact.email || '',
          subject,
          message,
          sender.fromName,
          sender.replyTo
        ).then(function () { return true; }, function () { return false; });
      }));
      var sent = results.filter(Boolean).length;
      return {
        configured: true,
        sent: sent,
        failed: results.length - sent,
        contactResults: results
      };
    } catch (e) {
      return { configured: true, sent: 0, reason: e.message };
    }
  }

  async function runSos() {
    try {
      if (sending) return;
      sending = true;
      var now = Date.now();
      if (now - getLastSentAt() < COOLDOWN_MS) {
        setStatus('SOS already sent. Wait 30 seconds.');
        return;
      }

      var locationPromise = getLocation();
      var contacts = await BeSafe.contacts.list();
      if (!contacts.length) {
        setStatus('Add an emergency contact first.');
        return;
      }
      recordSentAt(now);
      setStatus('Sending SOS...');
      vibrateOnAlert();

      var lastPosition = BeSafe.loc && typeof BeSafe.loc.getLast === 'function'
        ? BeSafe.loc.getLast()
        : null;
      var position = lastPosition && lastPosition.time &&
        Date.now() - lastPosition.time < 120000 ? lastPosition : null;
      var latestPosition = null;
      var backendResult = null;
      var legacyEmailResult = null;
      locationPromise.then(function (freshPosition) {
        if (!freshPosition) return;
        latestPosition = freshPosition;
        if (backendResult && backendResult.backend) {
          if (BeSafe.emergency && typeof BeSafe.emergency.updateLocation === 'function') {
            BeSafe.emergency.updateLocation(freshPosition);
          }
          return;
        }
        if (legacyEmailResult && legacyEmailResult.configured && legacyEmailResult.sent > 0) {
          var updateMessage = buildMessage(freshPosition,
            window.Share && typeof window.Share.getLink === 'function' ? window.Share.getLink() : '',
            senderDetails().fromName);
          sendEmails(contacts, 'Updated SOS location', updateMessage, senderDetails());
        }
      });
      var session = await startLiveShare(position);
      var trackingLink = session && session.link
        ? session.link
        : window.Share && typeof window.Share.getLink === 'function'
          ? window.Share.getLink()
          : '';
      var sender = senderDetails();
      var subject = 'SOS Alert by ' + sender.fromName;
      var message = buildMessage(position, trackingLink, sender.fromName);
      var emergency = BeSafe.emergency;
      backendResult = emergency && typeof emergency.start === 'function'
        ? await emergency.start({
          position: position,
          contacts: contacts,
          name: sender.fromName,
          message: message,
          trackingLink: trackingLink
        })
        : { backend: false };
      if (backendResult.duplicate) {
        setStatus('An emergency is already active. Check the dashboard or call 112 if you need immediate help.');
        return;
      }
      if (backendResult.rateLimited) {
        setStatus('The server blocked a duplicate SOS. Check the emergency dashboard; call 112 if you need immediate help.');
        return;
      }
      if (latestPosition && backendResult.backend && emergency &&
          typeof emergency.updateLocation === 'function') {
        emergency.updateLocation(latestPosition);
      }
      if (backendResult.backend) {
        setStatus('SOS alert submitted. Follow contact responses and escalation on the emergency dashboard.');
        return;
      }
      if (backendResult.uncertain) {
        setStatus('SOS submission status could not be confirmed. Check the emergency dashboard and call 112 if you need immediate help.');
        return;
      }
      if (!navigator.onLine && window.Offline &&
          typeof window.Offline.queueAlert === 'function') {
        try {
          window.Offline.queueAlert(contacts, message, {
            subject: subject,
            fromName: sender.fromName,
            replyTo: sender.replyTo
          });
          setStatus('SOS saved. Email will send when you are back online.');
          await wait(650);
        } catch (e) {
          setStatus('SOS email could not be saved for later. Opening SMS.');
          await wait(650);
        }
      } else {
        var emailResult = await sendEmails(contacts, subject, message, sender);
        legacyEmailResult = emailResult;
        if (emergency && typeof emergency.setLegacyEmailStatus === 'function') {
          emergency.setLegacyEmailStatus(emailResult, contacts);
        }
        if (latestPosition && emailResult.configured && emailResult.sent > 0) {
          var lateLocationMessage = buildMessage(latestPosition, trackingLink, sender.fromName);
          await sendEmails(contacts, 'Updated SOS location', lateLocationMessage, sender);
        }
        if (!emailResult.configured) {
          var emailStatus = /YOUR_|not set up|keys/i.test(emailResult.reason || '')
            ? 'Email is not set up yet. Add EmailJS keys in js/config.js.'
            : emailResult.reason || 'Email service is unavailable.';
          setStatus(emailStatus);
          await wait(900);
        } else {
          setStatus('Email sent to ' + emailResult.sent + ' of ' + contacts.length + ' contacts');
          await wait(650);
        }
      }

      var smsUrl = buildSmsLink(contacts, message);
      setStatus('Opening SMS. Press Send in your SMS app.');
      await wait(200);
      window.location.href = smsUrl;
    } catch (e) {
      setStatus(e.message || 'SOS could not be completed. Call 112 if you need help now.');
    } finally {
      sending = false;
    }
  }

  function wireButton(button) {
    try {
      var ring = button.querySelector('[data-sos-ring]');
      var label = button.querySelector('[data-sos-label]');
      if (!ring || !label) throw new Error('The SOS button progress indicator is missing.');
      var holding = false;
      var holdStart = 0;
      var frameId = 0;
      ring.style.strokeDasharray = String(CIRCUMFERENCE);
      setProgress(ring, 0);

      function stopHold() {
        try {
          if (!holding) return;
          holding = false;
          window.cancelAnimationFrame(frameId);
          button.classList.remove('is-holding');
          setProgress(ring, 0);
          label.textContent = 'Hold 3 sec';
        } catch (e) {
          setStatus('The SOS hold could not be cancelled.');
        }
      }

      function frame(now) {
        try {
          if (!holding) return;
          var fraction = (now - holdStart) / HOLD_MS;
          setProgress(ring, fraction);
          if (fraction >= 1) {
            holding = false;
            button.classList.remove('is-holding');
            label.textContent = 'Sending';
            runSos();
            return;
          }
          frameId = window.requestAnimationFrame(frame);
        } catch (e) {
          holding = false;
          setStatus('The SOS hold failed. Call 112 if you need help now.');
        }
      }

      function startHold(event) {
        try {
          if (sending || holding) return;
          if (event.type === 'pointerdown') {
            if (event.button !== undefined && event.button !== 0) return;
            event.preventDefault();
            if (button.setPointerCapture && event.pointerId !== undefined) {
              button.setPointerCapture(event.pointerId);
            }
          }
          holding = true;
          holdStart = performance.now();
          button.classList.add('is-holding');
          label.textContent = 'Keep holding';
          frameId = window.requestAnimationFrame(frame);
        } catch (e) {
          setStatus('The SOS hold could not start.');
        }
      }

      function keyDown(event) {
        try {
          if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
            event.preventDefault();
            startHold(event);
          }
        } catch (e) {
          setStatus('The SOS button could not be used.');
        }
      }

      function keyUp(event) {
        try {
          if (event.key === ' ' || event.key === 'Enter') {
            event.preventDefault();
            stopHold();
          }
        } catch (e) {
          setStatus('The SOS hold could not be cancelled.');
        }
      }

      button.addEventListener('pointerdown', startHold);
      button.addEventListener('pointerup', stopHold);
      button.addEventListener('pointercancel', stopHold);
      button.addEventListener('lostpointercapture', stopHold);
      button.addEventListener('keydown', keyDown);
      button.addEventListener('keyup', keyUp);
      button.addEventListener('blur', stopHold);
      button.addEventListener('contextmenu', function (event) {
        try {
          event.preventDefault();
        } catch (e) {
          setStatus('The SOS button could not be used.');
        }
      });
    } catch (e) {
      setStatus('The SOS button could not start. Call 112 if you need help.');
    }
  }

  function init() {
    try {
      if (initialized) return;
      var button = document.getElementById('btn-sos');
      if (!button) throw new Error('The SOS button was not found.');
      wireButton(button);
      initialized = true;
    } catch (e) {
      setStatus(e.message || 'The SOS button could not start.');
    }
  }

  var api = {
    init: init,
    trigger: runSos,
    buildMessage: buildMessage,
    buildSmsLink: buildSmsLink
  };
  BeSafe.sos = api;
  window.SOS = api;
})();
