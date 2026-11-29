/*
 * BeSafe - reports.js
 * Community reports of unsafe spots. Saved in localStorage on this device,
 * removed automatically after 7 days. Demo reports come from seed.js.
 */
(function () {
  'use strict';

  var BeSafe = (window.BeSafe = window.BeSafe || {});
  var KEY = 'reports';
  var DEMO_KEY = 'show_demo';
  var TTL_MS = 7 * 24 * 60 * 60 * 1000;
  var NOTE_MAX = 200;
  var TYPES = {
    lighting: { label: 'Poor lighting', color: '#8A5A00' },
    harassment: { label: 'Harassment', color: '#6A1B9A' },
    footpath: { label: 'Broken footpath', color: '#37474F' },
    other: { label: 'Other', color: '#0B3D91' }
  };
  var picked = null;

  /* ---------- Data ---------- */

  function isValidReport(r) {
    try {
      return r && typeof r.id === 'string' && TYPES[r.type] &&
        typeof r.lat === 'number' && typeof r.lng === 'number' &&
        typeof r.createdAt === 'number';
    } catch (e) {
      return false;
    }
  }

  /* User reports that are less than 7 days old. Expired ones are deleted. */
  function list() {
    try {
      var stored = BeSafe.storage.get(KEY, []);
      if (!Array.isArray(stored)) stored = [];
      var cutoff = Date.now() - TTL_MS;
      var active = stored.filter(function (r) { return isValidReport(r) && r.createdAt > cutoff; });
      if (active.length !== stored.length) BeSafe.storage.set(KEY, active);
      return active;
    } catch (e) {
      BeSafe.util.notify('Reports could not be loaded.', 'error');
      return [];
    }
  }

  function showDemo() {
    try {
      var saved = BeSafe.storage.get(DEMO_KEY, null);
      if (typeof saved === 'boolean') return saved;
      return BeSafe.util.config().SHOW_DEMO_REPORTS !== false;
    } catch (e) {
      return true;
    }
  }

  function all() {
    try {
      var items = list();
      if (showDemo() && BeSafe.seed) {
        items = items.concat(BeSafe.seed.getDemoReports(BeSafe.util.config().MAP_CENTER));
      }
      return items.sort(function (a, b) { return b.createdAt - a.createdAt; });
    } catch (e) {
      BeSafe.util.notify('Reports could not be loaded.', 'error');
      return [];
    }
  }

  function validate(data) {
    try {
      var errors = {};
      if (!data.type || !TYPES[data.type]) errors.type = 'Choose a report type.';
      if (!data.pos || typeof data.pos.lat !== 'number' || typeof data.pos.lng !== 'number') {
        errors.loc = 'Set a location with "Use my location" or "Pick on map".';
      }
      if (data.note && data.note.length > NOTE_MAX) errors.note = 'Keep the note under ' + NOTE_MAX + ' characters.';
      return { ok: Object.keys(errors).length === 0, errors: errors };
    } catch (e) {
      return { ok: false, errors: { type: 'The report could not be checked. Try again.' } };
    }
  }

  function add(data) {
    try {
      var v = validate(data);
      if (!v.ok) return v;
      var items = list();
      items.push({
        id: BeSafe.util.uid(),
        type: data.type,
        lat: Number(data.pos.lat.toFixed(6)),
        lng: Number(data.pos.lng.toFixed(6)),
        note: String(data.note || '').trim().slice(0, NOTE_MAX),
        createdAt: Date.now()
      });
      if (!BeSafe.storage.set(KEY, items)) return { ok: false, errors: { type: 'The report could not be saved.' } };
      return { ok: true };
    } catch (e) {
      return { ok: false, errors: { type: 'The report could not be saved.' } };
    }
  }

  function remove(id) {
    try {
      BeSafe.storage.set(KEY, list().filter(function (r) { return r.id !== id; }));
      BeSafe.util.notify('Report removed.', 'success');
      refresh();
    } catch (e) {
      BeSafe.util.notify('The report could not be removed.', 'error');
    }
  }

  /* ---------- UI ---------- */

  function setError(field, message) {
    try {
      var err = BeSafe.util.byId('err-report-' + field);
      if (!err) return;
      err.textContent = message || '';
      err.hidden = !message;
      var input = field === 'type' ? BeSafe.util.byId('report-type') :
        field === 'note' ? BeSafe.util.byId('report-note') : null;
      if (input) {
        if (message) input.setAttribute('aria-invalid', 'true');
        else input.removeAttribute('aria-invalid');
      }
    } catch (e) {
      /* Field errors are a hint only. */
    }
  }

  function showErrors(errors) {
    try {
      ['type', 'loc', 'note'].forEach(function (f) { setError(f, errors[f]); });
    } catch (e) {
      BeSafe.util.notify('Please check the report details.', 'error');
    }
  }

  function setPicked(pos) {
    try {
      picked = pos;
      BeSafe.util.byId('report-loc-text').textContent = pos ? BeSafe.loc.describe(pos) : 'Not set';
      if (pos) {
        setError('loc', '');
        BeSafe.map.showPicked(pos);
      } else {
        BeSafe.map.clearPicked();
      }
    } catch (e) {
      BeSafe.util.notify('The report location could not be set.', 'error');
    }
  }

  async function useMyLocation() {
    var btn = BeSafe.util.byId('report-use-loc');
    try {
      btn.disabled = true;
      btn.textContent = 'Finding location';
      var pos = await BeSafe.loc.getCurrent(10000);
      setPicked(pos);
      if (BeSafe.map.isReady()) BeSafe.map.showUser(pos);
    } catch (e) {
      BeSafe.util.notify(e.message || 'Your location could not be found.', 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Use my location';
    }
  }

  function togglePick() {
    try {
      var btn = BeSafe.util.byId('report-pick');
      if (!BeSafe.map.isReady()) {
        BeSafe.util.notify('The map is not available. Use "Use my location" instead.', 'error');
        return;
      }
      if (BeSafe.map.isPicking()) {
        BeSafe.map.setPickMode(false);
        btn.textContent = 'Pick on map';
        btn.setAttribute('aria-pressed', 'false');
        return;
      }
      btn.textContent = 'Cancel picking';
      btn.setAttribute('aria-pressed', 'true');
      BeSafe.util.notify('Tap the map to set the report location.', 'info');
      var mapEl = BeSafe.util.byId('map');
      if (mapEl && mapEl.scrollIntoView) mapEl.scrollIntoView({ block: 'center' });
      BeSafe.map.setPickMode(true, function (pos) {
        try {
          setPicked(pos);
          btn.textContent = 'Pick on map';
          btn.setAttribute('aria-pressed', 'false');
          BeSafe.util.notify('Location set.', 'success');
        } catch (err) {
          BeSafe.util.notify('The report location could not be set.', 'error');
        }
      });
    } catch (e) {
      BeSafe.util.notify('Map picking could not start.', 'error');
    }
  }

  function updateCounter() {
    try {
      var note = BeSafe.util.byId('report-note');
      BeSafe.util.byId('report-note-count').textContent = note.value.length + ' / ' + NOTE_MAX;
    } catch (e) {
      /* Counter is cosmetic. */
    }
  }

  function resetForm() {
    try {
      BeSafe.util.byId('report-form').reset();
      setPicked(null);
      showErrors({});
      updateCounter();
      var pick = BeSafe.util.byId('report-pick');
      pick.textContent = 'Pick on map';
      pick.setAttribute('aria-pressed', 'false');
      BeSafe.map.setPickMode(false);
    } catch (e) {
      BeSafe.util.notify('The report form could not be reset.', 'error');
    }
  }

  function onSubmit(event) {
    try {
      event.preventDefault();
      var data = {
        type: BeSafe.util.byId('report-type').value,
        note: BeSafe.util.byId('report-note').value,
        pos: picked
      };
      var result = add(data);
      if (!result.ok) {
        showErrors(result.errors);
        return;
      }
      resetForm();
      refresh();
      BeSafe.util.notify('Report saved. It will be removed after 7 days.', 'success');
    } catch (e) {
      BeSafe.util.notify('The report could not be saved. Try again.', 'error');
    }
  }

  function buildItem(r) {
    try {
      var info = TYPES[r.type] || TYPES.other;
      var li = document.createElement('li');
      li.className = 'report-item';

      var dot = document.createElement('span');
      dot.className = 'dot';
      dot.style.backgroundColor = info.color;
      dot.setAttribute('aria-hidden', 'true');

      var body = document.createElement('div');
      body.className = 'report-body';
      var title = document.createElement('p');
      title.className = 'report-title';
      title.textContent = info.label;
      if (r.demo) {
        var badge = document.createElement('span');
        badge.className = 'badge';
        badge.textContent = r.label || 'DEMO';
        title.appendChild(document.createTextNode(' '));
        title.appendChild(badge);
      }
      body.appendChild(title);
      if (r.note) {
        var note = document.createElement('p');
        note.className = 'report-note';
        note.textContent = r.note;
        body.appendChild(note);
      }
      var meta = document.createElement('p');
      meta.className = 'report-meta';
      meta.textContent = BeSafe.util.formatAge(r.createdAt);
      body.appendChild(meta);

      var actions = document.createElement('div');
      actions.className = 'report-actions';
      var show = document.createElement('button');
      show.type = 'button';
      show.className = 'btn btn--secondary';
      show.textContent = 'Show';
      show.setAttribute('aria-label', 'Show ' + info.label + ' report on map');
      show.addEventListener('click', function () { showOnMap(r); });
      actions.appendChild(show);
      if (!r.demo) {
        var del = document.createElement('button');
        del.type = 'button';
        del.className = 'btn btn--secondary';
        del.textContent = 'Remove';
        del.setAttribute('aria-label', 'Remove ' + info.label + ' report');
        del.addEventListener('click', function () { remove(r.id); });
        actions.appendChild(del);
      }

      li.appendChild(dot);
      li.appendChild(body);
      li.appendChild(actions);
      return li;
    } catch (e) {
      var fallback = document.createElement('li');
      fallback.textContent = 'This report could not be shown.';
      return fallback;
    }
  }

  function showOnMap(r) {
    try {
      if (!BeSafe.map.isReady()) {
        BeSafe.util.notify('The map is not available right now.', 'error');
        return;
      }
      var mapEl = BeSafe.util.byId('map');
      if (mapEl && mapEl.scrollIntoView) mapEl.scrollIntoView({ block: 'center' });
      BeSafe.map.focusOn(r.lat, r.lng);
    } catch (e) {
      BeSafe.util.notify('That report could not be shown on the map.', 'error');
    }
  }

  function refresh() {
    try {
      var items = all();
      var ul = BeSafe.util.byId('report-list');
      ul.textContent = '';
      items.forEach(function (r) { ul.appendChild(buildItem(r)); });
      BeSafe.util.byId('report-empty').hidden = items.length > 0;
      BeSafe.util.byId('report-count').textContent = String(items.length);
      BeSafe.map.renderReports(items, TYPES, remove);
    } catch (e) {
      BeSafe.util.notify('Reports could not be shown.', 'error');
    }
  }

  function onDemoToggle(event) {
    try {
      BeSafe.storage.set(DEMO_KEY, Boolean(event.target.checked));
      refresh();
    } catch (e) {
      BeSafe.util.notify('The demo setting could not be changed.', 'error');
    }
  }

  async function locateMe() {
    var btn = BeSafe.util.byId('map-locate');
    try {
      btn.disabled = true;
      var pos = await BeSafe.loc.getCurrent(10000);
      BeSafe.map.showUser(pos);
    } catch (e) {
      BeSafe.util.notify(e.message || 'Your location could not be found.', 'error');
    } finally {
      btn.disabled = false;
    }
  }

  function init() {
    try {
      BeSafe.util.byId('report-form').addEventListener('submit', onSubmit);
      BeSafe.util.byId('report-use-loc').addEventListener('click', useMyLocation);
      BeSafe.util.byId('report-pick').addEventListener('click', togglePick);
      BeSafe.util.byId('report-note').addEventListener('input', updateCounter);
      BeSafe.util.byId('map-locate').addEventListener('click', locateMe);
      var demo = BeSafe.util.byId('show-demo');
      demo.checked = showDemo();
      demo.addEventListener('change', onDemoToggle);
      updateCounter();
      refresh();
    } catch (e) {
      BeSafe.util.notify('The reports screen could not start.', 'error');
    }
  }

  BeSafe.reports = {
    TYPES: TYPES,
    TTL_MS: TTL_MS,
    init: init,
    list: list,
    all: all,
    add: add,
    remove: remove,
    refresh: refresh
  };
})();
