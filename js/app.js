/*
 * BeSafe - app.js
 * Initializes the map, wires the SOS hold buttons, profile toggle, and
 * helpline links. Leaves TODO placeholders for auth, Firebase, and alerts.
 */
(function () {
  'use strict';

  var HOLD_MS = 3000;
  var RING_RADIUS = 74;
  var RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
  var SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

  var ZONE_ORDER = [
    { key: 'lighting', label: 'Lighting' },
    { key: 'harassment', label: 'Harassment' },
    { key: 'broken_footpath', label: 'Broken footpath' },
    { key: 'other', label: 'Other' }
  ];

  function showStatus(message, kind) {
    var el = document.getElementById('status');
    if (!el) return;
    el.textContent = message;
    el.className = 'status status--' + (kind || 'info');
    el.hidden = false;
  }

  function handleSosComplete(resetUi) {
    // TODO: Collect geolocation, send EmailJS alerts, open SMS link, and log SOS event via Firebase.
    showStatus('Sending SOS alert. Alert delivery will be wired in the next step.', 'info');
    if (typeof resetUi === 'function') {
      window.setTimeout(resetUi, 1500);
    }
  }

  function createHoldUI(btn) {
    var ring = btn.querySelector('.sos-ring-progress');
    var sub = btn.querySelector('.sos-sub');
    if (ring) {
      ring.style.strokeDasharray = String(RING_CIRCUMFERENCE);
      ring.style.strokeDashoffset = String(RING_CIRCUMFERENCE);
    }
    return {
      setProgress: function (fraction) {
        if (!ring) return;
        var clamped = Math.min(1, Math.max(0, fraction));
        ring.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - clamped));
      },
      setLabel: function (text) {
        if (sub) sub.textContent = text;
      }
    };
  }

  function wireSosButton(buttonId, onComplete) {
    var btn = document.getElementById(buttonId);
    if (!btn) return;

    var ui = createHoldUI(btn);
    var holding = false;
    var sending = false;
    var holdStart = 0;
    var frameId = 0;

    function resetHold() {
      holding = false;
      sending = false;
      btn.classList.remove('is-holding');
      ui.setProgress(0);
      ui.setLabel('Hold 3 sec');
    }

    function cancelHold() {
      if (!holding) return;
      window.cancelAnimationFrame(frameId);
      resetHold();
    }

    function step(now) {
      if (!holding) return;
      var fraction = (now - holdStart) / HOLD_MS;
      ui.setProgress(fraction);
      if (fraction >= 1) {
        holding = false;
        sending = true;
        btn.classList.remove('is-holding');
        ui.setLabel('Sending...');
        onComplete(resetHold);
        return;
      }
      frameId = window.requestAnimationFrame(step);
    }

    function beginHold(event) {
      if (holding || sending) return;
      if (event && event.type === 'pointerdown') {
        if (event.button !== undefined && event.button !== 0) return;
        event.preventDefault();
        if (btn.setPointerCapture && event.pointerId !== undefined) {
          btn.setPointerCapture(event.pointerId);
        }
      }
      holding = true;
      holdStart = performance.now();
      btn.classList.add('is-holding');
      ui.setLabel('Keep holding');
      frameId = window.requestAnimationFrame(step);
    }

    btn.addEventListener('pointerdown', beginHold);
    btn.addEventListener('pointerup', cancelHold);
    btn.addEventListener('pointercancel', cancelHold);
    btn.addEventListener('lostpointercapture', cancelHold);
    btn.addEventListener('blur', cancelHold);
    btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    btn.addEventListener('keydown', function (e) {
      if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
        e.preventDefault();
        beginHold(e);
      }
    });
    btn.addEventListener('keyup', function (e) {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        cancelHold();
      }
    });
  }

  function wireProfileToggle() {
    var btn = document.getElementById('btn-profile');
    var panel = document.getElementById('profile-panel');
    if (!btn || !panel) return;

    btn.addEventListener('click', function () {
      var isHidden = panel.hidden;
      panel.hidden = !isHidden;
      btn.setAttribute('aria-expanded', String(isHidden));
    });

    // TODO: Wire #btn-signin to Firebase Authentication and update #profile-name when signed in.
  }

  function wireHelplines() {
    var helplines = typeof CONFIG === 'object' && CONFIG && CONFIG.helplines
      ? CONFIG.helplines
      : { emergency: '112', womenHelpline: '181' };

    var btn112 = document.getElementById('btn-112');
    var btn181 = document.getElementById('btn-181');
    if (btn112) {
      btn112.setAttribute('href', 'tel:' + helplines.emergency);
      btn112.textContent = 'Call ' + helplines.emergency;
    }
    if (btn181) {
      btn181.setAttribute('href', 'tel:' + helplines.womenHelpline);
      btn181.textContent = 'Call ' + helplines.womenHelpline;
    }
  }

  function renderAreaSummary(reports) {
    var list = document.getElementById('area-summary-list');
    if (!list) return;

    var cutoff = Date.now() - SEVEN_DAYS_MS;
    var counts = { lighting: 0, harassment: 0, broken_footpath: 0, other: 0 };

    (Array.isArray(reports) ? reports : []).forEach(function (r) {
      if (!r) return;
      var ts = typeof r.createdAt === 'number' ? r.createdAt : Date.parse(r.createdAt);
      if (ts && ts < cutoff) return;
      var key = counts.hasOwnProperty(r.type) ? r.type : 'other';
      counts[key] += 1;
    });

    list.textContent = '';
    ZONE_ORDER.forEach(function (zone) {
      var li = document.createElement('li');
      var dot = document.createElement('span');
      dot.className = 'dot dot--' + zone.key;
      dot.setAttribute('aria-hidden', 'true');

      var n = counts[zone.key];
      var text = document.createElement('span');
      text.textContent = zone.label + ': ' + n + (n === 1 ? ' report' : ' reports') + ' in last 7 days';

      li.appendChild(dot);
      li.appendChild(text);
      list.appendChild(li);
    });
  }

  function wireDeferredFeatures() {
    // TODO: Wire #form-contact and #list-contacts for emergency contact CRUD.
    // TODO: Wire #select-duration, #btn-share-start, #btn-share-stop, and #share-status for timed location sharing.
    // TODO: Wire #form-report, #select-report-type, and #report-note to save community reports to Firebase/localStorage.
    var contactForm = document.getElementById('form-contact');
    if (contactForm) {
      contactForm.addEventListener('submit', function (e) { e.preventDefault(); });
    }
    var reportForm = document.getElementById('form-report');
    if (reportForm) {
      reportForm.addEventListener('submit', function (e) { e.preventDefault(); });
    }
  }

  function updateNetworkBadge() {
    var badge = document.getElementById('net-status');
    if (badge) badge.hidden = navigator.onLine;
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (window.location.protocol === 'file:') return;
    navigator.serviceWorker.register('./service-worker.js').catch(function () {
      /* Service worker registration is optional. */
    });
  }

  function init() {
    // TODO: Initialize Firebase app using CONFIG.firebase before loading remote reports.
    var city = typeof CONFIG === 'object' && CONFIG && CONFIG.city
      ? CONFIG.city
      : { lat: 18.5089, lng: 73.9260, zoom: 14 };

    var reports = typeof Seed === 'object' && Seed && Array.isArray(Seed.reports)
      ? Seed.reports
      : [];

    if (typeof MapView !== 'undefined' && typeof MapView.init === 'function') {
      if (MapView.init(city)) {
        MapView.renderReports(reports);
        MapView.refreshSize();
      }
    }

    renderAreaSummary(reports);
    wireSosButton('btn-sos', handleSosComplete);
    wireSosButton('btn-sos-2', handleSosComplete);
    wireProfileToggle();
    wireHelplines();
    wireDeferredFeatures();

    window.addEventListener('online', updateNetworkBadge);
    window.addEventListener('offline', updateNetworkBadge);
    updateNetworkBadge();
    registerServiceWorker();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
