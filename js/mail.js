/*
 * BeSafe - mail.js
 * Sends emails through the EmailJS browser SDK v4.
 * Stays disabled until config.js replaces the "YOUR_" placeholder keys.
 */
(function () {
  'use strict';

  var BeSafe = (window.BeSafe = window.BeSafe || {});
  var ready = false;

  function isPlaceholder(value) {
    return typeof value !== 'string' || value.trim() === '' || value.indexOf('YOUR_') === 0;
  }

  function hasKeys() {
    return BeSafe.util.safe(function () {
      var c = BeSafe.util.config();
      return !isPlaceholder(c.EMAILJS_PUBLIC_KEY) &&
        !isPlaceholder(c.EMAILJS_SERVICE_ID) &&
        !isPlaceholder(c.EMAILJS_TEMPLATE_ID);
    }, false);
  }

  function sdkLoaded() {
    return typeof window.emailjs !== 'undefined' && typeof window.emailjs.send === 'function';
  }

  function isConfigured() {
    return hasKeys() && sdkLoaded();
  }

  function unavailableReason() {
    if (!hasKeys()) return 'Email is not set up. Add EmailJS keys in js/config.js.';
    if (!sdkLoaded()) return 'Email service did not load. Check your internet connection.';
    return '';
  }

  function init() {
    return BeSafe.util.safe(function () {
      if (ready) return true;
      if (!isConfigured()) return false;
      window.emailjs.init({ publicKey: BeSafe.util.config().EMAILJS_PUBLIC_KEY });
      ready = true;
      return true;
    }, false, 'Email service could not start. Alerts will use SMS only.');
  }

  async function send(to, subject, message, fromName, replyTo, extraParams) {
    try {
      var recipient = typeof to === 'string' ? to.trim() : '';
      if (!recipient) throw new Error('An email address is required.');
      if (!init()) throw new Error(unavailableReason());
      if (!navigator.onLine) throw new Error('You are offline. Email could not be sent.');

      var c = BeSafe.util.config();
      var templateParams = {
        to_email: recipient,
        subject: subject || 'BeSafe alert',
        message: message || '',
        from_name: fromName || 'BeSafe user',
        reply_to: replyTo || ''
      };
      if (extraParams && typeof extraParams === 'object') {
        Object.keys(extraParams).forEach(function (key) {
          if (!Object.prototype.hasOwnProperty.call(templateParams, key)) {
            templateParams[key] = extraParams[key];
          }
        });
      }
      return await window.emailjs.send(c.EMAILJS_SERVICE_ID, c.EMAILJS_TEMPLATE_ID, templateParams);
    } catch (e) {
      throw new Error(e && e.message ? e.message : 'Email could not be sent.');
    }
  }

  function sendOne(contact, payload) {
    try {
      return send(contact.email, payload.subject, payload.message, payload.fromName, payload.replyTo, {
        to_name: contact.name,
        map_link: payload.mapLink || 'Location not available',
        sent_at: BeSafe.util.formatDateTime(Date.now())
      });
    } catch (e) {
      return Promise.reject(new Error('Email to ' + contact.name + ' could not be sent.'));
    }
  }

  async function sendToContacts(contacts, payload) {
    var result = { sent: 0, failed: 0, skipped: 0, disabled: false, reason: '' };
    try {
      var list = Array.isArray(contacts) ? contacts : [];
      if (!init()) {
        result.disabled = true;
        result.reason = unavailableReason();
        result.skipped = list.length;
        return result;
      }
      if (!navigator.onLine) {
        result.disabled = true;
        result.reason = 'You are offline. Email could not be sent.';
        result.skipped = list.length;
        return result;
      }
      var targets = list.filter(function (c) { return c && c.email; });
      result.skipped = list.length - targets.length;
      for (var i = 0; i < targets.length; i++) {
        try {
          await sendOne(targets[i], payload);
          result.sent += 1;
        } catch (err) {
          result.failed += 1;
        }
      }
      return result;
    } catch (e) {
      result.reason = 'Email alerts could not be sent.';
      return result;
    }
  }

  function describeResult(result) {
    return BeSafe.util.safe(function () {
      if (result.disabled) return result.reason;
      var total = result.sent + result.failed;
      if (total === 0) return 'No contacts have an email address.';
      var text = 'Email sent to ' + result.sent + ' of ' + total + (total === 1 ? ' contact.' : ' contacts.');
      if (result.failed > 0) text += ' ' + result.failed + ' failed.';
      return text;
    }, 'Email status unknown.');
  }

  BeSafe.mail = {
    init: init,
    isConfigured: isConfigured,
    unavailableReason: unavailableReason,
    send: send,
    sendToContacts: sendToContacts,
    describeResult: describeResult
  };
})();
