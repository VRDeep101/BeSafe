/*
 * BeSafe - contacts.js
 * Emergency contacts CRUD (max 5), validation, SMS link builder, and user name.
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

  function list() {
    return BeSafe.util.safe(function () {
      var items = BeSafe.storage.get(KEY, []);
      if (!Array.isArray(items)) return [];
      return items.filter(function (c) {
        return c && typeof c.id === 'string' && typeof c.name === 'string' && typeof c.phone === 'string';
      });
    }, [], 'Contacts could not be loaded.');
  }

  function saveAll(items) {
    return BeSafe.util.safe(function () {
      return BeSafe.storage.set(KEY, items);
    }, false, 'Contacts could not be saved.');
  }

  function normalizePhone(phone) {
    return String(phone || '').replace(/[\s\-().]/g, '');
  }

  function clean(data) {
    return BeSafe.util.safe(function () {
      return {
        name: String(data.name || '').trim().replace(/\s+/g, ' '),
        phone: normalizePhone(data.phone),
        email: String(data.email || '').trim().toLowerCase()
      };
    }, { name: '', phone: '', email: '' });
  }

  function validate(data, ignoreId) {
    return BeSafe.util.safe(function () {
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
    }, { ok: false, errors: { name: 'The contact could not be checked. Try again.' }, data: null });
  }

  function add(data) {
    return BeSafe.util.safe(function () {
      var items = list();
      if (items.length >= MAX) {
        return { ok: false, errors: { name: 'You can save up to ' + MAX + ' contacts.' } };
      }
      var v = validate(data, null);
      if (!v.ok) return v;
      items.push({ id: BeSafe.util.uid(), name: v.data.name, phone: v.data.phone, email: v.data.email });
      if (!saveAll(items)) return { ok: false, errors: { name: 'The contact could not be saved.' } };
      return { ok: true };
    }, { ok: false, errors: { name: 'The contact could not be added.' } });
  }

  function update(id, data) {
    return BeSafe.util.safe(function () {
      var items = list();
      var index = items.findIndex(function (c) { return c.id === id; });
      if (index === -1) return { ok: false, errors: { name: 'This contact no longer exists.' } };
      var v = validate(data, id);
      if (!v.ok) return v;
      items[index] = { id: id, name: v.data.name, phone: v.data.phone, email: v.data.email };
      if (!saveAll(items)) return { ok: false, errors: { name: 'The contact could not be saved.' } };
      return { ok: true };
    }, { ok: false, errors: { name: 'The contact could not be updated.' } });
  }

  function remove(id) {
    return BeSafe.util.safe(function () {
      return saveAll(list().filter(function (c) { return c.id !== id; }));
    }, false, 'The contact could not be deleted.');
  }

  function getUserName() {
    return BeSafe.util.safe(function () {
      var name = BeSafe.storage.get(NAME_KEY, '');
      return typeof name === 'string' ? name : '';
    }, '');
  }

  function displayName() {
    return getUserName() || 'A BeSafe user';
  }

  /* "?&body=" works on both Android and iOS SMS URI handlers. */
  function smsLink(body) {
    return BeSafe.util.safe(function () {
      var phones = list().map(function (c) { return c.phone; });
      return 'sms:' + phones.join(',') + '?&body=' + encodeURIComponent(body || '');
    }, 'sms:');
  }

  function setFieldError(field, message) {
    BeSafe.util.safe(function () {
      var input = BeSafe.util.byId('contact-' + field);
      var err = BeSafe.util.byId('err-contact-' + field);
      if (!input || !err) return;
      err.textContent = message || '';
      err.hidden = !message;
      if (message) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    });
  }

  function showErrors(errors) {
    BeSafe.util.safe(function () {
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
    }, undefined, 'Please check the contact details.');
  }

  function resetForm() {
    BeSafe.util.safe(function () {
      editingId = null;
      var form = BeSafe.util.byId('contact-form');
      if (form) form.reset();
      showErrors({});
      BeSafe.util.byId('contact-form-title').textContent = 'Add contact';
      BeSafe.util.byId('contact-save').textContent = 'Save contact';
      BeSafe.util.byId('contact-cancel').hidden = true;
      updateFormState();
    }, undefined, 'The contact form could not be reset.');
  }

  function startEdit(id) {
    BeSafe.util.safe(function () {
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
    }, undefined, 'The contact could not be opened for editing.');
  }

  function cancelDelete() {
    BeSafe.util.safe(function () {
      pendingDelete.id = null;
      pendingDelete.timer = null;
      render();
    });
  }

  function requestDelete(id, button) {
    BeSafe.util.safe(function () {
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
    }, undefined, 'The contact could not be deleted.');
  }

  function updateFormState() {
    BeSafe.util.safe(function () {
      var full = list().length >= MAX && !editingId;
      ['contact-name', 'contact-phone', 'contact-email'].forEach(function (id) {
        BeSafe.util.byId(id).disabled = full;
      });
      BeSafe.util.byId('contact-save').disabled = full;
      BeSafe.util.byId('contact-limit').hidden = !full;
    });
  }

  function createActionButton(text, ariaLabel, onClick) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn--secondary';
    btn.textContent = text;
    btn.setAttribute('aria-label', ariaLabel);
    btn.addEventListener('click', onClick);
    return btn;
  }

  function appendParagraph(parent, className, text) {
    var p = document.createElement('p');
    p.className = className;
    p.textContent = text;
    parent.appendChild(p);
  }

  function buildItem(c) {
    return BeSafe.util.safe(function () {
      var li = document.createElement('li');
      li.className = 'contact-item';

      var info = document.createElement('div');
      info.className = 'contact-info';
      appendParagraph(info, 'contact-name', c.name);
      appendParagraph(info, 'contact-meta', c.phone);
      appendParagraph(info, 'contact-meta', c.email || 'No email (SMS only)');

      var actions = document.createElement('div');
      actions.className = 'contact-actions';
      var edit = createActionButton('Edit', 'Edit ' + c.name, function () { startEdit(c.id); });
      var del = createActionButton('Delete', 'Delete ' + c.name, function () { requestDelete(c.id, del); });
      del.setAttribute('data-delete-id', c.id);
      actions.appendChild(edit);
      actions.appendChild(del);

      li.appendChild(info);
      li.appendChild(actions);
      return li;
    }, (function () {
      var fallback = document.createElement('li');
      fallback.textContent = 'This contact could not be shown.';
      return fallback;
    })());
  }

  function updateSosHint() {
    BeSafe.util.safe(function () {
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
    });
  }

  function render() {
    BeSafe.util.safe(function () {
      var items = list();
      var ul = BeSafe.util.byId('contact-list');
      ul.textContent = '';
      items.forEach(function (c) { ul.appendChild(buildItem(c)); });
      BeSafe.util.byId('contact-empty').hidden = items.length > 0;
      BeSafe.util.byId('contact-count').textContent = items.length + ' of ' + MAX;
      updateFormState();
      updateSosHint();
    }, undefined, 'The contact list could not be shown.');
  }

  function onSubmit(event) {
    BeSafe.util.safe(function () {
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
    }, undefined, 'The contact could not be saved. Try again.');
  }

  function onNameSubmit(event) {
    BeSafe.util.safe(function () {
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
    }, undefined, 'Your name could not be saved.');
  }

  function init() {
    BeSafe.util.safe(function () {
      BeSafe.util.byId('contact-form').addEventListener('submit', onSubmit);
      BeSafe.util.byId('contact-cancel').addEventListener('click', resetForm);
      BeSafe.util.byId('user-name-form').addEventListener('submit', onNameSubmit);
      BeSafe.util.byId('user-name').value = getUserName();
      render();
    }, undefined, 'The contacts screen could not start.');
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
  window.Contacts = BeSafe.contacts;
})();
