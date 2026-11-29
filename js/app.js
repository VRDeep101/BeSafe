/*
 * BeSafe - app.js
 * Initializes modules, navigation, viewer-specific routes, and offline UI.
 */
(function () {
  'use strict';

  var BeSafe = (window.BeSafe = window.BeSafe || {});
  var PANEL_NAMES = ['home', 'contacts', 'share', 'reports', 'settings', 'profile'];
  var REPORT_TYPES = [
    { key: 'lighting', label: 'Poor lighting' },
    { key: 'harassment', label: 'Harassment' },
    { key: 'footpath', label: 'Broken footpath' },
    { key: 'other', label: 'Other' }
  ];
  var SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
  var leafletMap = null;
  var routeLayer = null;
  var viewerPosition = null;
  var trackedPosition = null;
  var lastRouteAt = 0;
  var routePending = false;
  var routeRequestId = 0;
  var routeRefreshTimer = null;
  var initialized = false;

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

  function switchPanel(name) {
    try {
      if (PANEL_NAMES.indexOf(name) === -1) return false;
      PANEL_NAMES.forEach(function (panelName) {
        var panel = document.getElementById('panel-' + panelName);
        var button = document.querySelectorAll('[data-tab="' + panelName + '"]');
        var active = panelName === name;
        if (panel) {
          panel.classList.toggle('is-active', active);
          panel.hidden = !active;
        }
        Array.prototype.forEach.call(button, function (control) {
          control.classList.toggle('is-active', active);
          if (active) control.setAttribute('aria-current', 'page');
          else control.removeAttribute('aria-current');
        });
      });
      if (name === 'home' && window.MapView && typeof window.MapView.refreshSize === 'function') {
        window.MapView.refreshSize();
      }
      closeMenu();
      return true;
    } catch (e) {
      BeSafe.util.notify('The selected screen could not be opened.', 'error');
      return false;
    }
  }

  function closeMenu() {
    try {
      var panel = document.getElementById('side-panel');
      var button = document.getElementById('btn-menu');
      if (panel) panel.classList.remove('is-open');
      if (button) button.setAttribute('aria-expanded', 'false');
    } catch (e) {
      BeSafe.util.notify('The menu could not be closed.', 'error');
    }
  }

  function wireNavigation() {
    try {
      Array.prototype.forEach.call(document.querySelectorAll('[data-tab]'), function (button) {
        button.addEventListener('click', function () {
          switchPanel(button.getAttribute('data-tab'));
        });
      });
      var menuButton = document.getElementById('btn-menu');
      if (menuButton) {
        menuButton.addEventListener('click', function () {
          var panel = document.getElementById('side-panel');
          var open = panel && !panel.classList.contains('is-open');
          if (panel) panel.classList.toggle('is-open', Boolean(open));
          menuButton.setAttribute('aria-expanded', String(Boolean(open)));
        });
      }
      document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') closeMenu();
      });
      window.addEventListener('resize', function () {
        try {
          if (window.innerWidth > 900) closeMenu();
        } catch (e) {
          closeMenu();
        }
      });
    } catch (e) {
      BeSafe.util.notify('The main navigation could not start.', 'error');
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

  function installMapCapture() {
    try {
      if (!window.L || typeof window.L.map !== 'function' || window.L.map.__beSafeCapture) return;
      var original = window.L.map;
      var wrapped = function () {
        try {
          leafletMap = original.apply(this, arguments);
          return leafletMap;
        } catch (e) {
          throw new Error('The map could not be opened.');
        }
      };
      wrapped.__beSafeCapture = true;
      window.L.map = wrapped;
    } catch (e) {
      BeSafe.util.notify('Route display could not connect to the map.', 'error');
    }
  }

  function setRouteMessage(text) {
    try {
      var info = document.getElementById('track-route-info');
      if (info) info.textContent = text;
    } catch (e) {
      BeSafe.util.notify('Route information could not be displayed.', 'error');
    }
  }

  function setRouteLink(from, to) {
    try {
      var link = document.getElementById('track-viewer-link');
      if (!link || !from || !to) return;
      link.href = 'https://www.google.com/maps/dir/?api=1&origin=' +
        encodeURIComponent(from.lat + ',' + from.lng) + '&destination=' +
        encodeURIComponent(to.lat + ',' + to.lng);
      link.hidden = false;
    } catch (e) {
      throw new Error('The Google Maps route link could not be created.');
    }
  }

  function drawRoute(coords) {
    try {
      if (!leafletMap || !window.L || typeof window.L.polyline !== 'function') return;
      if (routeLayer) leafletMap.removeLayer(routeLayer);
      routeLayer = window.L.polyline(coords, {
        color: '#0B3D91',
        weight: 5,
        opacity: 0.8
      }).addTo(leafletMap);
    } catch (e) {
      throw new Error('The route could not be drawn on the map.');
    }
  }

  function showStraightLineFallback(from, to) {
    try {
      if (from && to && window.Route && typeof window.Route.haversine === 'function') {
        var distance = window.Route.haversine(from.lat, from.lng, to.lat, to.lng);
        setRouteMessage('About ' + distance + ' km away. Route not available right now.');
      } else {
        setRouteMessage('Route not available right now.');
      }
    } catch (e) {
      setRouteMessage('Route not available right now.');
    }
  }

  function updateTrackRoute(force) {
    try {
      if (!trackedPosition) return;
      var viewer = viewerPosition || (window.Permissions &&
        typeof window.Permissions.getLastLocation === 'function'
        ? window.Permissions.getLastLocation()
        : null);
      if (!viewer) {
        setRouteMessage('Route not available right now.');
        return;
      }
      setRouteLink(viewer, trackedPosition);
      if (!force && Date.now() - lastRouteAt < 30000) return;
      if (routePending) return;
      if (!navigator.onLine) {
        showStraightLineFallback(viewer, trackedPosition);
        return;
      }
      if (!window.Route || typeof window.Route.fetch !== 'function') {
        showStraightLineFallback(viewer, trackedPosition);
        return;
      }

      routePending = true;
      lastRouteAt = Date.now();
      var requestId = ++routeRequestId;
      var target = { lat: trackedPosition.lat, lng: trackedPosition.lng };
      var origin = { lat: viewer.lat, lng: viewer.lng };
      window.Route.fetch(origin.lat, origin.lng, target.lat, target.lng).then(function (route) {
        try {
          if (requestId !== routeRequestId) return;
          drawRoute(route.coords);
          setRouteMessage('About ' + route.distanceKm + ' km, ' + route.durationMin +
            ' min by car from you. Updated just now.');
        } catch (e) {
          showStraightLineFallback(origin, target);
        }
      }).catch(function () {
        try {
          if (requestId === routeRequestId) showStraightLineFallback(origin, target);
        } catch (e) {
          setRouteMessage('Route not available right now.');
        }
      }).finally(function () {
        routePending = false;
        if (requestId !== routeRequestId) updateTrackRoute(false);
      });
    } catch (e) {
      routePending = false;
      setRouteMessage('Route not available right now.');
    }
  }

  function startRouteRefresh() {
    try {
      if (routeRefreshTimer) return;
      routeRefreshTimer = window.setInterval(function () {
        try {
          updateTrackRoute(false);
        } catch (e) {
          setRouteMessage('Route not available right now.');
        }
      }, 30000);
    } catch (e) {
      throw new Error('Route refresh could not start.');
    }
  }

  function onViewerLocation(position) {
    try {
      viewerPosition = position || null;
      if (viewerPosition && window.MapView && typeof window.MapView.showUser === 'function') {
        window.MapView.showUser(viewerPosition);
      }
      var lastKnown = document.getElementById('offline-last-location');
      if (lastKnown) lastKnown.hidden = true;
      updateTrackRoute(false);
    } catch (e) {
      BeSafe.util.notify('Your location could not be shown on the map.', 'error');
    }
  }

  function onTrackedPosition(position) {
    try {
      var previous = trackedPosition;
      trackedPosition = position && position.active ? position : null;
      if (previous && trackedPosition &&
          (previous.lat !== trackedPosition.lat || previous.lng !== trackedPosition.lng)) {
        routeRequestId += 1;
      }
      if (!trackedPosition) {
        routeRequestId += 1;
        routePending = false;
        if (routeRefreshTimer) window.clearInterval(routeRefreshTimer);
        routeRefreshTimer = null;
        setRouteMessage('Live tracking is off');
        var link = document.getElementById('track-viewer-link');
        if (link) link.hidden = true;
        if (routeLayer && leafletMap) {
          leafletMap.removeLayer(routeLayer);
          routeLayer = null;
        }
        return;
      }
      updateTrackRoute(false);
      startRouteRefresh();
    } catch (e) {
      setRouteMessage('Route not available right now.');
    }
  }

  function showLastKnownLocation() {
    try {
      if (navigator.onLine || !window.Permissions ||
          typeof window.Permissions.getLastLocation !== 'function') return;
      var last = window.Permissions.getLastLocation();
      if (!last) return;
      viewerPosition = last;
      if (window.MapView && typeof window.MapView.showUser === 'function') {
        window.MapView.showUser(last);
      }
      var label = document.getElementById('offline-last-location');
      if (label) {
        label.hidden = false;
        label.textContent = 'Last known location';
      }
    } catch (e) {
      BeSafe.util.notify('The last known location could not be shown.', 'error');
    }
  }

  function updateOfflineSettings() {
    try {
      var status = document.getElementById('settings-online');
      if (status) status.textContent = navigator.onLine ? 'Online' : 'Offline';
      showLastKnownLocation();
    } catch (e) {
      BeSafe.util.notify('Network settings could not be updated.', 'error');
    }
  }

  function wireReportSummaryRefresh() {
    try {
      var form = document.getElementById('form-report');
      if (form) form.addEventListener('submit', function () {
        window.setTimeout(refreshReportSummaries, 0);
      });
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
    } catch (e) {
      BeSafe.util.notify('Report summary updates could not start.', 'error');
    }
  }

  async function deleteCloudData() {
    try {
      var user = window.Auth && window.Auth.currentUser;
      if (!user) throw new Error('Sign in before deleting cloud data.');
      if (!window.firebase || typeof window.firebase.firestore !== 'function') {
        throw new Error('Cloud storage is not available.');
      }
      var collection = window.firebase.firestore().collection('users').doc(user.uid).collection('contacts');
      var snapshot = await collection.get();
      var batch = window.firebase.firestore().batch();
      snapshot.docs.forEach(function (documentSnapshot) {
        batch.delete(documentSnapshot.ref);
      });
      await batch.commit();
      var status = document.getElementById('auth-status');
      if (status) status.textContent = 'Your cloud contacts were deleted.';
      if (window.Contacts && typeof window.Contacts.render === 'function') {
        await window.Contacts.render();
      }
    } catch (e) {
      var errorStatus = document.getElementById('auth-status');
      if (errorStatus) errorStatus.textContent = e.message || 'Cloud data could not be deleted.';
    }
  }

  function wireProfileActions() {
    try {
      var guest = document.getElementById('btn-guest');
      var deleteButton = document.getElementById('btn-delete-cloud-data');
      if (guest) guest.addEventListener('click', function () {
        switchPanel('home');
      });
      if (deleteButton) deleteButton.addEventListener('click', deleteCloudData);
      if (window.Auth && typeof window.Auth.onChange === 'function') {
        window.Auth.onChange(function (user) {
          try {
            var signedIn = Boolean(user && !user.isAnonymous);
            if (deleteButton) deleteButton.hidden = !signedIn;
            var title = document.getElementById('profile-title');
            if (title) title.textContent = signedIn ? 'Your account' : 'Sign in to BeSafe';
            if (guest) guest.hidden = signedIn;
          } catch (e) {
            BeSafe.util.notify('Profile actions could not be updated.', 'error');
          }
        });
      }
    } catch (e) {
      BeSafe.util.notify('Profile controls could not be connected.', 'error');
    }
  }

  function init() {
    if (initialized) return;
    initialized = true;
    try {
      installGlobals();
      installReportAliases();
      installSeedAdapter();
      wireNavigation();
      wireHelplines();
      wireProfileActions();
      var city = window.CONFIG && window.CONFIG.city
        ? window.CONFIG.city
        : { lat: 18.5089, lng: 73.9260, zoom: 14 };
      installMapCapture();
      if (window.MapView && typeof window.MapView.init === 'function') {
        window.MapView.init(city);
      }

      if (window.Auth && typeof window.Auth.init === 'function') window.Auth.init();
      if (BeSafe.emergency && typeof BeSafe.emergency.init === 'function') BeSafe.emergency.init();
      if (window.Contacts && typeof window.Contacts.init === 'function') window.Contacts.init();
      if (window.Reports && typeof window.Reports.init === 'function') window.Reports.init();
      if (window.SOS && typeof window.SOS.init === 'function') window.SOS.init();
      if (window.Share && typeof window.Share.init === 'function') window.Share.init();
      wireReportSummaryRefresh();
      refreshReportSummaries();

      var isTrack = Boolean(new URLSearchParams(window.location.search).get('track'));
      if (window.Offline && typeof window.Offline.init === 'function') window.Offline.init();
      if (window.Permissions && typeof window.Permissions.init === 'function') {
        window.Permissions.init(isTrack);
      }
      if (window.Live && typeof window.Live.openFromUrl === 'function') {
        window.Live.openFromUrl();
      }
      if (navigator.onLine === false) showLastKnownLocation();
      updateOfflineSettings();
      window.addEventListener('online', updateOfflineSettings);
      window.addEventListener('offline', updateOfflineSettings);

      var vibration = document.getElementById('toggle-vibrate');
      if (vibration) {
        vibration.checked = window.localStorage.getItem('sr_vibrate') === 'true';
        vibration.addEventListener('change', function () {
          try {
            window.localStorage.setItem('sr_vibrate', String(vibration.checked));
          } catch (e) {
            BeSafe.util.notify('The vibration setting could not be saved.', 'error');
          }
        });
      }
      var nameInput = document.getElementById('user-name');
      if (nameInput && window.Contacts && typeof window.Contacts.getUserName === 'function') {
        nameInput.value = window.Contacts.getUserName();
      }
      if (window.MapView && typeof window.MapView.refreshSize === 'function') {
        window.MapView.refreshSize();
      }
      if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
        navigator.serviceWorker.register('./service-worker.js').catch(function () {
          BeSafe.util.notify('Offline support could not be enabled.', 'error');
        });
      }
    } catch (e) {
      BeSafe.util.notify(e.message || 'The app could not start completely. Reload the page to try again.', 'error');
    }
  }

  window.App = {
    init: init,
    switchPanel: switchPanel,
    switchTab: switchPanel,
    onViewerLocation: onViewerLocation,
    onTrackedPosition: onTrackedPosition,
    refreshReportSummaries: refreshReportSummaries
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
