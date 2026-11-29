/*
 * BeSafe - storage.js
 * localStorage wrapper plus small shared helpers (status messages, formatting).
 * Loaded first after the config files.
 */
(function () {
  'use strict';

  var BeSafe = (window.BeSafe = window.BeSafe || {});
  var PREFIX = 'besafe_';
  var memory = {};
  var persistent = checkStorage();
  var statusTimer = null;

  function checkStorage() {
    try {
      var testKey = PREFIX + 'test';
      window.localStorage.setItem(testKey, '1');
      window.localStorage.removeItem(testKey);
      return true;
    } catch (e) {
      return false;
    }
  }

  function get(key, fallback) {
    try {
      var raw = persistent ? window.localStorage.getItem(PREFIX + key) : memory[key];
      if (raw === null || raw === undefined) {
        return fallback;
      }
      return JSON.parse(raw);
    } catch (e) {
      notify('Saved data for "' + key + '" could not be read. Default values are used instead.', 'error');
      return fallback;
    }
  }

  function set(key, value) {
    try {
      var raw = JSON.stringify(value);
      if (persistent) {
        window.localStorage.setItem(PREFIX + key, raw);
      } else {
        memory[key] = raw;
      }
      return true;
    } catch (e) {
      notify('Your data could not be saved. Browser storage may be full or blocked.', 'error');
      return false;
    }
  }

  function remove(key) {
    try {
      if (persistent) {
        window.localStorage.removeItem(PREFIX + key);
      } else {
        delete memory[key];
      }
      return true;
    } catch (e) {
      notify('Saved data for "' + key + '" could not be removed.', 'error');
      return false;
    }
  }

  function isPersistent() {
    try {
      return persistent;
    } catch (e) {
      return false;
    }
  }

  /* ---------- Shared helpers ---------- */

  function byId(id) {
    try {
      return document.getElementById(id);
    } catch (e) {
      return null;
    }
  }

  function uid() {
    try {
      return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    } catch (e) {
      return String(Date.now());
    }
  }

  function pad(n) {
    try {
      return n < 10 ? '0' + n : String(n);
    } catch (e) {
      return String(n);
    }
  }

  function formatTime(ts) {
    try {
      var d = new Date(ts);
      return pad(d.getHours()) + ':' + pad(d.getMinutes());
    } catch (e) {
      return '';
    }
  }

  function formatDateTime(ts) {
    try {
      var d = new Date(ts);
      return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ', ' + formatTime(ts);
    } catch (e) {
      return '';
    }
  }

  function formatAge(ts) {
    try {
      var diff = Math.max(0, Date.now() - ts);
      var min = Math.floor(diff / 60000);
      if (min < 1) return 'Just now';
      if (min < 60) return min + ' min ago';
      var hours = Math.floor(min / 60);
      if (hours < 24) return hours + (hours === 1 ? ' hour ago' : ' hours ago');
      var days = Math.floor(hours / 24);
      return days + (days === 1 ? ' day ago' : ' days ago');
    } catch (e) {
      return '';
    }
  }

  function formatDuration(ms) {
    try {
      var totalSec = Math.max(0, Math.ceil(ms / 1000));
      var h = Math.floor(totalSec / 3600);
      var m = Math.floor((totalSec % 3600) / 60);
      var s = totalSec % 60;
      if (h > 0) return h + ' h ' + pad(m) + ' min';
      return m + ' min ' + pad(s) + ' s';
    } catch (e) {
      return '';
    }
  }

  /*
   * Shows a short message in the status bar under the header.
   * type: "info" | "success" | "error"
   */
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
      /* The status bar itself failed. Nothing else can be shown safely. */
    }
  }

  function hideStatus() {
    try {
      var el = document.getElementById('status');
      if (el) el.hidden = true;
    } catch (e) {
      /* Ignore: hiding a message is not critical. */
    }
  }

  function config() {
    try {
      return window.BESAFE_CONFIG || {};
    } catch (e) {
      return {};
    }
  }

  BeSafe.storage = {
    get: get,
    set: set,
    remove: remove,
    isPersistent: isPersistent
  };

  BeSafe.util = {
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
