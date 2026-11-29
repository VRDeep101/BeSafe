/*
 * BeSafe - storage.js
 * localStorage wrapper with in-memory fallback and shared helpers.
 * Loaded first after config files so BeSafe.util.safe is available to all modules.
 */
(function () {
  'use strict';

  var BeSafe = (window.BeSafe = window.BeSafe || {});
  var PREFIX = 'besafe_';
  var memory = {};
  var statusTimer = null;

  function safe(fn, fallback, onError) {
    try {
      return fn();
    } catch (e) {
      if (typeof onError === 'function') onError(e);
      else if (onError) notify(onError, 'error');
      return fallback;
    }
  }

  var persistent = safe(function () {
    var testKey = PREFIX + 'test';
    window.localStorage.setItem(testKey, '1');
    window.localStorage.removeItem(testKey);
    return true;
  }, false);

  function get(key, fallback) {
    return safe(function () {
      var raw = persistent ? window.localStorage.getItem(PREFIX + key) : memory[key];
      return raw === null || raw === undefined ? fallback : JSON.parse(raw);
    }, fallback, 'Saved data for "' + key + '" could not be read. Default values are used instead.');
  }

  function set(key, value) {
    return safe(function () {
      var raw = JSON.stringify(value);
      if (persistent) window.localStorage.setItem(PREFIX + key, raw);
      else memory[key] = raw;
      return true;
    }, false, 'Your data could not be saved. Browser storage may be full or blocked.');
  }

  function remove(key) {
    return safe(function () {
      if (persistent) window.localStorage.removeItem(PREFIX + key);
      else delete memory[key];
      return true;
    }, false, 'Saved data for "' + key + '" could not be removed.');
  }

  function isPersistent() {
    return persistent;
  }

  function byId(id) {
    return safe(function () { return document.getElementById(id); }, null);
  }

  function uid() {
    return safe(function () {
      return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    }, String(Date.now()));
  }

  function pad(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function formatTime(ts) {
    return safe(function () {
      var d = new Date(ts);
      return pad(d.getHours()) + ':' + pad(d.getMinutes());
    }, '');
  }

  function formatDateTime(ts) {
    return safe(function () {
      var d = new Date(ts);
      return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ', ' + formatTime(ts);
    }, '');
  }

  function formatAge(ts) {
    return safe(function () {
      var diff = Math.max(0, Date.now() - ts);
      var min = Math.floor(diff / 60000);
      if (min < 1) return 'Just now';
      if (min < 60) return min + ' min ago';
      var hours = Math.floor(min / 60);
      if (hours < 24) return hours + (hours === 1 ? ' hour ago' : ' hours ago');
      var days = Math.floor(hours / 24);
      return days + (days === 1 ? ' day ago' : ' days ago');
    }, '');
  }

  function formatDuration(ms) {
    return safe(function () {
      var totalSec = Math.max(0, Math.ceil(ms / 1000));
      var h = Math.floor(totalSec / 3600);
      var m = Math.floor((totalSec % 3600) / 60);
      var s = totalSec % 60;
      return h > 0 ? h + ' h ' + pad(m) + ' min' : m + ' min ' + pad(s) + ' s';
    }, '');
  }

  function notify(message, type) {
    try {
      var el = document.getElementById('status');
      if (!el) return;
      var kind = type || 'info';
      el.textContent = message;
      el.className = 'status status--' + kind;
      el.setAttribute('role', kind === 'error' ? 'alert' : 'status');
      el.hidden = false;
      if (statusTimer) window.clearTimeout(statusTimer);
      statusTimer = window.setTimeout(hideStatus, kind === 'error' ? 8000 : 5000);
    } catch (e) {
      /* Status banner unavailable; avoid recursive error notification. */
    }
  }

  function hideStatus() {
    safe(function () {
      var el = document.getElementById('status');
      if (el) el.hidden = true;
    });
  }

  function config() {
    return window.BESAFE_CONFIG || {};
  }

  BeSafe.storage = {
    get: get,
    set: set,
    remove: remove,
    isPersistent: isPersistent
  };
  window.Store = BeSafe.storage;

  BeSafe.util = {
    safe: safe,
    byId: byId,
    uid: uid,
    formatTime: formatTime,
    formatDateTime: formatDateTime,
    formatAge: formatAge,
    formatDuration: formatDuration,
    notify: notify,
    hideStatus: hideStatus,
    config: config
  };
})();
