'use strict';

const crypto = require('node:crypto');

function cleanText(value, maxLength) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function validEmail(value) {
  return typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

function validPhone(value) {
  return typeof value === 'string' && /^\+?\d{10,15}$/.test(value);
}

function validateContacts(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 5) {
    throw new Error('Add between one and five trusted contacts.');
  }
  const contacts = value.map((item, index) => {
    const contact = item || {};
    const priority = Number(contact.priority);
    if (!cleanText(contact.name, 50) || !validEmail(cleanText(contact.email, 100)) ||
        !validPhone(cleanText(contact.phone, 16)) || !Number.isInteger(priority) ||
        priority < 1 || priority > 5) {
      throw new Error('A trusted contact has invalid or incomplete details.');
    }
    return {
      id: cleanText(contact.id, 100) || `contact-${index + 1}`,
      name: cleanText(contact.name, 50),
      email: cleanText(contact.email, 100).toLowerCase(),
      phone: cleanText(contact.phone, 16),
      priority
    };
  });
  if (new Set(contacts.map((contact) => contact.email)).size !== contacts.length) {
    throw new Error('Trusted contacts must have unique email addresses.');
  }
  return contacts.sort((a, b) => a.priority - b.priority);
}

function validateLocation(value) {
  if (value === null || value === undefined) return null;
  const { lat, lng, accuracy } = value;
  if (typeof lat !== 'number' || !Number.isFinite(lat) || Math.abs(lat) > 90 ||
      typeof lng !== 'number' || !Number.isFinite(lng) || Math.abs(lng) > 180) {
    throw new Error('The supplied location is invalid.');
  }
  return {
    lat,
    lng,
    accuracy: Number.isFinite(accuracy) ? Math.max(0, Math.min(accuracy, 100000)) : 0
  };
}

function tokenDigest(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function sameDigest(first, second) {
  if (typeof first !== 'string' || typeof second !== 'string' ||
      first.length !== second.length) return false;
  return crypto.timingSafeEqual(Buffer.from(first, 'hex'), Buffer.from(second, 'hex'));
}

function twilioStatusName(status) {
  if (status === 'initiated' || status === 'queued') return 'Initiated';
  if (status === 'ringing') return 'Ringing';
  if (status === 'in-progress' || status === 'answered' || status === 'completed') return 'Answered';
  if (['busy', 'no-answer', 'failed', 'canceled'].includes(status)) return 'Failed';
  return '';
}

module.exports = {
  cleanText,
  validEmail,
  validPhone,
  validateContacts,
  validateLocation,
  tokenDigest,
  sameDigest,
  twilioStatusName
};
