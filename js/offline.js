/*
 * BeSafe - offline.js
 * Displays network status and queues email alerts until a connection returns.
 */
(function () {
  'use strict';

  var QUEUE_KEY = 'sr_pending_alerts';
  var initialized = false;
  var flushing = false;

  function readQueue() {
    try {
      var raw = window.localStorage.getItem(QUEUE_KEY);
      var queue = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(queue)) throw new Error('Pending alerts are not in a valid format.');
      return queue;
    } catch (e) {
      throw new Error('Pending alerts could not be read from this device.');
    }
  }

  function saveQueue(queue) {
    try {
      window.localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
      updateSettings();
    } catch (e) {
      throw new Error('Pending alerts could not be saved on this device.');
    }
  }

  function updateSettings() {
    try {
      var online = navigator.onLine;
      var networkStatus = document.getElementById('settings-online');
      var pendingCount = document.getElementById('pending-alert-count');
      if (networkStatus) networkStatus.textContent = online ? 'Online' : 'Offline';
      if (pendingCount) pendingCount.textContent = String(readQueue().length);
    } catch (e) {
      var pendingCount = document.getElementById('pending-alert-count');
      if (pendingCount) pendingCount.textContent = 'Unavailable';
    }
  }

  function updateBanner() {
    try {
      var banner = document.getElementById('offline-banner');
      if (!banner) return;
      banner.hidden = navigator.onLine;
      if (!navigator.onLine) {
        banner.textContent = 'You are offline. SOS will be sent when you are back online.';
      }
      updateSettings();
    } catch (e) {
      throw new Error('Offline status could not be displayed.');
    }
  }

  function queueAlert(contacts, message, details) {
    try {
      if (!Array.isArray(contacts) || contacts.length === 0) {
        throw new Error('At least one contact is required to queue an SOS alert.');
      }
      var sender = details || {};
      var queue = readQueue();
      var entry = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
        contacts: contacts.map(function (contact) {
          return {
            name: contact.name || '',
            email: contact.email || '',
            phone: contact.phone || ''
          };
        }),
        message: String(message || ''),
        subject: sender.subject || 'SOS Alert by ' + (sender.fromName || 'BeSafe user'),
        fromName: sender.fromName || 'BeSafe user',
        replyTo: sender.replyTo || '',
        timestamp: Date.now()
      };
      queue.push(entry);
      saveQueue(queue);
      return entry.id;
    } catch (e) {
      throw new Error(e.message || 'The SOS alert could not be queued.');
    }
  }

  async function sendEntry(entry) {
    try {
      var mail = window.Mail || (window.BeSafe && window.BeSafe.mail);
      if (!mail || typeof mail.send !== 'function') {
        throw new Error('Email service is not available.');
      }
      var failed = [];
      for (var i = 0; i < entry.contacts.length; i++) {
        var contact = entry.contacts[i];
        try {
          if (!contact.email) throw new Error('This contact has no email address.');
          await mail.send(
            contact.email,
            entry.subject,
            entry.message,
            entry.fromName,
            entry.replyTo
          );
        } catch (e) {
          failed.push(contact);
        }
      }
      return failed;
    } catch (e) {
      throw new Error(e.message || 'A pending alert could not be sent.');
    }
  }

  async function flushPendingAlerts() {
    try {
      if (flushing || !navigator.onLine) return 0;
      flushing = true;
      var queue = readQueue();
      if (!queue.length) {
        updateSettings();
        return 0;
      }

      var remaining = [];
      var sentCount = 0;
      for (var i = 0; i < queue.length; i++) {
        var entry = queue[i];
        try {
          var failed = await sendEntry(entry);
          if (failed.length) {
            entry.contacts = failed;
            remaining.push(entry);
          } else {
            sentCount += 1;
          }
        } catch (e) {
          remaining.push(entry);
        }
      }
      saveQueue(remaining);
      if (sentCount > 0) {
        var status = document.getElementById('sos-status');
        if (status) {
          status.textContent = 'Sent ' + sentCount + ' pending alert' +
            (sentCount === 1 ? '.' : 's.');
        }
      } else if (remaining.length) {
        var alertStatus = document.getElementById('sos-status');
        if (alertStatus) alertStatus.textContent = 'Pending alerts could not be sent. Check EmailJS settings and try again.';
      }
      return sentCount;
    } catch (e) {
      throw new Error(e.message || 'Pending alerts could not be sent.');
    } finally {
      flushing = false;
      updateSettings();
    }
  }

  function onOnline() {
    try {
      updateBanner();
      flushPendingAlerts().catch(function () {
        var status = document.getElementById('sos-status');
        if (status) status.textContent = 'Pending alerts could not be sent. Try again when online.';
      });
    } catch (e) {
      updateBanner();
    }
  }

  function onOffline() {
    try {
      updateBanner();
    } catch (e) {
      throw new Error('Offline status could not be updated.');
    }
  }

  function init() {
    try {
      if (!initialized) {
        window.addEventListener('online', onOnline);
        window.addEventListener('offline', onOffline);
        initialized = true;
      }
      updateBanner();
      if (navigator.onLine) flushPendingAlerts().catch(function () {});
    } catch (e) {
      throw new Error('Offline support could not start.');
    }
  }

  window.Offline = {
    init: init,
    queueAlert: queueAlert,
    flushPendingAlerts: flushPendingAlerts,
    pendingCount: function () {
      try {
        return readQueue().length;
      } catch (e) {
        return 0;
      }
    },
    isOnline: function () {
      try {
        return navigator.onLine;
      } catch (e) {
        return false;
      }
    }
  };
})();
