/*
 * BeSafe - app.js
 * Initializes modules and controls the single-panel mobile navigation.
 */
(function () {
  'use strict';

  var BeSafe = (window.BeSafe = window.BeSafe || {});
  var PANEL_NAMES = ['home', 'contacts', 'share', 'reports'];
  var REPORT_TYPES = [
    { key: 'lighting', label: 'Poor lighting' },
    { key: 'harassment', label: 'Harassment' },
    { key: 'footpath', label: 'Broken footpath' },
    { key: 'other', label: 'Other' }
  ];
  var SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

  function installGlobals() {
    try {
      window.Store = BeSafe.storage;
      window.Contacts = BeSafe.contacts;
      window.Loc = BeSafe.loc;
      if (window.Loc && typeof window.Loc.getOnce !== 'function') {
        window.Loc.getOnce = function () {
          try {
            return window.Loc.getCurrent(15000);
          } catch (e) {
            return Promise.reject(new Error('Your location could not be found.'));
          }
        };
      }
      window.Mail = BeSafe.mail;
      window.SOS = BeSafe.sos;
      window.Share = window.Share || BeSafe.share;
      window.Live = window.Live;
      window.MapView = window.MapView;
      window.Reports = BeSafe.reports;
      window.Seed = typeof Seed === 'undefined' ? null : Seed;
    } catch (e) {
      BeSafe.util.notify('App modules could not be connected.', 'error');
    }
  }

  function installReportAliases() {
    try {
      var originalById = BeSafe.util.byId;
      BeSafe.util.byId = function (id) {
        try {
          var aliases = { 'report-form': 'form-report', 'report-type': 'select-report-type' };
          return originalById(aliases[id] || id);
        } catch (e) {
          throw new Error('A report form control could not be found.');
        }
      };
    } catch (e) {
      BeSafe.util.notify('The report form could not be connected.', 'error');
    }
  }

  function installSeedAdapter() {
    try {
      BeSafe.seed = {
        getDemoReports: function () {
          try {
            return (window.Seed && Array.isArray(window.Seed.reports) ? window.Seed.reports : [])
              .map(function (report, index) {
                var timestamp = typeof report.createdAt === 'number'
                  ? report.createdAt
                  : Date.parse(report.createdAt);
                return {
                  id: 'demo-' + index,
                  type: report.type === 'broken_footpath' ? 'footpath' : report.type,
                  lat: report.lat,
                  lng: report.lng,
                  note: report.note || '',
                  createdAt: timestamp,
                  label: report.label || 'DEMO',
                  demo: true
                };
              })
              .filter(function (report) {
                return typeof report.createdAt === 'number' && isFinite(report.createdAt);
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

  function normalizeReportType(type) {
    try {
      return type === 'broken_footpath' ? 'footpath' : type;
    } catch (e) {
      return 'other';
    }
  }

  function renderCountList(elementId, reports) {
    try {
      var list = document.getElementById(elementId);
      if (!list) return;
      var cutoff = Date.now() - SEVEN_DAYS_MS;
      var now = Date.now();
      var counts = { lighting: 0, harassment: 0, footpath: 0, other: 0 };
      (Array.isArray(reports) ? reports : []).forEach(function (report) {
        try {
          if (!report) return;
          var createdAt = typeof report.createdAt === 'number'
            ? report.createdAt
            : Date.parse(report.createdAt);
          if (!isFinite(createdAt) || createdAt < cutoff || createdAt > now) return;
          var key = normalizeReportType(report.type);
          if (Object.prototype.hasOwnProperty.call(counts, key)) counts[key] += 1;
        } catch (e) {
          return;
        }
      });

      list.textContent = '';
      REPORT_TYPES.forEach(function (type) {
        var item = document.createElement('li');
        var dot = document.createElement('span');
        dot.className = 'dot dot--' + (type.key === 'footpath' ? 'broken_footpath' : type.key);
        dot.setAttribute('aria-hidden', 'true');
        var text = document.createElement('span');
        text.textContent = type.label + ': ' + counts[type.key] +
          (counts[type.key] === 1 ? ' report' : ' reports') + ' in the last 7 days';
        item.appendChild(dot);
        item.appendChild(text);
        list.appendChild(item);
      });
    } catch (e) {
      BeSafe.util.notify('Report counts could not be shown.', 'error');
    }
  }

  function refreshReportSummaries() {
    try {
      var reports = window.Reports && typeof window.Reports.all === 'function'
        ? window.Reports.all()
        : [];
      renderCountList('area-summary-list', reports);
      renderCountList('report-type-counts', reports);
      var count = document.getElementById('report-count');
      if (count) {
        var cutoff = Date.now() - SEVEN_DAYS_MS;
        var total = reports.filter(function (report) {
          var createdAt = typeof report.createdAt === 'number'
            ? report.createdAt
            : Date.parse(report.createdAt);
          return isFinite(createdAt) && createdAt >= cutoff && createdAt <= Date.now();
        }).length;
        count.textContent = String(total);
      }
    } catch (e) {
      BeSafe.util.notify('Report summaries could not be updated.', 'error');
    }
  }

  function switchTab(name) {
    try {
      if (PANEL_NAMES.indexOf(name) === -1) return false;
      PANEL_NAMES.forEach(function (panelName) {
        var panel = document.getElementById('panel-' + panelName);
        var button = document.querySelector('[data-tab="' + panelName + '"]');
        var active = panelName === name;
        if (panel) {
          panel.classList.toggle('is-active', active);
          panel.hidden = !active;
        }
        if (button) {
          button.classList.toggle('is-active', active);
          if (active) button.setAttribute('aria-current', 'page');
          else button.removeAttribute('aria-current');
        }
      });
      if (name === 'home' && window.MapView && typeof window.MapView.refreshSize === 'function') {
        window.MapView.refreshSize();
      }
      return true;
    } catch (e) {
      BeSafe.util.notify('The selected screen could not be opened.', 'error');
      return false;
    }
  }

  function wireTabs() {
    try {
      Array.prototype.forEach.call(document.querySelectorAll('[data-tab]'), function (button) {
        button.addEventListener('click', function () {
          switchTab(button.getAttribute('data-tab'));
        });
      });
    } catch (e) {
      BeSafe.util.notify('The tab navigation could not start.', 'error');
    }
  }

  function wireProfile() {
    try {
      var button = document.getElementById('btn-profile');
      var panel = document.getElementById('profile-panel');
      if (!button || !panel) return;
      button.addEventListener('click', function () {
        var open = panel.hidden;
        panel.hidden = !open;
        button.setAttribute('aria-expanded', String(open));
      });
      document.addEventListener('click', function (event) {
        try {
          if (panel.hidden || panel.contains(event.target) || button.contains(event.target)) return;
          panel.hidden = true;
          button.setAttribute('aria-expanded', 'false');
        } catch (e) {
          BeSafe.util.notify('The profile panel could not be closed.', 'error');
        }
      });
      document.addEventListener('keydown', function (event) {
        try {
          if (event.key === 'Escape' && !panel.hidden) {
            panel.hidden = true;
            button.setAttribute('aria-expanded', 'false');
            button.focus();
          }
        } catch (e) {
          BeSafe.util.notify('The profile panel could not be closed.', 'error');
        }
      });
    } catch (e) {
      BeSafe.util.notify('The profile button could not be connected.', 'error');
    }
  }

  function wireHelplines() {
    try {
      var lines = window.CONFIG && window.CONFIG.helplines
        ? window.CONFIG.helplines
        : { emergency: '112', womenHelpline: '181' };
      var emergency = document.getElementById('btn-112');
      var women = document.getElementById('btn-181');
      if (emergency) {
        emergency.href = 'tel:' + lines.emergency;
        emergency.textContent = 'Call ' + lines.emergency;
      }
      if (women) {
        women.href = 'tel:' + lines.womenHelpline;
        women.textContent = 'Call ' + lines.womenHelpline;
      }
    } catch (e) {
      BeSafe.util.notify('Helpline buttons could not be updated.', 'error');
    }
  }

  function wireReportSummaryRefresh() {
    try {
      var form = document.getElementById('form-report');
      if (form) {
        form.addEventListener('submit', function () {
          window.setTimeout(refreshReportSummaries, 0);
        });
      }
      if (window.Reports && typeof window.Reports.refresh === 'function') {
        var originalRefresh = window.Reports.refresh;
        window.Reports.refresh = function () {
          try {
            var result = originalRefresh.apply(window.Reports, arguments);
            refreshReportSummaries();
            return result;
          } catch (e) {
            throw new Error('Reports could not be refreshed.');
          }
        };
      }
      if (window.Reports && typeof window.Reports.remove === 'function') {
        var originalRemove = window.Reports.remove;
        window.Reports.remove = function () {
          try {
            var result = originalRemove.apply(window.Reports, arguments);
            refreshReportSummaries();
            return result;
          } catch (e) {
            throw new Error('The report could not be removed.');
          }
        };
      }
      if (window.MapView && typeof window.MapView.renderReports === 'function') {
        var originalMapRender = window.MapView.renderReports;
        window.MapView.renderReports = function (reports, types, onRemove) {
          try {
            return originalMapRender.call(window.MapView, reports, types, function (id) {
              try {
                if (typeof onRemove === 'function') onRemove(id);
                refreshReportSummaries();
              } catch (e) {
                BeSafe.util.notify('The report summary could not be refreshed.', 'error');
              }
            });
          } catch (e) {
            throw new Error('Report map pins could not be updated.');
          }
        };
      }
    } catch (e) {
      BeSafe.util.notify('Report summary updates could not start.', 'error');
    }
  }

  function updateNetworkStatus() {
    try {
      var offline = !navigator.onLine;
      var banner = document.getElementById('status');
      if (!offline && banner && banner.textContent === 'You are offline.') banner.hidden = true;
      if (offline) BeSafe.util.notify('You are offline.', 'error');
    } catch (e) {
      BeSafe.util.notify('Network status could not be checked.', 'error');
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
      installGlobals();
      installReportAliases();
      installSeedAdapter();
      wireTabs();
      wireProfile();
      wireHelplines();

      var city = window.CONFIG && window.CONFIG.city
        ? window.CONFIG.city
        : { lat: 18.5089, lng: 73.9260, zoom: 14 };
      if (window.MapView && typeof window.MapView.init === 'function') {
        window.MapView.init(city);
      }

      if (window.Auth && typeof window.Auth.init === 'function') window.Auth.init();
      if (window.Contacts && typeof window.Contacts.init === 'function') window.Contacts.init();
      if (window.Reports && typeof window.Reports.init === 'function') window.Reports.init();
      if (window.SOS && typeof window.SOS.init === 'function') window.SOS.init();
      if (window.Share && typeof window.Share.init === 'function') window.Share.init();

      wireReportSummaryRefresh();
      refreshReportSummaries();
      if (window.Live && typeof window.Live.openFromUrl === 'function') {
        window.Live.openFromUrl();
      }
      if (window.MapView && typeof window.MapView.refreshSize === 'function') {
        window.MapView.refreshSize();
      }

      window.addEventListener('online', updateNetworkStatus);
      window.addEventListener('offline', updateNetworkStatus);
      updateNetworkStatus();
      registerServiceWorker();
    } catch (e) {
      BeSafe.util.notify(e.message || 'The app could not start completely. Reload the page to try again.', 'error');
    }
  }

  window.App = {
    init: init,
    switchTab: switchTab,
    refreshReportSummaries: refreshReportSummaries
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
