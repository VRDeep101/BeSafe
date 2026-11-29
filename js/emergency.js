/*
 * Coordinates the SOS dashboard, location tracking, nearby facilities, and
 * Firebase-backed emergency status. Backend-dependent actions stay disabled
 * unless the deployed Firebase Functions endpoint is reachable.
 */
(function () {
  'use strict';

  var BeSafe = (window.BeSafe = window.BeSafe || {});
  var ACTIVE_ALERT_KEY = 'besafe_active_emergency';
  var OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
  var MAX_DESTINATIONS = 6;
  var state = {
    alertId: '',
    backendReady: false,
    backendError: '',
    position: null,
    destinations: [],
    rankedRoutes: [],
    selectedDestinationId: '',
    selectedRouteId: '',
    watchId: null,
    locationPollId: null,
    countdownId: null,
    unsubscribe: null,
    rerouteAt: 0,
    reroutePending: false,
    active: false,
    initialized: false,
    lastBackendPosition: null,
    lastBackendLocationAt: 0,
    creationPending: false,
    stopRequested: false
  };

  function element(id) {
    return document.getElementById(id);
  }

  function setText(id, value) {
    var target = element(id);
    if (target) target.textContent = value || '';
  }

  function setDashboardVisible(visible) {
    var dashboard = element('emergency-dashboard');
    if (dashboard) dashboard.hidden = !visible;
  }

  function setStatusBadge(text, active) {
    var badge = element('emergency-status-badge');
    if (!badge) return;
    badge.textContent = text;
    badge.classList.toggle('status-badge--active', Boolean(active));
  }

  function formatTime(timestamp) {
    var value = typeof timestamp === 'number' ? timestamp : Date.parse(timestamp);
    return isFinite(value) ? new Date(value).toLocaleTimeString() : 'Time unavailable';
  }

  function validPosition(position) {
    return position && typeof position.lat === 'number' && isFinite(position.lat) &&
      Math.abs(position.lat) <= 90 && typeof position.lng === 'number' &&
      isFinite(position.lng) && Math.abs(position.lng) <= 180;
  }

  function firebaseApp() {
    if (!window.firebase || typeof window.firebase.initializeApp !== 'function' ||
        !window.CONFIG || !window.CONFIG.firebase) {
      throw new Error('Firebase is not configured for emergency response.');
    }
    return window.firebase.apps && window.firebase.apps.length
      ? window.firebase.app()
      : window.firebase.initializeApp(window.CONFIG.firebase);
  }

  async function ensureFirebaseUser(app) {
    var auth = app.auth();
    if (auth.currentUser) return auth.currentUser;
    var result = await auth.signInAnonymously();
    return result.user;
  }

  function renderRouteOptions() {
    var destinationSelect = element('emergency-destination');
    var routeSelect = element('emergency-route');
    if (!destinationSelect || !routeSelect) return;

    destinationSelect.textContent = '';
    state.destinations.forEach(function (destination) {
      var best = state.rankedRoutes.find(function (item) {
        return item.destination.id === destination.id;
      });
      var option = document.createElement('option');
      option.value = destination.id;
      option.textContent = destination.type + ': ' + destination.name + (best
        ? ' — ' + best.route.distanceKm + ' km, ' + best.route.durationMin + ' min'
        : ' — no route found');
      destinationSelect.appendChild(option);
    });
    destinationSelect.disabled = state.destinations.length === 0;
    if (!state.destinations.length) {
      destinationSelect.textContent = '';
      var unavailable = document.createElement('option');
      unavailable.value = '';
      unavailable.textContent = 'No nearby facilities found';
      destinationSelect.appendChild(unavailable);
    }

    var selectedDestination = state.destinations.find(function (item) {
      return item.id === state.selectedDestinationId;
    });
    if (!selectedDestination && state.rankedRoutes.length) {
      selectedDestination = state.rankedRoutes[0].destination;
      state.selectedDestinationId = selectedDestination.id;
    }
    destinationSelect.value = selectedDestination ? selectedDestination.id : '';

    var routes = state.rankedRoutes.filter(function (item) {
      return item.destination.id === state.selectedDestinationId;
    });
    routeSelect.textContent = '';
    routes.forEach(function (item, index) {
      var option = document.createElement('option');
      option.value = item.route.id;
      option.textContent = 'Route ' + (index + 1) + ' — ' + item.route.distanceKm +
        ' km, ' + item.route.durationMin + ' min' +
        (item.hazardCount ? ', ' + item.hazardCount + ' reported hazard(s)' : '');
      routeSelect.appendChild(option);
    });
    routeSelect.disabled = routes.length === 0;
    if (!routes.length) {
      var noRoute = document.createElement('option');
      noRoute.value = '';
      noRoute.textContent = 'Route not available';
      routeSelect.appendChild(noRoute);
      state.selectedRouteId = '';
      renderSelectedRoute();
      return;
    }
    var selected = routes.find(function (item) {
      return item.route.id === state.selectedRouteId;
    }) || routes[0];
    state.selectedRouteId = selected.route.id;
    routeSelect.value = selected.route.id;
    renderSelectedRoute();
  }

  function renderSelectedRoute() {
    var destination = state.destinations.find(function (item) {
      return item.id === state.selectedDestinationId;
    });
    var route = state.rankedRoutes.find(function (item) {
      return item.destination.id === state.selectedDestinationId &&
        item.route.id === state.selectedRouteId;
    });
    var link = element('emergency-google-maps');
    var turns = element('emergency-turns');
    if (turns) turns.textContent = '';
    if (!destination || !route) {
      setText('emergency-route-status', 'No route is available for this destination.');
      setText('emergency-route-metrics', '');
      setText('emergency-accessibility', 'Accessibility information is unavailable.');
      if (link) link.hidden = true;
      if (BeSafe.map && typeof BeSafe.map.showEmergencyRoute === 'function') {
        BeSafe.map.showEmergencyRoute(null, null);
      }
      return;
    }

    var reportText = route.hazardCount
      ? route.hazardCount + ' locally saved, unverified hazard report(s) are near this route.'
      : 'No locally saved hazard reports were found near this route; that does not mean it is safe.';
    setText('emergency-route-status', 'UNVERIFIED route. ' + reportText);
    setText('emergency-route-metrics', route.route.distanceKm + ' km · about ' +
      route.route.durationMin + ' min by car · ' + destination.type + ': ' + destination.name +
      ' · ' + destination.distanceKm + ' km straight-line');
    setText('emergency-accessibility',
      'Accessibility has not been assessed for this driving route. Facility wheelchair tag: ' +
      (destination.wheelchair || 'unknown') + '. OpenStreetMap listing; not independently verified.');
    if (link) {
      link.href = 'https://www.google.com/maps/dir/?api=1&origin=' +
        encodeURIComponent(state.position.lat + ',' + state.position.lng) +
        '&destination=' + encodeURIComponent(destination.lat + ',' + destination.lng) +
        '&travelmode=driving';
      link.hidden = false;
    }
    if (turns) {
      route.route.steps.slice(0, 30).forEach(function (step) {
        var item = document.createElement('li');
        item.textContent = step.instruction + (step.distanceM ? ' — ' + step.distanceM + ' m' : '');
        turns.appendChild(item);
      });
    }
    if (BeSafe.map && typeof BeSafe.map.showEmergencyRoute === 'function') {
      BeSafe.map.showEmergencyRoute(route.route, destination);
    }
  }

  function facilityType(tags) {
    if (tags.amenity === 'police') return 'Police station';
    if (tags.amenity === 'fire_station') return 'Fire station';
    if (tags.amenity === 'ambulance_station') return 'Ambulance station';
    return 'Hospital / clinic';
  }

  async function getNearbyFacilities(position) {
    if (!validPosition(position)) throw new Error('A current GPS position is required to find emergency facilities.');
    var query = '[out:json][timeout:15];(' +
      'node["amenity"~"^(police|hospital|clinic|fire_station|ambulance_station)$"](around:6000,' +
      position.lat + ',' + position.lng + ');' +
      'way["amenity"~"^(police|hospital|clinic|fire_station|ambulance_station)$"](around:6000,' +
      position.lat + ',' + position.lng + ');' +
      'relation["amenity"~"^(police|hospital|clinic|fire_station|ambulance_station)$"](around:6000,' +
      position.lat + ',' + position.lng + '););out center tags;';
    var controller = typeof window.AbortController === 'function'
      ? new window.AbortController()
      : null;
    var timeout = window.setTimeout(function () {
      if (controller) controller.abort();
    }, 18000);
    try {
      var response = await window.fetch(OVERPASS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: 'data=' + encodeURIComponent(query),
        signal: controller ? controller.signal : undefined
      });
      if (!response.ok) throw new Error('Nearby emergency facility lookup failed.');
      var data = await response.json();
      if (!data || !Array.isArray(data.elements)) {
        throw new Error('Nearby emergency facility data was invalid.');
      }
      var facilities = data.elements.map(function (item) {
        var tags = item.tags || {};
        var lat = typeof item.lat === 'number' ? item.lat : item.center && item.center.lat;
        var lng = typeof item.lon === 'number' ? item.lon : item.center && item.center.lon;
        if (typeof lat !== 'number' || typeof lng !== 'number') return null;
        var type = facilityType(tags);
        return {
          id: String(item.type) + '-' + String(item.id),
          name: tags.name || type,
          type: type,
          lat: lat,
          lng: lng,
          wheelchair: tags.wheelchair || 'unknown',
          source: 'OpenStreetMap',
          distanceKm: window.Route.haversine(position.lat, position.lng, lat, lng)
        };
      }).filter(Boolean);
      var unique = [];
      var seen = {};
      facilities.sort(function (a, b) { return a.distanceKm - b.distanceKm; });
      facilities.forEach(function (facility) {
        if (seen[facility.id]) return;
        seen[facility.id] = true;
        unique.push(facility);
      });
      return unique.slice(0, MAX_DESTINATIONS);
    } finally {
      window.clearTimeout(timeout);
    }
  }

  async function findRoutes(position) {
    if (!validPosition(position)) {
      setText('emergency-route-status', 'No GPS fix is available. Routes cannot be calculated.');
      return;
    }
    setText('emergency-route-status', 'Finding nearby facilities and route alternatives…');
    try {
      var facilities = await getNearbyFacilities(position);
      state.destinations = facilities;
      if (!facilities.length) {
        state.rankedRoutes = [];
        state.selectedDestinationId = '';
        state.selectedRouteId = '';
        if (BeSafe.map && BeSafe.map.showEmergencyDestinations) {
          BeSafe.map.showEmergencyDestinations([], '');
        }
        renderRouteOptions();
        setText('emergency-route-status', 'No nearby facilities were returned by OpenStreetMap. No safe destination can be recommended.');
        return;
      }
      if (BeSafe.map && BeSafe.map.showEmergencyDestinations) {
        BeSafe.map.showEmergencyDestinations(facilities, '');
      }
      var routeResults = await Promise.allSettled(facilities.map(function (destination) {
        return window.Route.fetchAlternatives(position.lat, position.lng, destination.lat, destination.lng)
          .then(function (routes) {
            return routes.map(function (route) {
              return {
                destination: destination,
                route: route,
                accessibility: 'unknown'
              };
            });
          });
      }));
      var candidates = [];
      routeResults.forEach(function (result) {
        if (result.status === 'fulfilled') candidates = candidates.concat(result.value);
      });
      var reports = BeSafe.reports && typeof BeSafe.reports.list === 'function'
        ? BeSafe.reports.list()
        : [];
      state.rankedRoutes = window.RouteSafety.rank(candidates, reports);
      if (!state.rankedRoutes.length) {
        state.selectedDestinationId = '';
        state.selectedRouteId = '';
        renderRouteOptions();
        setText('emergency-route-status', 'Facilities were found, but no driving route is available. Call 112 if you need urgent help.');
        return;
      }
      state.selectedDestinationId = state.rankedRoutes[0].destination.id;
      state.selectedRouteId = state.rankedRoutes[0].route.id;
      renderRouteOptions();
    } catch (error) {
      setText('emergency-route-status', (error && error.message) ||
        'Nearby facilities or routes could not be loaded. No destination is verified.');
    }
  }

  function updateLocation(position) {
    if (!validPosition(position)) return;
    var previous = state.position;
    state.position = position;
    setText('emergency-location-status', 'Live GPS · ±' +
      Math.max(0, Math.round(position.accuracy || 0)) + ' m');
    setText('emergency-location-value', BeSafe.loc.describe(position) +
      (position.stale ? ' · Last known position, not live' : ''));
    if (BeSafe.map && BeSafe.map.showUser) BeSafe.map.showUser(position);
    if (!previous && !state.destinations.length) findRoutes(position);
    if (previous && window.Route.haversine(previous.lat, previous.lng, position.lat, position.lng) > 0.1 &&
        Date.now() - state.rerouteAt > 30000) {
      rerouteFromCurrentPosition();
    }
    syncEmergencyLocation(position);
  }

  function syncEmergencyLocation(position, force) {
    if (!state.backendReady || !state.alertId || !validPosition(position)) return;
    var now = Date.now();
    if (!force && validPosition(state.lastBackendPosition) &&
        now - state.lastBackendLocationAt < 60000) return;
    state.lastBackendPosition = position;
    state.lastBackendLocationAt = now;
    try {
      var app = firebaseApp();
      var region = (window.BESAFE_CONFIG && window.BESAFE_CONFIG.FUNCTIONS_REGION) || 'us-central1';
      app.functions(region).httpsCallable('updateEmergencyLocation')({
        alertId: state.alertId,
        location: {
          lat: position.lat,
          lng: position.lng,
          accuracy: position.accuracy || 0
        }
      }).catch(function (error) {
        setText('emergency-backend-notice', 'GPS updated on this device, but the secure dashboard update failed: ' +
          (error.message || 'request failed'));
      });
    } catch (error) {
      setText('emergency-backend-notice', 'GPS updated on this device, but the secure dashboard update could not start.');
    }
  }

  async function rerouteFromCurrentPosition() {
    if (state.reroutePending || !state.position || !state.destinations.length) return;
    state.reroutePending = true;
    state.rerouteAt = Date.now();
    var destinationId = state.selectedDestinationId;
    var routeId = state.selectedRouteId;
    try {
      var results = await Promise.allSettled(state.destinations.map(function (destination) {
        return window.Route.fetchAlternatives(state.position.lat, state.position.lng, destination.lat, destination.lng)
          .then(function (routes) {
            return routes.map(function (route) {
              return { destination: destination, route: route, accessibility: 'unknown' };
            });
          });
      }));
      var candidates = [];
      results.forEach(function (result) {
        if (result.status === 'fulfilled') candidates = candidates.concat(result.value);
      });
      var reports = BeSafe.reports && BeSafe.reports.list ? BeSafe.reports.list() : [];
      state.rankedRoutes = window.RouteSafety.rank(candidates, reports);
      state.selectedDestinationId = destinationId;
      state.selectedRouteId = routeId;
      renderRouteOptions();
    } catch (error) {
      setText('emergency-route-status', 'Your location updated, but the route could not be refreshed.');
    } finally {
      state.reroutePending = false;
    }
  }

  function startLocationWatch(position) {
    if (state.watchId !== null) BeSafe.loc.clearWatch(state.watchId);
    if (state.locationPollId !== null) window.clearInterval(state.locationPollId);
    if (validPosition(position)) updateLocation(position);
    state.watchId = BeSafe.loc.watch(function (nextPosition) {
      updateLocation(nextPosition);
    }, function (error) {
      setText('emergency-location-status', 'Live GPS unavailable');
      setText('emergency-location-value', error.message || 'Location updates stopped. The last known position may be stale.');
    });
    if (state.watchId === null) {
      setText('emergency-location-status', 'Live GPS unavailable');
      setText('emergency-location-value', 'Location tracking could not start. Call 112 if you need urgent help.');
    }
    state.locationPollId = window.setInterval(function () {
      BeSafe.loc.getCurrent(10000).then(updateLocation).catch(function (error) {
        setText('emergency-location-status', 'Live GPS unavailable');
        setText('emergency-location-value', error.message || 'The latest GPS position could not be refreshed.');
      });
    }, 60000);
  }

  function renderContacts(contacts) {
    var list = element('emergency-contact-list');
    if (!list) return;
    list.textContent = '';
    (Array.isArray(contacts) ? contacts : []).forEach(function (contact) {
      var item = document.createElement('li');
      var priority = Number.isInteger(contact.priority) ? contact.priority : 3;
      item.textContent = contact.name + ' · Priority ' + priority +
        ' · Email: not yet confirmed · Acknowledgement: waiting · Call: not started';
      list.appendChild(item);
    });
    if (!contacts || !contacts.length) {
      var empty = document.createElement('li');
      empty.textContent = 'No trusted contacts are available.';
      list.appendChild(empty);
    }
  }

  function formatDelivery(data) {
    var contacts = Array.isArray(data.contacts) ? data.contacts : [];
    var sent = contacts.filter(function (item) { return item.emailStatus === 'sent'; }).length;
    var failed = contacts.filter(function (item) { return item.emailStatus === 'failed'; }).length;
    var pending = contacts.length - sent - failed;
    return sent + ' sent' + (pending ? ', ' + pending + ' pending' : '') +
      (failed ? ', ' + failed + ' failed' : '');
  }

  function formatCalls(data) {
    var contacts = Array.isArray(data.contacts) ? data.contacts : [];
    var statuses = contacts.map(function (item) {
      return item.callStatus;
    }).filter(function (value) { return value && value !== 'Not started'; });
    return statuses.length ? statuses.join(', ') : 'Not started';
  }

  function renderTimeline(events) {
    var list = element('emergency-timeline');
    if (!list) return;
    list.textContent = '';
    (Array.isArray(events) ? events.slice().sort(function (a, b) {
      return (a.at || 0) - (b.at || 0);
    }) : []).forEach(function (event) {
      var item = document.createElement('li');
      item.textContent = formatTime(event.at) + ' — ' + String(event.message || event.type || 'Emergency update');
      list.appendChild(item);
    });
    if (!list.children.length) {
      var empty = document.createElement('li');
      empty.textContent = 'No activity recorded yet.';
      list.appendChild(empty);
    }
  }

  function renderEmergency(data) {
    if (!data) return;
    state.active = !data.resolvedAt && data.status !== 'resolved';
    setDashboardVisible(true);
    setStatusBadge(state.active ? 'SOS active' : 'Resolved', state.active);
    setText('emergency-sos-status', data.status === 'accepted'
      ? 'Assistance accepted by ' + ((data.acceptedBy && data.acceptedBy.name) || 'a trusted contact') + '.'
      : state.active ? 'SOS alert is active. Continue to call 112 if you need immediate assistance.' : 'Emergency monitoring ended.');
    setText('emergency-email-summary', formatDelivery(data));
    setText('emergency-call-summary', formatCalls(data));
    if (validPosition(data.location)) {
      setText('emergency-location-status', 'Last server update · ±' +
        Math.max(0, Math.round(data.location.accuracy || 0)) + ' m');
      setText('emergency-location-value', BeSafe.loc.describe(data.location) +
        (data.locationUpdatedAt ? ' · ' + formatTime(data.locationUpdatedAt) : ''));
    }

    var contacts = Array.isArray(data.contacts) ? data.contacts : [];
    var contactList = element('emergency-contact-list');
    if (contactList) {
      contactList.textContent = '';
      contacts.forEach(function (contact) {
        var item = document.createElement('li');
        var parts = [contact.name || 'Trusted contact', 'Priority ' + (contact.priority || 3)];
        parts.push('Email: ' + (contact.emailStatus || 'pending'));
        parts.push(contact.acknowledgedAt
          ? 'Accepted ' + formatTime(contact.acknowledgedAt)
          : 'Not acknowledged');
        parts.push('Call: ' + (contact.callStatus || 'Not started'));
        item.textContent = parts.join(' · ');
        contactList.appendChild(item);
      });
    }
    renderTimeline(data.events);
    var resolveButton = element('emergency-resolve');
    if (resolveButton) resolveButton.disabled = !state.active;
    if (typeof data.escalationAt === 'number' && state.active && !data.acceptedBy) {
      startCountdown(data.escalationAt);
    } else {
      stopCountdown();
      setText('emergency-countdown', data.acceptedBy
        ? 'Acknowledged at ' + formatTime(data.acceptedBy.at)
        : state.active ? 'Escalation scheduled by server' : 'Complete');
    }
  }

  function startCountdown(deadline) {
    if (state.countdownId !== null) return;
    function tick() {
      var seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setText('emergency-countdown', seconds
        ? Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
        : 'Escalation due; server processing');
      if (seconds === 0) stopCountdown();
    }
    tick();
    state.countdownId = window.setInterval(tick, 1000);
  }

  function stopCountdown() {
    if (state.countdownId !== null) window.clearInterval(state.countdownId);
    state.countdownId = null;
  }

  function watchAlert(alertId) {
    if (state.unsubscribe) state.unsubscribe();
    state.alertId = alertId;
    try {
      var db = firebaseApp().firestore();
      state.unsubscribe = db.collection('emergencies').doc(alertId).onSnapshot(function (snapshot) {
        if (!snapshot.exists) {
          setText('emergency-backend-notice', 'Emergency status is no longer available.');
          return;
        }
        var data = snapshot.data();
        renderEmergency(data);
        if (state.active) {
          state.backendReady = true;
          if (state.watchId === null && state.locationPollId === null) {
            startLocationWatch(validPosition(data.location) ? data.location : null);
          }
        } else {
          if (state.watchId !== null) BeSafe.loc.clearWatch(state.watchId);
          state.watchId = null;
          if (state.locationPollId !== null) window.clearInterval(state.locationPollId);
          state.locationPollId = null;
        }
      }, function () {
        setText('emergency-backend-notice', 'Live emergency updates could not be loaded. Check your connection.');
      });
    } catch (error) {
      setText('emergency-backend-notice', error.message || 'Live emergency updates are unavailable.');
    }
  }

  async function createBackendAlert(details) {
    try {
      var app = firebaseApp();
      await ensureFirebaseUser(app);
      if (typeof app.functions !== 'function') {
        throw new Error('Firebase Functions SDK did not load.');
      }
      var region = (window.BESAFE_CONFIG && window.BESAFE_CONFIG.FUNCTIONS_REGION) || 'us-central1';
      var create = app.functions(region).httpsCallable('createEmergency');
      var result = await create({
        name: details.name,
        message: details.message,
        location: details.position ? {
          lat: details.position.lat,
          lng: details.position.lng,
          accuracy: details.position.accuracy || 0
        } : null,
        contacts: details.contacts.map(function (contact) {
          return {
            id: contact.id,
            name: contact.name,
            email: contact.email,
            phone: contact.phone,
            priority: contact.priority || 3
          };
        }),
        trackingLink: details.trackingLink || ''
      });
      if (!result || !result.data || typeof result.data.alertId !== 'string') {
        throw new Error('The emergency backend returned an invalid response.');
      }
      state.backendReady = true;
      state.backendError = '';
      state.alertId = result.data.alertId;
      window.localStorage.setItem(ACTIVE_ALERT_KEY, state.alertId);
      setText('emergency-backend-notice', 'Secure emergency tracking is connected. Email, acknowledgement, and call statuses update from the server.');
      watchAlert(state.alertId);
      state.lastBackendPosition = details.position || null;
      state.lastBackendLocationAt = Date.now();
      if (state.position && (!details.position ||
          window.Route.haversine(details.position.lat, details.position.lng,
            state.position.lat, state.position.lng) >= 0.1)) {
        syncEmergencyLocation(state.position, true);
      }
      return { connected: true };
    } catch (error) {
      state.backendReady = false;
      state.backendError = error && error.message
        ? error.message
        : 'Secure emergency services are not configured.';
      var errorCode = String(error && error.code || '').toLowerCase();
      setText('emergency-backend-notice', 'Acknowledgement and automated calls are unavailable: ' +
        state.backendError + ' Configure and deploy Firebase Functions to enable them.');
      return {
        connected: false,
        uncertain: /unavailable|deadline-exceeded|internal|unknown/.test(errorCode),
        rateLimited: errorCode.indexOf('resource-exhausted') !== -1,
        error: state.backendError,
        errorCode: errorCode
      };
    }
  }

  function onDestinationChange(event) {
    state.selectedDestinationId = event.target.value;
    state.selectedRouteId = '';
    renderRouteOptions();
    if (BeSafe.map && BeSafe.map.showEmergencyDestinations) {
      BeSafe.map.showEmergencyDestinations(state.destinations, state.selectedDestinationId);
    }
  }

  function onRouteChange(event) {
    state.selectedRouteId = event.target.value;
    renderSelectedRoute();
  }

  async function stopEmergency() {
    var button = element('emergency-resolve');
    state.stopRequested = true;
    if (button) button.disabled = true;
    if (state.creationPending && !state.backendReady) {
      if (state.watchId !== null) BeSafe.loc.clearWatch(state.watchId);
      state.watchId = null;
      if (state.locationPollId !== null) window.clearInterval(state.locationPollId);
      state.locationPollId = null;
      stopCountdown();
      state.active = false;
      setStatusBadge('Stopping', false);
      setText('emergency-sos-status', 'Stopping local tracking. The server alert will be resolved if submission completes.');
      return;
    }
    if (state.backendReady && state.alertId) {
      try {
        var app = firebaseApp();
        var region = (window.BESAFE_CONFIG && window.BESAFE_CONFIG.FUNCTIONS_REGION) || 'us-central1';
        await app.functions(region).httpsCallable('resolveEmergency')({ alertId: state.alertId });
      } catch (error) {
        setText('emergency-backend-notice',
          'Server-side emergency could not be resolved: ' + (error.message || 'request failed') +
          '. Local location monitoring remains active.');
        if (button) button.disabled = false;
        return;
      }
    } else {
      setText('emergency-backend-notice', 'Location monitoring stopped on this device. No server-side alert was active.');
    }
    if (state.watchId !== null) BeSafe.loc.clearWatch(state.watchId);
    state.watchId = null;
    if (state.locationPollId !== null) window.clearInterval(state.locationPollId);
    state.locationPollId = null;
    stopCountdown();
    state.active = false;
    if (button) button.disabled = true;
    setStatusBadge('Monitoring ended', false);
    setText('emergency-sos-status', 'Location monitoring ended on this device. If help is still needed, call 112.');
  }

  async function start(details) {
    if (state.active) return { backend: state.backendReady, duplicate: true };
    if (!details || !Array.isArray(details.contacts) || !details.contacts.length) {
      throw new Error('At least one trusted contact is required to start an SOS.');
    }
    state.active = true;
    state.stopRequested = false;
    state.position = validPosition(details.position) ? details.position : null;
    state.destinations = [];
    state.rankedRoutes = [];
    state.selectedDestinationId = '';
    state.selectedRouteId = '';
    setDashboardVisible(true);
    setStatusBadge('SOS active', true);
    setText('emergency-sos-status', 'SOS started at ' + formatTime(Date.now()) + '. Call 112 if you need immediate help.');
    setText('emergency-email-summary', 'Sending');
    setText('emergency-call-summary', 'Waiting for server escalation');
    setText('emergency-countdown', 'Waiting for secure server');
    setText('emergency-route-status', 'Waiting for a current GPS position.');
    renderContacts(details.contacts);
    renderTimeline([{ at: Date.now(), message: 'SOS initiated on this device.' }]);
    var resolveButton = element('emergency-resolve');
    if (resolveButton) resolveButton.disabled = false;

    if (state.position) {
      startLocationWatch(state.position);
      findRoutes(state.position);
    } else {
      setText('emergency-location-status', 'GPS unavailable');
      setText('emergency-location-value', 'The alert will be sent without coordinates. Enable location or call 112.');
      setText('emergency-route-status', 'No GPS fix; nearby destinations and routes cannot be calculated.');
    }
    state.creationPending = true;
    var backendResult = await createBackendAlert(details);
    state.creationPending = false;
    if (!backendResult) backendResult = { connected: false, uncertain: false };
    if (state.stopRequested) {
      await stopEmergency();
      return { backend: backendResult.connected, stopped: true };
    }
    if (!backendResult.connected) {
      if (backendResult.rateLimited) {
        setText('emergency-email-summary', 'No new alert was created; a recent SOS is already rate-limited');
        setText('emergency-call-summary', 'Check the active emergency dashboard');
        setText('emergency-countdown', 'No second escalation was scheduled');
        return { backend: false, rateLimited: true, error: backendResult.error };
      }
      if (backendResult.uncertain) {
        setText('emergency-email-summary', 'Submission status unknown; avoiding duplicate alerts');
        setText('emergency-call-summary', 'Call status unknown');
        setText('emergency-countdown', 'Unconfirmed — do not assume escalation is active');
        return { backend: false, uncertain: true, error: backendResult.error };
      }
      setText('emergency-email-summary', 'Uses configured legacy email, if available');
      setText('emergency-call-summary', 'Unavailable without Firebase Functions and Twilio configuration');
      setText('emergency-countdown', 'Unavailable — no server escalation was scheduled');
    }
    return { backend: backendResult.connected, error: backendResult.error };
  }

  function init() {
    if (state.initialized) return;
    state.initialized = true;
    var destinationSelect = element('emergency-destination');
    var routeSelect = element('emergency-route');
    var resolveButton = element('emergency-resolve');
    if (destinationSelect) destinationSelect.addEventListener('change', onDestinationChange);
    if (routeSelect) routeSelect.addEventListener('change', onRouteChange);
    if (resolveButton) resolveButton.addEventListener('click', function () {
      stopEmergency();
    });
    if (window.firebase && typeof window.firebase.auth === 'function') {
      try {
        window.firebase.auth().onAuthStateChanged(function (user) {
          if (!user || !user.uid) return;
          var savedId = window.localStorage.getItem(ACTIVE_ALERT_KEY);
          if (savedId && !state.unsubscribe) watchAlert(savedId);
        });
      } catch (error) {
        setText('emergency-backend-notice', 'Saved emergency status could not be resumed.');
      }
    }
  }

  BeSafe.emergency = {
    init: init,
    start: start,
    stop: stopEmergency,
    setLegacyEmailStatus: function (result, contacts) {
      if (!result || !result.configured) {
        var unavailable = result && result.reason
          ? result.reason
          : 'Email delivery is not configured.';
        setText('emergency-email-summary', unavailable);
      }
      var sent = result && Number(result.sent) || 0;
      var failed = result && Number(result.failed) || 0;
      if (result && result.configured) {
        setText('emergency-email-summary', sent + ' delivered through EmailJS' +
          (failed ? ', ' + failed + ' failed' : '') + ' · no acknowledgement link');
      }
      renderTimeline([{ at: Date.now(), message: 'Legacy EmailJS delivery: ' + sent +
        ' sent, ' + failed + ' failed; acknowledgement links are unavailable.' }]);
      var list = element('emergency-contact-list');
      if (!list) return;
      list.textContent = '';
      (Array.isArray(contacts) ? contacts : []).forEach(function (contact, index) {
        var item = document.createElement('li');
        var delivered = result && result.contactResults && result.contactResults[index];
        item.textContent = contact.name + ' · Priority ' + (contact.priority || 3) +
          ' · Email: ' + (!result || !result.configured
            ? 'not configured'
            : delivered ? 'sent' : 'failed') +
          (result && result.configured ? ' (no secure acknowledgement link)' : '') +
          ' · Call: not available';
        list.appendChild(item);
      });
    },
    updateLocation: function (position) {
      updateLocation(position);
    },
    getState: function () { return state; }
  };
})();
