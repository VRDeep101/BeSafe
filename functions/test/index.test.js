'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const domain = require('../domain.js');

test('orders validated contacts by priority and rejects invalid phone numbers', function () {
  const ordered = domain.validateContacts([
    { name: 'Sam', email: 'sam@example.com', phone: '+12345678901', priority: 2 },
    { name: 'Lee', email: 'lee@example.com', phone: '12345678901', priority: 1 }
  ]);
  assert.deepEqual(ordered.map((contact) => contact.priority), [1, 2]);
  assert.throws(function () {
    domain.validateContacts([
      { name: 'Sam', email: 'sam@example.com', phone: 'bad', priority: 1 }
    ]);
  });
});

test('acknowledgement token hashes compare safely and call statuses normalize', function () {
  const digest = domain.tokenDigest('a'.repeat(64));
  assert.equal(domain.sameDigest(digest, domain.tokenDigest('a'.repeat(64))), true);
  assert.equal(domain.sameDigest(digest, domain.tokenDigest('b'.repeat(64))), false);
  assert.equal(domain.twilioStatusName('ringing'), 'Ringing');
  assert.equal(domain.twilioStatusName('in-progress'), 'Answered');
  assert.equal(domain.twilioStatusName('no-answer'), 'Failed');
});
