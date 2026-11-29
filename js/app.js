/*
 * BeSafe - app.js
 * Connects the plain-script modules and initializes the app.
 */
(function () {
  'use strict';

  var BeSafe = (window.BeSafe = window.BeSafe || {});
  var SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
  var ZONE_ORDER = [
    { key: 'lighting', label: 'Lighting' },
    { key: 'harassment', label: 'Harassment' },
    { key: 'broken_footpath', label: 'Broken footpath' },
    { key: 'other', label: 'Other' }
  ];

  window.Store = BeSafe.storage;
  window.Contacts = BeSafe.contacts;
  window.Loc = BeSafe.loc;
  window.Mail = BeSafe.mail;
  window.SOS = BeSafe.sos;
  window.Share = window.Share || BeSafe.share;
  window.Live = window.Live;
  window.MapView = window.MapView;
  window.Reports = BeSafe.reports;
  window.Seed = typeof Seed === 'undefined' ? null : Seed;
  window.Auth = window.Auth;

  function installSeedAdapter() {
    try {
      BeSafe.seed = {
        getDemoReports: function () {
          try {
            return (window.Seed && Array.isArray(window.Seed.reports) ? window.Seed.reports : [])
              .map(function (report, index) {
                return {
                  id: 'demo-' + index,
                  type: report.type === 'broken_footpath' ? 'footpath' : report.type,
                  lat: report.lat,
                  lng: report.lng,
                  note: report.note || '',
                  createdAt: typeof report.createdAt === 'number'
                    ? report.createdAt
                    : Date.parse(report.createdAt),
                  label: report.label || 'DEMO',
                  demo: true
                };
              })
              .filter(function (report) {
                return typeof report.createdAt === 'number' && !isNaN(report.createdAt);
              });
          } catch (e) {
            throw new Error('Sample reports could not be prepared.');
          }
        }
      };
    } catch (e) {
      BeSafe.util.notify('Sample reports could not be prepared.', 'error');
    }
  }

  function renderAreaSummary(reports) {
    try {
      var list = document.getElementById('area-summary-list');
      if (!list) return;
      var cutoff = Date.now() - SEVEN_DAYS_MS;
      var counts = { lighting: 0, harassment: 0, broken_footpath: 0, other: 0 };
      (Array.isArray(reports) ? reports : []).forEach(function (report) {
        if (!report) return;
        var timestamp = typeof report.createdAt === 'number'
          ? report.createdAt
          : Date.parse(report.createdAt);
        if (timestamp && timestamp < cutoff) return;
        var key = Object.prototype.hasOwnProperty.call(counts, report.type)
          ? report.type
          : 'other';
        counts[key] += 1;
      });

      list.textContent = '';
      ZONE_ORDER.forEach(function (zone) {
        var item = document.createElement('li');
        var dot = document.createElement('span');
        dot.className = 'dot dot--' + zone.key;
        dot.setAttribute('aria-hidden', 'true');
        var text = document.createElement('span');
        var count = counts[zone.key];
        text.textContent = zone.label + ': ' + count +
          (count === 1 ? ' report' : ' reports') + ' in last 7 days';
        item.appendChild(dot);
        item.appendChild(text);
        list.appendChild(item);
      });
    } catch (e) {
      BeSafe.util.notify('Area report totals could not be shown.', 'error');
    }
  }

  function wireProfileToggle() {
    try {
      var button = document.getElementById('btn-profile');
      var panel = document.getElementById('profile-panel');
      if (!button || !panel) return;
      button.addEventListener('click', function () {
        var showPanel = panel.hidden;
        panel.hidden = !showPanel;
        button.setAttribute('aria-expanded', String(showPanel));
        if (showPanel && panel.scrollIntoView) panel.scrollIntoView({ block: 'start' });
      });
    } catch (e) {
      BeSafe.util.notify('The profile panel could not be opened.', 'error');
    }
  }

  function wireHelplines() {
    try {
      var helplines = window.CONFIG && window.CONFIG.helplines
        ? window.CONFIG.helplines
        : { emergency: '112', womenHelpline: '181' };
      var emergency = document.getElementById('btn-112');
      var women = document.getElementById('btn-181');
      if (emergency) {
        emergency.href = 'tel:' + helplines.emergency;
        emergency.textContent = 'Call ' + helplines.emergency;
      }
      if (women) {
        women.href = 'tel:' + helplines.womenHelpline;
        women.textContent = 'Call ' + helplines.womenHelpline;
      }
    } catch (e) {
      BeSafe.util.notify('Helpline buttons could not be updated.', 'error');
    }
  }

  function updateNetworkBadge() {
    try {
      var badge = document.getElementById('net-status');
      if (badge) badge.hidden = navigator.onLine;
    } catch (e) {
      BeSafe.util.notify('Network status could not be displayed.', 'error');
    }
  }

  function registerServiceWorker() {
    try {
      if (!('serviceWorker' in navigator) || window.location.protocol === 'file:') return;
      navigator.serviceWorker.register('./service-worker.js').catch(function () {
        BeSafe.util.notify('Offline support could not be enabled.', 'error');
      });
    } catch (e) {
      BeSafe.util.notify('Offline support could not be enabled.', 'error');
    }
  }

  function init() {
    try {
      installSeedAdapter();
      var city = window.CONFIG && window.CONFIG.city
        ? window.CONFIG.city
        : { lat: 18.5089, lng: 73.9260, zoom: 14 };

      if (window.MapView && window.MapView.init(city)) {
        window.MapView.refreshSize();
      }

      renderAreaSummary(window.Seed && window.Seed.reports);
      if (window.Contacts && typeof window.Contacts.init === 'function') window.Contacts.init();
      if (window.Reports && typeof window.Reports.init === 'function') window.Reports.init();
      if (window.SOS && typeof window.SOS.init === 'function') window.SOS.init();
      if (window.Auth && typeof window.Auth.init === 'function') window.Auth.init();
      wireProfileToggle();
      wireHelplines();

      window.addEventListener('online', updateNetworkBadge);
      window.addEventListener('offline', updateNetworkBadge);
      updateNetworkBadge();
      registerServiceWorker();
    } catch (e) {
      BeSafe.util.notify('The app could not start completely. Reload the page to try again.', 'error');
    }
  }

  window.App = { init: init };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
