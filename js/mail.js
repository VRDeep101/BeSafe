/*
 * BeSafe - mail.js
 * Sends emails through the EmailJS browser SDK v4.
 * Email stays off until config.js has real values (not starting with "YOUR_").
 */
(function () {
  'use strict';

  var BeSafe = (window.BeSafe = window.BeSafe || {});
  var ready = false;

  function isPlaceholder(value) {
    try {
      return typeof value !== 'string' || value.trim() === '' || value.indexOf('YOUR_') === 0;
    } catch (e) {
      return true;
    }
  }

  function hasKeys() {
    try {
      var c = BeSafe.util.config();
      return !isPlaceholder(c.EMAILJS_PUBLIC_KEY) &&
        !isPlaceholder(c.EMAILJS_SERVICE_ID) &&
        !isPlaceholder(c.EMAILJS_TEMPLATE_ID);
    } catch (e) {
      return false;
    }
  }

  function sdkLoaded() {
    try {
      return typeof window.emailjs !== 'undefined' && typeof window.emailjs.send === 'function';
    } catch (e) {
      return false;
    }
  }

  function isConfigured() {
    try {
      return hasKeys() && sdkLoaded();
    } catch (e) {
      return false;
    }
  }

  /* Returns a short reason when email cannot be used, or an empty string. */
  function unavailableReason() {
    try {
      if (!hasKeys()) return 'Email is not set up. Add EmailJS keys in js/config.js.';
      if (!sdkLoaded()) return 'Email service did not load. Check your internet connection.';
      return '';
    } catch (e) {
      return 'Email is not available.';
    }
  }

  function init() {
    try {
      if (ready) return true;
      if (!isConfigured()) return false;
      window.emailjs.init({ publicKey: BeSafe.util.config().EMAILJS_PUBLIC_KEY });
      ready = true;
      return true;
    } catch (e) {
      BeSafe.util.notify('Email service could not start. Alerts will use SMS only.', 'error');
      return false;
    }
  }

  function sendOne(contact, payload) {
    try {
      var c = BeSafe.util.config();
      return window.emailjs.send(c.EMAILJS_SERVICE_ID, c.EMAILJS_TEMPLATE_ID, {
        to_name: contact.name,
        to_email: contact.email,
        from_name: payload.fromName || 'BeSafe user',
        subject: payload.subject || 'BeSafe alert',
        message: payload.message || '',
        map_link: payload.mapLink || 'Location not available',
        sent_at: BeSafe.util.formatDateTime(Date.now())
      });
    } catch (e) {
      return Promise.reject(new Error('Email to ' + contact.name + ' could not be sent.'));
    }
  }

  /*
   * Sends one email per contact that has an email address, one after another.
   * Resolves with { sent, failed, skipped, disabled, reason }. Never rejects.
   */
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

  /* Human-readable summary of a sendToContacts result. */
  function describeResult(result) {
    try {
      if (result.disabled) return result.reason;
      var total = result.sent + result.failed;
      if (total === 0) return 'No contacts have an email address.';
      var text = 'Email sent to ' + result.sent + ' of ' + total + (total === 1 ? ' contact.' : ' contacts.');
      if (result.failed > 0) text += ' ' + result.failed + ' failed.';
      return text;
    } catch (e) {
      return 'Email status unknown.';
    }
  }

  BeSafe.mail = {
    init: init,
    isConfigured: isConfigured,
    unavailableReason: unavailableReason,
    sendToContacts: sendToContacts,
    describeResult: describeResult
  };
})();
