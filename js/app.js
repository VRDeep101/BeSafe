/*
 * BeSafe - app.js
 * Starts all modules, handles screen navigation (hash based), the
 * online/offline badge and service worker registration. Loaded last.
 */
(function () {
  'use strict';

  var BeSafe = (window.BeSafe = window.BeSafe || {});
  var SCREENS = {
    sos: 'SOS',
    share: 'Share location',
    map: 'Map and reports',
    contacts: 'Contacts'
  };
  var current = null;
  var mapStarted = false;

  function screenFromHash() {
    try {
      var name = (window.location.hash || '').replace('#', '');
      return SCREENS[name] ? name : 'sos';
    } catch (e) {
      return 'sos';
    }
  }

  function showScreen(name, moveFocus) {
    try {
      if (!SCREENS[name]) name = 'sos';
      Object.keys(SCREENS).forEach(function (key) {
        var el = BeSafe.util.byId('screen-' + key);
        var active = key === name;
        el.hidden = !active;
        el.classList.toggle('is-active', active);
        var link = document.querySelector('[data-nav="' + key + '"]');
        if (link) {
          if (active) link.setAttribute('aria-current', 'page');
          else link.removeAttribute('aria-current');
        }
      });
      document.title = SCREENS[name] + ' - BeSafe';

      if (name === 'map') startMap();
      if (name !== 'map' && BeSafe.map.isPicking()) BeSafe.map.setPickMode(false);

      if (moveFocus && current !== null) {
        var heading = BeSafe.util.byId('h-' + name);
        if (heading) heading.focus();
      }
      window.scrollTo(0, 0);
      current = name;
    } catch (e) {
      BeSafe.util.notify('This screen could not be opened.', 'error');
    }
  }

  function startMap() {
    try {
      if (!mapStarted) {
        mapStarted = true;
        if (BeSafe.map.init()) BeSafe.reports.refresh();
      }
      BeSafe.map.refreshSize();
    } catch (e) {
      BeSafe.util.notify('The map could not start.', 'error');
    }
  }

  function onHashChange() {
    try {
      showScreen(screenFromHash(), true);
    } catch (e) {
      BeSafe.util.notify('Navigation failed. Reload the app.', 'error');
    }
  }

  function updateNetwork() {
    try {
      var badge = BeSafe.util.byId('net-status');
      badge.hidden = navigator.onLine;
    } catch (e) {
      /* Badge is a hint only. */
    }
  }

  function registerServiceWorker() {
    try {
      if (!('serviceWorker' in navigator)) return;
      if (window.location.protocol === 'file:') return;
      navigator.serviceWorker.register('./service-worker.js').catch(function () {
        BeSafe.util.notify('Offline mode could not be set up in this browser.', 'error');
      });
    } catch (e) {
      BeSafe.util.notify('Offline mode could not be set up in this browser.', 'error');
    }
  }

  function startModule(name) {
    try {
      if (BeSafe[name] && typeof BeSafe[name].init === 'function') BeSafe[name].init();
    } catch (e) {
      BeSafe.util.notify('Part of the app (' + name + ') could not start.', 'error');
    }
  }

  function init() {
    try {
      BeSafe.mail.init();
      ['contacts', 'reports', 'share', 'sos'].forEach(startModule);

      window.addEventListener('hashchange', onHashChange);
      window.addEventListener('online', updateNetwork);
      window.addEventListener('offline', updateNetwork);
      updateNetwork();
      showScreen(screenFromHash(), false);

      if (!BeSafe.storage.isPersistent()) {
        BeSafe.util.notify('Browser storage is blocked. Your contacts and reports will be lost when you close the app.', 'error');
      }
      registerServiceWorker();
    } catch (e) {
      BeSafe.util.notify('The app could not start fully. Reload the page. In an emergency, call 112.', 'error');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  BeSafe.app = {
    showScreen: showScreen
  };
})();
