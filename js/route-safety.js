(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RouteSafety = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var HAZARD_WEIGHTS = {
    harassment: 4,
    lighting: 2,
    footpath: 2,
    broken_footpath: 2,
    other: 1
  };
  var HAZARD_RADIUS_METERS = 100;

  function distanceMeters(a, b) {
    var radians = Math.PI / 180;
    var lat1 = a[0] * radians;
    var lat2 = b[0] * radians;
    var dLat = (b[0] - a[0]) * radians;
    var dLng = (b[1] - a[1]) * radians;
    var value = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1) * Math.cos(lat2) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 6371000 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
  }

  function scoreRoute(route, reports, now) {
    var recentReports = Array.isArray(reports) ? reports : [];
    var coordinates = route && Array.isArray(route.coords) ? route.coords : [];
    var result = { hazardCount: 0, riskScore: 0, hazards: [] };
    if (coordinates.length < 2) return result;

    recentReports.forEach(function (report) {
      if (!report || report.demo || typeof report.lat !== 'number' ||
          typeof report.lng !== 'number') return;
      var createdAt = typeof report.createdAt === 'number' ? report.createdAt : Date.parse(report.createdAt);
      if (!isFinite(createdAt) || createdAt > now || now - createdAt > 7 * 24 * 60 * 60 * 1000) return;
      var nearest = Infinity;
      coordinates.forEach(function (point) {
        nearest = Math.min(nearest, distanceMeters(point, [report.lat, report.lng]));
      });
      if (nearest <= HAZARD_RADIUS_METERS) {
        var type = String(report.type || 'other');
        result.hazardCount += 1;
        result.riskScore += HAZARD_WEIGHTS[type] || HAZARD_WEIGHTS.other;
        result.hazards.push({ type: type, distanceM: Math.round(nearest) });
      }
    });
    return result;
  }

  function rank(routes, reports, now) {
    var timestamp = typeof now === 'number' ? now : Date.now();
    return (Array.isArray(routes) ? routes : []).map(function (candidate) {
      var scored = scoreRoute(candidate.route, reports, timestamp);
      var accessibility = candidate.accessibility || 'unknown';
      var accessibilityRank = accessibility === 'accessible' ? 0 :
        accessibility === 'inaccessible' ? 2 : 1;
      return Object.assign({}, candidate, scored, {
        accessibility: accessibility,
        accessibilityRank: accessibilityRank
      });
    }).sort(function (a, b) {
      return a.riskScore - b.riskScore ||
        a.accessibilityRank - b.accessibilityRank ||
        (a.route.distanceKm - b.route.distanceKm) ||
        (a.route.durationMin - b.route.durationMin);
    });
  }

  return {
    HAZARD_RADIUS_METERS: HAZARD_RADIUS_METERS,
    scoreRoute: scoreRoute,
    rank: rank
  };
});
