'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const RouteSafety = require('../js/route-safety.js');

test('route ranking prefers fewer nearby reported hazards over a shorter route', function () {
  const now = Date.now();
  const reports = [{
    type: 'harassment',
    lat: 18.5,
    lng: 73.9,
    createdAt: now - 60_000
  }];
  const ranked = RouteSafety.rank([
    { destination: 'near', route: { distanceKm: 1, durationMin: 5, coords: [[18.5, 73.9], [18.501, 73.901]] } },
    { destination: 'clear', route: { distanceKm: 4, durationMin: 10, coords: [[18.51, 73.91], [18.511, 73.911]] } }
  ], reports, now);

  assert.equal(ranked[0].destination, 'clear');
  assert.equal(ranked[1].riskScore, 4);
});

test('ignores demo, stale, and distant reports and leaves accessibility unknown', function () {
  const now = Date.now();
  const route = { distanceKm: 2, durationMin: 8, coords: [[18.5, 73.9], [18.501, 73.901]] };
  const ranked = RouteSafety.rank([
    { route, accessibility: 'unknown' }
  ], [
    { demo: true, type: 'harassment', lat: 18.5, lng: 73.9, createdAt: now },
    { type: 'lighting', lat: 18.5, lng: 73.9, createdAt: now - 8 * 86400000 },
    { type: 'other', lat: 19, lng: 74, createdAt: now }
  ], now);

  assert.equal(ranked[0].hazardCount, 0);
  assert.equal(ranked[0].accessibility, 'unknown');
});
