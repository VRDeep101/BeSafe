/*
 * BeSafe - map.js
 * Leaflet map with OpenStreetMap tiles, report pins, location picking,
 * and the user's position. The map is created the first time the Map
 * screen opens, because Leaflet needs a visible container.
 */
(function () {
  'use strict';

  var BeSafe = (window.BeSafe = window.BeSafe || {});
  var map = null;
  var reportLayer = null;
  var pickMarker = null;
  var userMarker = null;
  var userAccuracy = null;
  var pickHandler = null;

  function isAvailable() {
    try {
      return typeof window.L !== 'undefined' && typeof window.L.map === 'function';
    } catch (e) {
      return false;
    }
  }

  function isReady() {
    try {
      return map !== null;
    } catch (e) {
      return false;
    }
  }

  function showFallback(message) {
    try {
      var box = BeSafe.util.byId('map-fallback');
      box.textContent = message;
      box.hidden = false;
      BeSafe.util.byId('map').hidden = true;
    } catch (e) {
      BeSafe.util.notify(message, 'error');
    }
  }

  function init() {
    try {
      if (map) return true;
      if (!isAvailable()) {
        showFallback('The map could not load. Check your internet connection. You can still add reports with "Use my location".');
        return false;
      }
      var c = BeSafe.util.config();
      var center = Array.isArray(c.MAP_CENTER) ? c.MAP_CENTER : [28.6315, 77.2167];
      var last = BeSafe.loc.getLast();
      var start = last ? [last.lat, last.lng] : center;

      map = window.L.map('map', { zoomControl: true }).setView(start, c.MAP_ZOOM || 14);
      window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      }).addTo(map);

      reportLayer = window.L.layerGroup().addTo(map);
      map.on('click', onMapClick);
      return true;
    } catch (e) {
      map = null;
      showFallback('The map could not start. You can still add reports with "Use my location".');
      return false;
    }
  }

  function onMapClick(event) {
    try {
      if (!pickHandler) return;
      var handler = pickHandler;
      setPickMode(false);
      handler({ lat: event.latlng.lat, lng: event.latlng.lng, accuracy: 0, time: Date.now() });
    } catch (e) {
      BeSafe.util.notify('That point could not be selected. Try again.', 'error');
    }
  }

  function setPickMode(on, handler) {
    try {
      pickHandler = on ? handler : null;
      var el = BeSafe.util.byId('map');
      if (el) el.classList.toggle('is-picking', Boolean(on));
    } catch (e) {
      BeSafe.util.notify('Map selection could not be changed.', 'error');
    }
  }

  function isPicking() {
    try {
      return pickHandler !== null;
    } catch (e) {
      return false;
    }
  }

  function buildPopup(report, typeInfo, onRemove) {
    try {
      var box = document.createElement('div');
      box.className = 'popup';
      if (report.demo) {
        var badge = document.createElement('span');
        badge.className = 'badge';
        badge.textContent = report.label || 'DEMO';
        box.appendChild(badge);
      }
      var title = document.createElement('p');
      title.className = 'popup-title';
      title.textContent = typeInfo.label;
      box.appendChild(title);
      if (report.note) {
        var note = document.createElement('p');
        note.className = 'popup-note';
        note.textContent = report.note;
        box.appendChild(note);
      }
      var age = document.createElement('p');
      age.className = 'popup-meta';
      age.textContent = 'Reported ' + BeSafe.util.formatAge(report.createdAt).toLowerCase();
      box.appendChild(age);
      if (!report.demo && onRemove) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn--secondary btn--block';
        btn.textContent = 'Remove report';
        btn.addEventListener('click', function () { onRemove(report.id); });
        box.appendChild(btn);
      }
      return box;
    } catch (e) {
      var fallback = document.createElement('p');
      fallback.textContent = 'Report details could not be shown.';
      return fallback;
    }
  }

  function renderReports(reports, types, onRemove) {
    try {
      if (!map || !reportLayer) return;
      reportLayer.clearLayers();
      reports.forEach(function (r) {
        var info = types[r.type] || types.other;
        window.L.circleMarker([r.lat, r.lng], {
          radius: 9,
          color: r.demo ? '#1A1A1A' : '#FFFFFF',
          weight: 2,
          dashArray: r.demo ? '3 3' : null,
          fillColor: info.color,
          fillOpacity: 0.9
        })
          .bindPopup(buildPopup(r, info, onRemove))
          .addTo(reportLayer);
      });
    } catch (e) {
      BeSafe.util.notify('Report pins could not be shown on the map.', 'error');
    }
  }

  function showPicked(pos) {
    try {
      if (!map) return;
      if (pickMarker) map.removeLayer(pickMarker);
      pickMarker = window.L.circleMarker([pos.lat, pos.lng], {
        radius: 10,
        color: '#0B3D91',
        weight: 3,
        fillColor: '#FFFFFF',
        fillOpacity: 1
      }).addTo(map);
      map.panTo([pos.lat, pos.lng]);
    } catch (e) {
      BeSafe.util.notify('The selected point could not be shown on the map.', 'error');
    }
  }

  function clearPicked() {
    try {
      if (map && pickMarker) map.removeLayer(pickMarker);
      pickMarker = null;
    } catch (e) {
      /* Marker cleanup is cosmetic. */
    }
  }

  function showUser(pos) {
    try {
      if (!map) return;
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
    } catch (e) {
      BeSafe.util.notify('Your position could not be shown on the map.', 'error');
    }
  }

  function focusOn(lat, lng) {
    try {
      if (!map) return;
      map.setView([lat, lng], Math.max(map.getZoom(), 16));
      reportLayer.eachLayer(function (layer) {
        var ll = layer.getLatLng();
        if (Math.abs(ll.lat - lat) < 1e-7 && Math.abs(ll.lng - lng) < 1e-7) layer.openPopup();
      });
    } catch (e) {
      BeSafe.util.notify('That report could not be shown on the map.', 'error');
    }
  }

  function refreshSize() {
    try {
      if (!map) return;
      window.setTimeout(function () {
        try {
          map.invalidateSize();
        } catch (err) {
          /* Resize is cosmetic. */
        }
      }, 220);
    } catch (e) {
      /* Resize is cosmetic. */
    }
  }

  BeSafe.map = {
    init: init,
    isReady: isReady,
    isAvailable: isAvailable,
    setPickMode: setPickMode,
    isPicking: isPicking,
    renderReports: renderReports,
    showPicked: showPicked,
    clearPicked: clearPicked,
    showUser: showUser,
    focusOn: focusOn,
    refreshSize: refreshSize
  };
})();
