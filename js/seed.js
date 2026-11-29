/*
 * BeSafe - seed.js
 * 10 demo community reports, each labeled "DEMO".
 * Positions are offsets from MAP_CENTER in config.js, so the demo pins
 * appear around whatever city you configure. Demo reports are never saved
 * to storage and are always shown as recent, so they do not expire.
 */
(function () {
  'use strict';

  var BeSafe = (window.BeSafe = window.BeSafe || {});

  var DEMO_REPORTS = [
    { dLat: 0.0041, dLng: -0.0032, type: 'lighting', note: 'Street lights out near the bus stop after 8 pm.', hoursAgo: 3 },
    { dLat: -0.0027, dLng: 0.0045, type: 'harassment', note: 'Group of men near the underpass passing comments at people walking by.', hoursAgo: 9 },
    { dLat: 0.0063, dLng: 0.0021, type: 'footpath', note: 'Footpath broken for about 50 m. You have to walk on the road.', hoursAgo: 20 },
    { dLat: -0.0052, dLng: -0.0048, type: 'lighting', note: 'Dark lane behind the market. Shops close by 9 pm.', hoursAgo: 28 },
    { dLat: 0.0018, dLng: 0.0067, type: 'harassment', note: 'Someone followed me from the metro exit to the main road.', hoursAgo: 40 },
    { dLat: -0.0071, dLng: 0.0013, type: 'footpath', note: 'Open drain cover on the footpath. Hard to see at night.', hoursAgo: 52 },
    { dLat: 0.0035, dLng: -0.0074, type: 'other', note: 'Parking lot with no guard at night. Very isolated.', hoursAgo: 66 },
    { dLat: -0.0014, dLng: -0.0021, type: 'harassment', note: 'Reports of a man stalking women near the park gate in the evening.', hoursAgo: 80 },
    { dLat: 0.0079, dLng: -0.0009, type: 'footpath', note: 'Construction debris blocking the footpath on both sides.', hoursAgo: 100 },
    { dLat: -0.0039, dLng: 0.0081, type: 'lighting', note: 'Lamp post flickering, the stretch is very dim.', hoursAgo: 120 }
  ];

  function getDemoReports(center) {
    try {
      var base = Array.isArray(center) && center.length === 2 ? center : [28.6315, 77.2167];
      var now = Date.now();
      return DEMO_REPORTS.map(function (d, i) {
        return {
          id: 'demo-' + (i + 1),
          label: 'DEMO',
          demo: true,
          type: d.type,
          lat: Number(base[0]) + d.dLat,
          lng: Number(base[1]) + d.dLng,
          note: d.note,
          createdAt: now - d.hoursAgo * 3600000
        };
      });
    } catch (e) {
      if (BeSafe.util) BeSafe.util.notify('Demo reports could not be loaded.', 'error');
      return [];
    }
  }

  BeSafe.seed = {
    getDemoReports: getDemoReports
  };
})();
