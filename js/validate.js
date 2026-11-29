/*
 * BeSafe - validate.js
 * Pure input validators shared by the browser app and Node tests.
 */
(function (root) {
  'use strict';

  function validateName(value) {
    try {
      return typeof value === 'string' &&
        /^\p{L}[\p{L} .'-]{1,49}$/u.test(value.trim());
    } catch (e) {
      return false;
    }
  }

  function validatePhone(value) {
    try {
      return typeof value === 'string' && /^\+?\d{10,15}$/.test(value.trim());
    } catch (e) {
      return false;
    }
  }

  function validateEmail(value) {
    try {
      return typeof value === 'string' &&
        /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
    } catch (e) {
      return false;
    }
  }

  function validateContact(contact) {
    try {
      return Boolean(contact && validateName(contact.name) &&
        validatePhone(contact.phone) &&
        validateEmail(contact.email) &&
        (contact.priority === undefined ||
          (Number.isInteger(Number(contact.priority)) &&
            Number(contact.priority) >= 1 && Number(contact.priority) <= 5)));
    } catch (e) {
      return false;
    }
  }

  function canAddContact(currentCount, maximum) {
    try {
      return Number.isInteger(currentCount) && Number.isInteger(maximum) &&
        currentCount >= 0 && maximum > 0 && currentCount < maximum;
    } catch (e) {
      return false;
    }
  }

  var api = {
    validateName: validateName,
    validatePhone: validatePhone,
    validateEmail: validateEmail,
    validateContact: validateContact,
    canAddContact: canAddContact
  };

  root.Validate = api;
  root.validateName = validateName;
  root.validatePhone = validatePhone;
  root.validateEmail = validateEmail;
  root.validateContact = validateContact;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
