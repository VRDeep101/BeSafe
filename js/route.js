/*
 * BeSafe - route.js
 * Requests a driving route from the OSRM public demo service.
 */
(function () {
  'use strict';

  var ROUTE_TIMEOUT_MS = 8000;

  function validCoordinate(lat, lng) {
    try {
      return typeof lat === 'number' && typeof lng === 'number' &&
        isFinite(lat) && isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
    } catch (e) {
      return false;
    }
  }

  function haversine(fromLat, fromLng, toLat, toLng) {
    try {
      if (!validCoordinate(fromLat, fromLng) || !validCoordinate(toLat, toLng)) {
        throw new Error('Valid coordinates are required to calculate distance.');
      }
      var radians = Math.PI / 180;
      var latitudeDelta = (toLat - fromLat) * radians;
      var longitudeDelta = (toLng - fromLng) * radians;
      var firstLatitude = fromLat * radians;
      var secondLatitude = toLat * radians;
      var a = Math.sin(latitudeDelta / 2) * Math.sin(latitudeDelta / 2) +
        Math.cos(firstLatitude) * Math.cos(secondLatitude) *
        Math.sin(longitudeDelta / 2) * Math.sin(longitudeDelta / 2);
      var distance = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      return Number(distance.toFixed(1));
    } catch (e) {
      throw new Error(e.message || 'Straight-line distance could not be calculated.');
    }
  }

  async function fetchRoute(fromLat, fromLng, toLat, toLng) {
    var timeoutId = null;
    var controller = null;
    try {
      if (!validCoordinate(fromLat, fromLng) || !validCoordinate(toLat, toLng)) {
        throw new Error('Valid start and destination coordinates are required.');
      }
      if (typeof window.fetch !== 'function') {
        throw new Error('Route service is unavailable in this browser.');
      }
      if (typeof window.AbortController === 'function') {
        controller = new window.AbortController();
      }
      var url = 'https://router.project-osrm.org/route/v1/driving/' +
        fromLng + ',' + fromLat + ';' + toLng + ',' + toLat +
        '?overview=full&geometries=geojson';
      var requestOptions = controller ? { signal: controller.signal } : {};
      var operation = window.fetch(url, requestOptions).then(async function (response) {
        if (!response.ok) throw new Error('Route service returned an error.');
        var result = await response.json();
        if (!result || result.code !== 'Ok' || !result.routes || !result.routes.length) {
          throw new Error('A driving route could not be found.');
        }
        var route = result.routes[0];
        var sourceCoordinates = route.geometry && route.geometry.coordinates;
        if (!Array.isArray(sourceCoordinates) || sourceCoordinates.length < 2) {
          throw new Error('The route did not include map coordinates.');
        }
        var coordinates = sourceCoordinates.map(function (coordinate) {
          if (!Array.isArray(coordinate) || coordinate.length < 2 ||
              typeof coordinate[0] !== 'number' || typeof coordinate[1] !== 'number') {
            throw new Error('The route returned invalid map coordinates.');
          }
          return [coordinate[1], coordinate[0]];
        });
        return {
          distanceKm: Number((route.distance / 1000).toFixed(1)),
          durationMin: Math.max(1, Math.round(route.duration / 60)),
          coords: coordinates
        };
      });
      return await Promise.race([
        operation,
        new Promise(function (_, reject) {
          timeoutId = window.setTimeout(function () {
            if (controller) controller.abort();
            reject(new Error('Route request timed out.'));
          }, ROUTE_TIMEOUT_MS);
        })
      ]);
    } catch (e) {
      throw new Error(e.message || 'Route is not available right now.');
    } finally {
      try {
        if (timeoutId) window.clearTimeout(timeoutId);
      } catch (e) {
        timeoutId = null;
      }
    }
  }

  window.Route = {
    fetch: fetchRoute,
    haversine: haversine
  };
})();
