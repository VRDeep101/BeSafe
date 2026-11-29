/*
 * BeSafe - contacts.js
 * Stores up to five emergency contacts in Firestore or guest local storage.
 */
(function () {
  'use strict';

  var BeSafe = (window.BeSafe = window.BeSafe || {});
  var LOCAL_KEY = 'sr_contacts';
  var NAME_KEY = 'sr_user_name';
  var MAX_CONTACTS = 5;
  var editingId = null;
  var initialized = false;

  function getAuthUser() {
    try {
      if (window.Auth && window.Auth.currentUser) {
        return window.Auth.currentUser.isAnonymous ? null : window.Auth.currentUser;
      }
      if (window.firebase && typeof window.firebase.auth === 'function') {
        var user = window.firebase.auth().currentUser || null;
        return user && !user.isAnonymous ? user : null;
      }
      return null;
    } catch (e) {
      throw new Error('Your sign-in status could not be checked.');
    }
  }

  function collectionFor(user) {
    try {
      if (!user || !user.uid || !window.firebase ||
          typeof window.firebase.firestore !== 'function') {
        throw new Error('Firebase is not available for your account.');
      }
      return window.firebase.firestore().collection('users').doc(user.uid).collection('contacts');
    } catch (e) {
      throw new Error('Your account contacts could not connect to Firestore.');
    }
  }

  function cleanContact(contact) {
    try {
      return {
        name: String(contact && contact.name || '').trim().replace(/\s+/g, ' '),
        phone: String(contact && contact.phone || '').trim(),
        email: String(contact && contact.email || '').trim().toLowerCase(),
        priority: contact && Number.isInteger(Number(contact.priority)) &&
          Number(contact.priority) >= 1 && Number(contact.priority) <= 5
          ? Number(contact.priority)
          : 3
      };
    } catch (e) {
      throw new Error('Contact details could not be read.');
    }
  }

  function validationMessage(contact) {
    try {
      var validation = window.Validate;
      if (!validation) throw new Error('Contact validation is unavailable.');
      if (!validation.validateName(contact.name)) return 'Enter a valid name using 2 to 50 letters.';
      if (!validation.validatePhone(contact.phone)) return 'Enter 10 to 15 digits, with an optional leading +.';
      if (!validation.validateEmail(contact.email)) return 'Enter a valid email address.';
      return '';
    } catch (e) {
      throw new Error(e.message || 'Contact details could not be validated.');
    }
  }

  function readLocal() {
    try {
      var raw = window.localStorage.getItem(LOCAL_KEY);
      var contacts = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(contacts)) throw new Error('Saved contacts are not in a valid format.');
      return contacts.filter(function (contact) {
        return contact && typeof contact.id === 'string' &&
          window.Validate.validateContact(contact);
      });
    } catch (e) {
      throw new Error('Saved contacts could not be read from this device.');
    }
  }

  function writeLocal(contacts) {
    try {
      window.localStorage.setItem(LOCAL_KEY, JSON.stringify(contacts));
      return true;
    } catch (e) {
      throw new Error('Contacts could not be saved on this device. Check browser storage.');
    }
  }

  function fromSnapshot(documentSnapshot) {
    try {
      var data = documentSnapshot.data() || {};
      return {
        id: documentSnapshot.id,
        name: data.name || '',
        phone: data.phone || '',
        email: data.email || '',
        priority: Number.isInteger(data.priority) && data.priority >= 1 && data.priority <= 5
          ? data.priority
          : 3
      };
    } catch (e) {
      throw new Error('A saved account contact could not be read.');
    }
  }

  async function list() {
    try {
      var user = getAuthUser();
      if (!user) return readLocal().sort(function (a, b) {
        return (a.priority || 3) - (b.priority || 3);
      });
      var snapshot = await collectionFor(user).get();
      return snapshot.docs.map(fromSnapshot).filter(function (contact) {
        return window.Validate.validateContact(contact);
      }).sort(function (a, b) { return a.priority - b.priority; });
    } catch (e) {
      throw new Error(e.message || 'Contacts could not be loaded.');
    }
  }

  async function add(contactData) {
    try {
      var contact = cleanContact(contactData);
      var error = validationMessage(contact);
      if (error) throw new Error(error);

      var contacts = await list();
      if (!window.Validate.canAddContact(contacts.length, MAX_CONTACTS)) {
        throw new Error('You can save up to 5 trusted contacts.');
      }
      var duplicate = contacts.some(function (item) {
        return item.phone === contact.phone ||
          (contact.email && item.email && item.email.toLowerCase() === contact.email);
      });
      if (duplicate) throw new Error('This phone number or email is already saved.');

      contact.id = BeSafe.util.uid();
      var user = getAuthUser();
      if (user) {
        await collectionFor(user).doc(contact.id).set({
          name: contact.name,
          phone: contact.phone,
          email: contact.email,
          priority: contact.priority
        });
      } else {
        contacts.push(contact);
        writeLocal(contacts);
      }
      await render();
      return contact;
    } catch (e) {
      throw new Error(e.message || 'The contact could not be saved.');
    }
  }

  async function update(id, contactData) {
    try {
      if (!id) throw new Error('Choose a contact to edit.');
      var contact = cleanContact(contactData);
      var error = validationMessage(contact);
      if (error) throw new Error(error);
      var contacts = await list();
      var existing = contacts.find(function (item) { return item.id === id; });
      if (!existing) throw new Error('This contact could not be found.');
      var duplicate = contacts.some(function (item) {
        return item.id !== id && (item.phone === contact.phone ||
          (contact.email && item.email && item.email.toLowerCase() === contact.email));
      });
      if (duplicate) throw new Error('This phone number or email is already saved.');

      contact.id = id;
      var user = getAuthUser();
      if (user) {
        await collectionFor(user).doc(id).set({
          name: contact.name,
          phone: contact.phone,
          email: contact.email,
          priority: contact.priority
        });
      } else {
        writeLocal(contacts.map(function (item) {
          return item.id === id ? contact : item;
        }));
      }
      await render();
      return contact;
    } catch (e) {
      throw new Error(e.message || 'The contact could not be updated.');
    }
  }

  async function remove(id) {
    try {
      if (!id) throw new Error('Choose a contact to delete.');
      var user = getAuthUser();
      if (user) {
        await collectionFor(user).doc(id).delete();
      } else {
        var contacts = await list();
        writeLocal(contacts.filter(function (item) { return item.id !== id; }));
      }
      if (editingId === id) resetForm();
      await render();
      return true;
    } catch (e) {
      throw new Error(e.message || 'The contact could not be deleted.');
    }
  }

  function getUserName() {
    try {
      return String(window.localStorage.getItem(NAME_KEY) || '');
    } catch (e) {
      throw new Error('Your saved name could not be read.');
    }
  }

  function saveUserName(name) {
    try {
      var value = String(name || '').trim().replace(/\s+/g, ' ');
      if (value && !window.Validate.validateName(value)) {
        throw new Error('Enter a valid name using 2 to 50 letters.');
      }
      window.localStorage.setItem(NAME_KEY, value);
      return value;
    } catch (e) {
      throw new Error(e.message || 'Your name could not be saved.');
    }
  }

  function smsLink(message, contacts) {
    try {
      var recipients = (contacts || []).map(function (contact) {
        return contact.phone;
      }).filter(Boolean);
      var separator = /iPhone|iPad|iPod/i.test(navigator.userAgent) ? ';' : ',';
      return 'sms:' + recipients.join(separator) + '?body=' + encodeURIComponent(message || '');
    } catch (e) {
      throw new Error('The SMS link could not be created.');
    }
  }

  function setStatus(message) {
    try {
      var status = document.getElementById('contact-status');
      if (status) status.textContent = message || '';
    } catch (e) {
      throw new Error('Contact status could not be displayed.');
    }
  }

  function showFieldError(field, message) {
    try {
      var input = document.getElementById('contact-' + field);
      var error = document.getElementById('err-contact-' + field);
      if (!input || !error) return;
      error.textContent = message || '';
      error.hidden = !message;
      if (message) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    } catch (e) {
      throw new Error('Contact validation feedback could not be shown.');
    }
  }

  function resetForm() {
    try {
      var form = document.getElementById('form-contact');
      if (form) form.reset();
      editingId = null;
      document.getElementById('contact-form-title').textContent = 'Add contact';
      document.getElementById('contact-save').textContent = 'Save contact';
      document.getElementById('contact-cancel').hidden = true;
      ['name', 'phone', 'email'].forEach(function (field) {
        showFieldError(field, '');
      });
    } catch (e) {
      throw new Error('The contact form could not be reset.');
    }
  }

  function renderContact(contact) {
    try {
      var item = document.createElement('li');
      item.className = 'contact-item';
      var info = document.createElement('div');
      info.className = 'contact-info';
      var name = document.createElement('p');
      name.className = 'contact-name';
      name.textContent = contact.name;
      var phone = document.createElement('p');
      phone.className = 'contact-meta';
      phone.textContent = contact.phone;
      var email = document.createElement('p');
      email.className = 'contact-meta';
      email.textContent = contact.email || 'No email address';
      info.appendChild(name);
      var priority = document.createElement('p');
      priority.className = 'contact-meta';
      priority.textContent = 'Call priority ' + (contact.priority || 3);
      info.appendChild(phone);
      info.appendChild(email);
      info.appendChild(priority);

      var actions = document.createElement('div');
      actions.className = 'contact-actions';
      var editButton = document.createElement('button');
      editButton.type = 'button';
      editButton.className = 'btn btn--secondary';
      editButton.textContent = 'Edit';
      editButton.setAttribute('data-contact-edit', contact.id);
      editButton.setAttribute('aria-label', 'Edit ' + contact.name);
      var deleteButton = document.createElement('button');
      deleteButton.type = 'button';
      deleteButton.className = 'btn btn--secondary';
      deleteButton.textContent = 'Delete';
      deleteButton.setAttribute('data-contact-delete', contact.id);
      deleteButton.setAttribute('aria-label', 'Delete ' + contact.name);
      actions.appendChild(editButton);
      actions.appendChild(deleteButton);
      item.appendChild(info);
      item.appendChild(actions);
      return item;
    } catch (e) {
      throw new Error('A contact could not be displayed.');
    }
  }

  async function render() {
    try {
      var contacts = await list();
      var listElement = document.getElementById('list-contacts');
      var empty = document.getElementById('contact-empty');
      var count = document.getElementById('contact-count');
      var limit = document.getElementById('contact-limit');
      if (!listElement) return contacts;
      listElement.textContent = '';
      contacts.forEach(function (contact) {
        listElement.appendChild(renderContact(contact));
      });
      if (empty) empty.hidden = contacts.length > 0;
      if (count) count.textContent = contacts.length + ' of ' + MAX_CONTACTS;
      if (limit) limit.hidden = contacts.length < MAX_CONTACTS;
      var hint = document.getElementById('sos-contact-hint');
      if (hint) hint.textContent = contacts.length
        ? 'SOS will contact ' + contacts.length + (contacts.length === 1 ? ' trusted person.' : ' trusted people.')
        : 'Add an emergency contact before using SOS.';
      return contacts;
    } catch (e) {
      setStatus(e.message || 'Contacts could not be displayed.');
      throw new Error(e.message || 'Contacts could not be displayed.');
    }
  }

  function readForm() {
    try {
      return {
        name: document.getElementById('contact-name').value,
        phone: document.getElementById('contact-phone').value,
        email: document.getElementById('contact-email').value,
        priority: Number(document.getElementById('contact-priority').value)
      };
    } catch (e) {
      throw new Error('Contact details could not be read from the form.');
    }
  }

  async function onSubmit(event) {
    try {
      event.preventDefault();
      var data = readForm();
      var contact = editingId ? await update(editingId, data) : await add(data);
      resetForm();
      setStatus(contact.name + ' saved.');
    } catch (e) {
      setStatus(e.message || 'The contact could not be saved.');
      var message = e.message || '';
      if (/name/i.test(message)) showFieldError('name', message);
      else if (/phone|digits|number/i.test(message)) showFieldError('phone', message);
      else if (/email/i.test(message)) showFieldError('email', message);
    }
  }

  async function onListClick(event) {
    try {
      var editButton = event.target.closest('[data-contact-edit]');
      var deleteButton = event.target.closest('[data-contact-delete]');
      if (!editButton && !deleteButton) return;
      var id = (editButton || deleteButton).getAttribute(
        editButton ? 'data-contact-edit' : 'data-contact-delete'
      );
      if (editButton) {
        var contact = (await list()).find(function (item) { return item.id === id; });
        if (!contact) throw new Error('This contact could not be found.');
        editingId = id;
        document.getElementById('contact-name').value = contact.name;
        document.getElementById('contact-phone').value = contact.phone;
        document.getElementById('contact-email').value = contact.email || '';
        document.getElementById('contact-priority').value = String(contact.priority || 3);
        document.getElementById('contact-form-title').textContent = 'Edit contact';
        document.getElementById('contact-save').textContent = 'Save changes';
        document.getElementById('contact-cancel').hidden = false;
        document.getElementById('contact-name').focus();
      } else {
        await remove(id);
        setStatus('Contact deleted.');
      }
    } catch (e) {
      setStatus(e.message || 'The contact action could not be completed.');
    }
  }

  function onNameSubmit(event) {
    try {
      event.preventDefault();
      var input = document.getElementById('user-name');
      var error = document.getElementById('err-user-name');
      var name = saveUserName(input.value);
      input.removeAttribute('aria-invalid');
      if (error) error.hidden = true;
      setStatus(name ? 'Your name is saved for alerts.' : 'Your name is cleared.');
    } catch (e) {
      var fieldError = document.getElementById('err-user-name');
      if (fieldError) {
        fieldError.textContent = e.message;
        fieldError.hidden = false;
      }
      var input = document.getElementById('user-name');
      if (input) input.setAttribute('aria-invalid', 'true');
    }
  }

  async function init() {
    try {
      if (initialized) return;
      initialized = true;
      var form = document.getElementById('form-contact');
      var listElement = document.getElementById('list-contacts');
      if (form) form.addEventListener('submit', onSubmit);
      if (listElement) listElement.addEventListener('click', onListClick);
      var cancel = document.getElementById('contact-cancel');
      if (cancel) cancel.addEventListener('click', resetForm);
      var nameForm = document.getElementById('user-name-form');
      if (nameForm) nameForm.addEventListener('submit', onNameSubmit);
      var nameInput = document.getElementById('user-name');
      if (nameInput) nameInput.value = getUserName();
      if (window.Auth && typeof window.Auth.onChange === 'function') {
        window.Auth.onChange(function (user) {
          render().catch(function () {});
        });
      }
      await render();
    } catch (e) {
      setStatus(e.message || 'The contacts screen could not start.');
    }
  }

  var api = {
    MAX: MAX_CONTACTS,
    init: init,
    list: list,
    add: add,
    update: update,
    edit: update,
    remove: remove,
    delete: remove,
    validate: function (contact) {
      try {
        var cleaned = cleanContact(contact);
        return { ok: !validationMessage(cleaned), errors: validationMessage(cleaned) };
      } catch (e) {
        return { ok: false, errors: e.message };
      }
    },
    getUserName: getUserName,
    saveUserName: saveUserName,
    displayName: function () {
      try {
        return getUserName() || 'BeSafe user';
      } catch (e) {
        return 'BeSafe user';
      }
    },
    smsLink: smsLink,
    render: render
  };
  BeSafe.contacts = api;
  window.Contacts = api;
})();
