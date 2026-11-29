/*
 * BeSafe - contacts.js
 * Emergency contacts: add, edit, delete (max 5), validation, SMS links,
 * and the user's own name used in alerts.
 */
(function () {
  'use strict';

  var BeSafe = (window.BeSafe = window.BeSafe || {});
  var KEY = 'contacts';
  var NAME_KEY = 'user_name';
  var MAX = 5;
  var NAME_RE = /^[\p{L}][\p{L} .'-]{1,49}$/u;
  var PHONE_RE = /^\+?\d{10,15}$/;
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var editingId = null;
  var pendingDelete = { id: null, timer: null };

  /* ---------- Data ---------- */

  function list() {
    try {
      var items = BeSafe.storage.get(KEY, []);
      if (!Array.isArray(items)) return [];
      return items.filter(function (c) {
        return c && typeof c.id === 'string' && typeof c.name === 'string' && typeof c.phone === 'string';
      });
    } catch (e) {
      BeSafe.util.notify('Contacts could not be loaded.', 'error');
      return [];
    }
  }

  function saveAll(items) {
    try {
      return BeSafe.storage.set(KEY, items);
    } catch (e) {
      BeSafe.util.notify('Contacts could not be saved.', 'error');
      return false;
    }
  }

  function normalizePhone(phone) {
    try {
      return String(phone || '').replace(/[\s\-().]/g, '');
    } catch (e) {
      return '';
    }
  }

  function clean(data) {
    try {
      return {
        name: String(data.name || '').trim().replace(/\s+/g, ' '),
        phone: normalizePhone(data.phone),
        email: String(data.email || '').trim().toLowerCase()
      };
    } catch (e) {
      return { name: '', phone: '', email: '' };
    }
  }

  /* Returns { ok, errors: { name, phone, email }, data } */
  function validate(data, ignoreId) {
    try {
      var c = clean(data);
      var errors = {};
      var others = list().filter(function (x) { return x.id !== ignoreId; });

      if (!c.name) errors.name = 'Enter a name.';
      else if (!NAME_RE.test(c.name)) errors.name = 'Use 2 to 50 letters. Spaces, dots, hyphens and apostrophes are allowed.';

      if (!c.phone) errors.phone = 'Enter a phone number.';
      else if (!PHONE_RE.test(c.phone)) errors.phone = 'Use 10 to 15 digits. You can start with + and a country code.';
      else if (others.some(function (x) { return x.phone === c.phone; })) errors.phone = 'This number is already saved.';

      if (c.email) {
        if (c.email.length > 100 || !EMAIL_RE.test(c.email)) errors.email = 'Enter a valid email, for example name@example.com.';
        else if (others.some(function (x) { return x.email === c.email; })) errors.email = 'This email is already saved.';
      }

      return { ok: Object.keys(errors).length === 0, errors: errors, data: c };
    } catch (e) {
      return { ok: false, errors: { name: 'The contact could not be checked. Try again.' }, data: null };
    }
  }

  function add(data) {
    try {
      var items = list();
      if (items.length >= MAX) {
        return { ok: false, errors: { name: 'You can save up to ' + MAX + ' contacts.' } };
      }
      var v = validate(data, null);
      if (!v.ok) return v;
      items.push({ id: BeSafe.util.uid(), name: v.data.name, phone: v.data.phone, email: v.data.email });
      if (!saveAll(items)) return { ok: false, errors: { name: 'The contact could not be saved.' } };
      return { ok: true };
    } catch (e) {
      return { ok: false, errors: { name: 'The contact could not be added.' } };
    }
  }

  function update(id, data) {
    try {
      var items = list();
      var index = items.findIndex(function (c) { return c.id === id; });
      if (index === -1) return { ok: false, errors: { name: 'This contact no longer exists.' } };
      var v = validate(data, id);
      if (!v.ok) return v;
      items[index] = { id: id, name: v.data.name, phone: v.data.phone, email: v.data.email };
      if (!saveAll(items)) return { ok: false, errors: { name: 'The contact could not be saved.' } };
      return { ok: true };
    } catch (e) {
      return { ok: false, errors: { name: 'The contact could not be updated.' } };
    }
  }

  function remove(id) {
    try {
      return saveAll(list().filter(function (c) { return c.id !== id; }));
    } catch (e) {
      BeSafe.util.notify('The contact could not be deleted.', 'error');
      return false;
    }
  }

  function getUserName() {
    try {
      var name = BeSafe.storage.get(NAME_KEY, '');
      return typeof name === 'string' ? name : '';
    } catch (e) {
      return '';
    }
  }

  function displayName() {
    try {
      return getUserName() || 'A BeSafe user';
    } catch (e) {
      return 'A BeSafe user';
    }
  }

  /* sms: link to every saved contact. "?&body=" works on both Android and iOS. */
  function smsLink(body) {
    try {
      var phones = list().map(function (c) { return c.phone; });
      return 'sms:' + phones.join(',') + '?&body=' + encodeURIComponent(body || '');
    } catch (e) {
      return 'sms:';
    }
  }

  /* ---------- UI ---------- */

  function setFieldError(field, message) {
    try {
      var input = BeSafe.util.byId('contact-' + field);
      var err = BeSafe.util.byId('err-contact-' + field);
      if (!input || !err) return;
      err.textContent = message || '';
      err.hidden = !message;
      if (message) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    } catch (e) {
      /* Field errors are a hint only. */
    }
  }

  function showErrors(errors) {
    try {
      var fields = ['name', 'phone', 'email'];
      var firstInvalid = null;
      fields.forEach(function (f) {
        setFieldError(f, errors && errors[f]);
        if (errors && errors[f] && !firstInvalid) firstInvalid = f;
      });
      if (firstInvalid) {
        var input = BeSafe.util.byId('contact-' + firstInvalid);
        if (input) input.focus();
      }
    } catch (e) {
      BeSafe.util.notify('Please check the contact details.', 'error');
    }
  }

  function resetForm() {
    try {
      editingId = null;
      var form = BeSafe.util.byId('contact-form');
      if (form) form.reset();
      showErrors({});
      BeSafe.util.byId('contact-form-title').textContent = 'Add contact';
      BeSafe.util.byId('contact-save').textContent = 'Save contact';
      BeSafe.util.byId('contact-cancel').hidden = true;
      updateFormState();
    } catch (e) {
      BeSafe.util.notify('The contact form could not be reset.', 'error');
    }
  }

  function startEdit(id) {
    try {
      var c = list().find(function (x) { return x.id === id; });
      if (!c) {
        BeSafe.util.notify('This contact no longer exists.', 'error');
        render();
        return;
      }
      editingId = id;
      BeSafe.util.byId('contact-name').value = c.name;
      BeSafe.util.byId('contact-phone').value = c.phone;
      BeSafe.util.byId('contact-email').value = c.email || '';
      BeSafe.util.byId('contact-form-title').textContent = 'Edit contact';
      BeSafe.util.byId('contact-save').textContent = 'Save changes';
      BeSafe.util.byId('contact-cancel').hidden = false;
      showErrors({});
      updateFormState();
      var form = BeSafe.util.byId('contact-form');
      if (form && form.scrollIntoView) form.scrollIntoView({ block: 'start' });
      BeSafe.util.byId('contact-name').focus();
    } catch (e) {
      BeSafe.util.notify('The contact could not be opened for editing.', 'error');
    }
  }

  function requestDelete(id, button) {
    try {
      if (pendingDelete.id === id) {
        window.clearTimeout(pendingDelete.timer);
        pendingDelete.id = null;
        if (remove(id)) {
          if (editingId === id) resetForm();
          BeSafe.util.notify('Contact deleted.', 'success');
          render();
        }
        return;
      }
      if (pendingDelete.timer) window.clearTimeout(pendingDelete.timer);
      render();
      pendingDelete.id = id;
      var fresh = document.querySelector('[data-delete-id="' + id + '"]') || button;
      fresh.textContent = 'Tap again to delete';
      fresh.classList.add('btn--warn');
      fresh.focus();
      pendingDelete.timer = window.setTimeout(cancelDelete, 4000);
    } catch (e) {
      BeSafe.util.notify('The contact could not be deleted.', 'error');
    }
  }

  function cancelDelete() {
    try {
      pendingDelete.id = null;
      pendingDelete.timer = null;
      render();
    } catch (e) {
      /* Re-render failed; the list will refresh on the next change. */
    }
  }

  function updateFormState() {
    try {
      var full = list().length >= MAX && !editingId;
      var save = BeSafe.util.byId('contact-save');
      var note = BeSafe.util.byId('contact-limit');
      ['contact-name', 'contact-phone', 'contact-email'].forEach(function (id) {
        BeSafe.util.byId(id).disabled = full;
      });
      save.disabled = full;
      note.hidden = !full;
    } catch (e) {
      /* Form state is cosmetic; validation still enforces the limit. */
    }
  }

  function buildItem(c) {
    try {
      var li = document.createElement('li');
      li.className = 'contact-item';

      var info = document.createElement('div');
      info.className = 'contact-info';
      var name = document.createElement('p');
      name.className = 'contact-name';
      name.textContent = c.name;
      var phone = document.createElement('p');
      phone.className = 'contact-meta';
      phone.textContent = c.phone;
      var email = document.createElement('p');
      email.className = 'contact-meta';
      email.textContent = c.email || 'No email (SMS only)';
      info.appendChild(name);
      info.appendChild(phone);
      info.appendChild(email);

      var actions = document.createElement('div');
      actions.className = 'contact-actions';
      var edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'btn btn--secondary';
      edit.textContent = 'Edit';
      edit.setAttribute('aria-label', 'Edit ' + c.name);
      edit.addEventListener('click', function () { startEdit(c.id); });
      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'btn btn--secondary';
      del.textContent = 'Delete';
      del.setAttribute('aria-label', 'Delete ' + c.name);
      del.setAttribute('data-delete-id', c.id);
      del.addEventListener('click', function () { requestDelete(c.id, del); });
      actions.appendChild(edit);
      actions.appendChild(del);

      li.appendChild(info);
      li.appendChild(actions);
      return li;
    } catch (e) {
      var fallback = document.createElement('li');
      fallback.textContent = 'This contact could not be shown.';
      return fallback;
    }
  }

  function render() {
    try {
      var items = list();
      var ul = BeSafe.util.byId('contact-list');
      var empty = BeSafe.util.byId('contact-empty');
      var count = BeSafe.util.byId('contact-count');
      ul.textContent = '';
      items.forEach(function (c) { ul.appendChild(buildItem(c)); });
      empty.hidden = items.length > 0;
      count.textContent = items.length + ' of ' + MAX;
      updateFormState();
      updateSosHint();
    } catch (e) {
      BeSafe.util.notify('The contact list could not be shown.', 'error');
    }
  }

  function updateSosHint() {
    try {
      var hint = BeSafe.util.byId('sos-contact-hint');
      if (!hint) return;
      var items = list();
      if (items.length === 0) {
        hint.textContent = 'No emergency contacts yet. Add them in Contacts so SOS can reach someone.';
        hint.className = 'hint hint--warn';
      } else {
        hint.textContent = 'SOS will alert ' + items.length + (items.length === 1 ? ' contact.' : ' contacts.');
        hint.className = 'hint';
      }
    } catch (e) {
      /* Hint text is not critical. */
    }
  }

  function onSubmit(event) {
    try {
      event.preventDefault();
      var data = {
        name: BeSafe.util.byId('contact-name').value,
        phone: BeSafe.util.byId('contact-phone').value,
        email: BeSafe.util.byId('contact-email').value
      };
      var wasEditing = Boolean(editingId);
      var result = wasEditing ? update(editingId, data) : add(data);
      if (!result.ok) {
        showErrors(result.errors);
        return;
      }
      resetForm();
      render();
      BeSafe.util.notify(wasEditing ? 'Contact updated.' : 'Contact saved.', 'success');
    } catch (e) {
      BeSafe.util.notify('The contact could not be saved. Try again.', 'error');
    }
  }

  function onNameSubmit(event) {
    try {
      event.preventDefault();
      var input = BeSafe.util.byId('user-name');
      var err = BeSafe.util.byId('err-user-name');
      var value = String(input.value || '').trim().replace(/\s+/g, ' ');
      if (value && !NAME_RE.test(value)) {
        err.textContent = 'Use 2 to 50 letters. Spaces, dots, hyphens and apostrophes are allowed.';
        err.hidden = false;
        input.setAttribute('aria-invalid', 'true');
        input.focus();
        return;
      }
      err.hidden = true;
      input.removeAttribute('aria-invalid');
      input.value = value;
      if (BeSafe.storage.set(NAME_KEY, value)) {
        BeSafe.util.notify(value ? 'Your name is saved.' : 'Your name is cleared.', 'success');
      }
    } catch (e) {
      BeSafe.util.notify('Your name could not be saved.', 'error');
    }
  }

  function init() {
    try {
      BeSafe.util.byId('contact-form').addEventListener('submit', onSubmit);
      BeSafe.util.byId('contact-cancel').addEventListener('click', resetForm);
      BeSafe.util.byId('user-name-form').addEventListener('submit', onNameSubmit);
      BeSafe.util.byId('user-name').value = getUserName();
      render();
    } catch (e) {
      BeSafe.util.notify('The contacts screen could not start.', 'error');
    }
  }

  BeSafe.contacts = {
    MAX: MAX,
    init: init,
    list: list,
    add: add,
    update: update,
    remove: remove,
    validate: validate,
    smsLink: smsLink,
    getUserName: getUserName,
    displayName: displayName,
    render: render
  };
})();
