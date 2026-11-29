/*
 * BeSafe - map.js
 * Leaflet map centered on CONFIG.city with report pins colored by type.
 */
var MapView = (function () {
  'use strict';

  var BeSafe = (window.BeSafe = window.BeSafe || {});
  var TYPE_META = {
    lighting: { label: 'Lighting', color: '#F9A825' },
    harassment: { label: 'Harassment', color: '#C62828' },
    broken_footpath: { label: 'Broken footpath', color: '#6D4C41' },
    footpath: { label: 'Broken footpath', color: '#6D4C41' },
    other: { label: 'Other', color: '#5F6B7A' }
  };

  var map = null;
  var reportLayer = null;
  var pickMarker = null;
  var userMarker = null;
  var userAccuracy = null;
  var liveMarker = null;
  var pickHandler = null;
  var emergencyDestinationLayer = null;
  var emergencyRouteLayer = null;

  function cityConfig() {
    var cfg = typeof window.CONFIG === 'object' && window.CONFIG && window.CONFIG.city
      ? window.CONFIG.city
      : null;
    if (cfg && typeof cfg.lat === 'number' && typeof cfg.lng === 'number') {
      return { lat: cfg.lat, lng: cfg.lng, zoom: cfg.zoom || 14 };
    }
    return { lat: 18.5089, lng: 73.9260, zoom: 14 };
  }

  function isAvailable() {
    return typeof window.L !== 'undefined' && typeof window.L.map === 'function';
  }

  function isReady() {
    return map !== null;
  }

  function showFallback(message) {
    var box = document.getElementById('map-fallback');
    var el = document.getElementById('map');
    if (box) {
      box.textContent = message;
      box.hidden = false;
    }
    if (el) el.hidden = true;
  }

  function init(center) {
    try {
      if (map) {
        if (center && typeof center.lat === 'number' && typeof center.lng === 'number') {
          map.setView([center.lat, center.lng], center.zoom || map.getZoom());
        }
        return true;
      }
      if (!isAvailable()) {
        showFallback('The map could not load. Check your internet connection.');
        return false;
      }

      var city = cityConfig();
      var startLat = center && typeof center.lat === 'number' ? center.lat : city.lat;
      var startLng = center && typeof center.lng === 'number' ? center.lng : city.lng;
      var startZoom = center && typeof center.zoom === 'number' ? center.zoom : city.zoom;

      map = window.L.map('map', { zoomControl: true }).setView([startLat, startLng], startZoom);
      window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors'
      }).addTo(map);

      reportLayer = window.L.layerGroup().addTo(map);
      emergencyDestinationLayer = window.L.layerGroup().addTo(map);
      emergencyRouteLayer = window.L.layerGroup().addTo(map);
      map.on('click', onMapClick);
      return true;
    } catch (e) {
      map = null;
      showFallback('The map could not start.');
      return false;
    }
  }

  function onMapClick(event) {
    if (!pickHandler) return;
    var handler = pickHandler;
    setPickMode(false);
    handler({ lat: event.latlng.lat, lng: event.latlng.lng, accuracy: 0, time: Date.now() });
  }

  function setPickMode(on, handler) {
    pickHandler = on ? handler : null;
    var el = document.getElementById('map');
    if (el) el.classList.toggle('is-picking', Boolean(on));
  }

  function isPicking() {
    return pickHandler !== null;
  }

  function formatReportAge(createdAt) {
    var ts = typeof createdAt === 'number' ? createdAt : Date.parse(createdAt);
    if (!ts || isNaN(ts)) return '';
    if (BeSafe.util && typeof BeSafe.util.formatAge === 'function') {
      return 'Reported ' + BeSafe.util.formatAge(ts).toLowerCase();
    }
    return '';
  }

  function appendPopupParagraph(box, className, text) {
    var p = document.createElement('p');
    p.className = className;
    p.textContent = text;
    box.appendChild(p);
  }

  function buildPopup(report, typeInfo, onRemove) {
    var box = document.createElement('div');
    box.className = 'popup';

    if (report.demo || report.label === 'DEMO') {
      var badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = report.label || 'DEMO';
      box.appendChild(badge);
    }

    appendPopupParagraph(box, 'popup-title', typeInfo.label);
    if (report.note) appendPopupParagraph(box, 'popup-note', report.note);

    var ageText = formatReportAge(report.createdAt);
    if (ageText) appendPopupParagraph(box, 'popup-meta', ageText);

    if (!report.demo && report.label !== 'DEMO' && onRemove && report.id) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn--secondary btn--block';
      btn.textContent = 'Remove report';
      btn.addEventListener('click', function () { onRemove(report.id); });
      box.appendChild(btn);
    }
    return box;
  }

  function renderReports(reports, types, onRemove) {
    if (!map || !reportLayer || !Array.isArray(reports)) return;
    reportLayer.clearLayers();

    reports.forEach(function (r) {
      if (!r || typeof r.lat !== 'number' || typeof r.lng !== 'number') return;
      var meta = TYPE_META[r.type] || TYPE_META.other;
      var custom = types && types[r.type];
      var info = { label: (custom && custom.label) || meta.label, color: meta.color };
      var isDemo = Boolean(r.demo || r.label === 'DEMO');

      window.L.circleMarker([r.lat, r.lng], {
        radius: 9,
        color: isDemo ? '#1A1A1A' : '#FFFFFF',
        weight: 2,
        dashArray: isDemo ? '3 3' : null,
        fillColor: info.color,
        fillOpacity: 0.9
      })
        .bindPopup(buildPopup(r, info, onRemove))
        .addTo(reportLayer);
    });
  }

  function showPicked(pos) {
    if (!map || !pos) return;
    if (pickMarker) map.removeLayer(pickMarker);
    pickMarker = window.L.circleMarker([pos.lat, pos.lng], {
      radius: 10,
      color: '#0B3D91',
      weight: 3,
      fillColor: '#FFFFFF',
      fillOpacity: 1
    }).addTo(map);
    map.panTo([pos.lat, pos.lng]);
  }

  function clearPicked() {
    if (map && pickMarker) map.removeLayer(pickMarker);
    pickMarker = null;
  }

  function showUser(pos) {
    if (!map || !pos) return;
    if (userMarker) map.removeLayer(userMarker);
    if (userAccuracy) map.removeLayer(userAccuracy);
    if (pos.accuracy && pos.accuracy < 2000) {
      userAccuracy = window.L.circle([pos.lat, pos.lng], {
        radius: pos.accuracy,
        color: '#0B3D91',
        weight: 1,
        fillOpacity: 0.08
      }).addTo(map);
    }
    userMarker = window.L.circleMarker([pos.lat, pos.lng], {
      radius: 8,
      color: '#FFFFFF',
      weight: 3,
      fillColor: '#0B3D91',
      fillOpacity: 1
    }).bindPopup('You are here').addTo(map);
    map.setView([pos.lat, pos.lng], Math.max(map.getZoom(), 15));
  }

  function addPin(pos) {
    try {
      if (!map || !pos || typeof pos.lat !== 'number' || typeof pos.lng !== 'number') return false;
      if (liveMarker) map.removeLayer(liveMarker);
      liveMarker = window.L.circleMarker([pos.lat, pos.lng], {
        radius: 9,
        color: '#FFFFFF',
        weight: 3,
        fillColor: '#0B3D91',
        fillOpacity: 1
      }).bindPopup('Live location').addTo(map);
      map.setView([pos.lat, pos.lng], Math.max(map.getZoom(), 15));
      return true;
    } catch (e) {
      throw new Error('The live location pin could not be added to the map.');
    }
  }

  function focusOn(lat, lng) {
    if (!map) return;
    map.setView([lat, lng], Math.max(map.getZoom(), 16));
    reportLayer.eachLayer(function (layer) {
      var ll = layer.getLatLng();
      if (Math.abs(ll.lat - lat) < 1e-7 && Math.abs(ll.lng - lng) < 1e-7) layer.openPopup();
    });
  }

  function showEmergencyDestinations(destinations, selectedId) {
    if (!map || !emergencyDestinationLayer) return;
    emergencyDestinationLayer.clearLayers();
    (Array.isArray(destinations) ? destinations : []).forEach(function (destination) {
      if (!destination || typeof destination.lat !== 'number' ||
          typeof destination.lng !== 'number') return;
      var selected = destination.id === selectedId;
      var popup = document.createElement('div');
      var title = document.createElement('strong');
      title.textContent = destination.name || 'Emergency facility';
      popup.appendChild(title);
      var source = document.createElement('p');
      source.textContent = 'OpenStreetMap listing; not independently verified.';
      popup.appendChild(source);
      window.L.circleMarker([destination.lat, destination.lng], {
        radius: selected ? 9 : 7,
        color: '#FFFFFF',
        weight: 2,
        fillColor: selected ? '#0B3D91' : '#C62828',
        fillOpacity: 0.95
      }).bindPopup(popup).addTo(emergencyDestinationLayer);
    });
  }

  function showEmergencyRoute(route, destination) {
    if (!map || !emergencyRouteLayer) return;
    emergencyRouteLayer.clearLayers();
    if (!route || !Array.isArray(route.coords) || route.coords.length < 2) return;
    var line = window.L.polyline(route.coords, {
      color: '#0B3D91',
      weight: 6,
      opacity: 0.9
    }).addTo(emergencyRouteLayer);
    if (destination && typeof destination.lat === 'number' &&
        typeof destination.lng === 'number') {
      var popup = document.createElement('div');
      var title = document.createElement('strong');
      title.textContent = destination.name || 'Emergency facility';
      popup.appendChild(title);
      var status = document.createElement('p');
      status.textContent = 'Route is unverified. Confirm the destination before travelling.';
      popup.appendChild(status);
      window.L.circleMarker([destination.lat, destination.lng], {
        radius: 9,
        color: '#FFFFFF',
        weight: 3,
        fillColor: '#0B3D91',
        fillOpacity: 1
      }).bindPopup(popup).addTo(emergencyRouteLayer);
    }
    map.fitBounds(line.getBounds(), { padding: [28, 28], maxZoom: 16 });
  }

  function clearEmergencyRoute() {
    if (emergencyRouteLayer) emergencyRouteLayer.clearLayers();
    if (emergencyDestinationLayer) emergencyDestinationLayer.clearLayers();
  }

  function refreshSize() {
    if (!map) return;
    window.setTimeout(function () {
      if (map) map.invalidateSize();
    }, 180);
  }

  var api = {
    TYPE_COLORS: {
      lighting: TYPE_META.lighting.color,
      harassment: TYPE_META.harassment.color,
      broken_footpath: TYPE_META.broken_footpath.color,
      other: TYPE_META.other.color
    },
    init: init,
    isReady: isReady,
    isAvailable: isAvailable,
    setPickMode: setPickMode,
    isPicking: isPicking,
    renderReports: renderReports,
    showPicked: showPicked,
    clearPicked: clearPicked,
    showUser: showUser,
    addPin: addPin,
    focusOn: focusOn,
    showEmergencyDestinations: showEmergencyDestinations,
    showEmergencyRoute: showEmergencyRoute,
    clearEmergencyRoute: clearEmergencyRoute,
    refreshSize: refreshSize
  };

  BeSafe.map = api;
  return api;
})();
