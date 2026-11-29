'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  validateName,
  validatePhone,
  validateEmail,
  validateContact,
  canAddContact
} = require('../js/validate.js');

test('validates names', function () {
  assert.equal(validateName('Alex Smith'), true);
  assert.equal(validateName("O'Neil"), true);
  assert.equal(validateName('A'), false);
  assert.equal(validateName('Alex4'), false);
});

test('validates phone numbers', function () {
  assert.equal(validatePhone('+12345678901'), true);
  assert.equal(validatePhone('1234567890'), true);
  assert.equal(validatePhone('12345'), false);
  assert.equal(validatePhone('+12 345678901'), false);
});

test('validates email addresses', function () {
  assert.equal(validateEmail('person@example.com'), true);
  assert.equal(validateEmail('person@localhost'), false);
  assert.equal(validateEmail('not an email'), false);
});

test('validates contacts and the five-contact limit', function () {
  assert.equal(validateContact({
    name: 'Alex Smith',
    phone: '1234567890',
    email: 'alex@example.com'
  }), true);
  assert.equal(validateContact({
    name: 'Alex Smith',
    phone: '12345',
    email: 'alex@example.com'
  }), false);
  assert.equal(validateContact({
    name: 'Alex Smith',
    phone: '1234567890',
    email: 'alex@example.com',
    priority: 2
  }), true);
  assert.equal(validateContact({
    name: 'Alex Smith',
    phone: '1234567890',
    email: 'alex@example.com',
    priority: 6
  }), false);
  assert.equal(validateContact({ name: 'Alex Smith', phone: '1234567890', email: '' }), false);
  assert.equal(canAddContact(4, 5), true);
  assert.equal(canAddContact(5, 5), false);
});
