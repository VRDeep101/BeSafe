/*
 * BeSafe - ui.js
 * Cosmetic helpers only: menu scrim and header shadow. Safe to remove.
 */
(function () {
  'use strict';

  try {
    var panel = document.getElementById('side-panel');
    var toggle = document.getElementById('btn-menu');
    var header = document.querySelector('.app-header');

    var scrim = document.createElement('div');
    scrim.className = 'scrim';
    scrim.setAttribute('aria-hidden', 'true');
    document.body.appendChild(scrim);

    function syncScrim() {
      scrim.classList.toggle('is-visible', Boolean(panel && panel.classList.contains('is-open')));
    }

    if (panel && 'MutationObserver' in window) {
      new MutationObserver(syncScrim).observe(panel, { attributes: true, attributeFilter: ['class'] });
    }

    scrim.addEventListener('click', function () {
      if (panel && toggle && panel.classList.contains('is-open')) toggle.click();
    });

    function syncHeader() {
      if (header) header.classList.toggle('is-scrolled', window.scrollY > 4);
    }

    window.addEventListener('scroll', syncHeader, { passive: true });
    syncHeader();
  } catch (e) {
    /* Cosmetic only; the app works without it. */
  }
})();
