'use strict';

const crypto = require('node:crypto');
const admin = require('firebase-admin');
const sgMail = require('@sendgrid/mail');
const twilioSdk = require('twilio');
const { onCall, onRequest, HttpsError } = require('firebase-functions/v2/https');
const { onTaskDispatched } = require('firebase-functions/v2/tasks');
const { defineSecret, defineString } = require('firebase-functions/params');
const { getFunctions } = require('firebase-admin/functions');
const domain = require('./domain');

admin.initializeApp();

const db = admin.firestore();
const REGION = 'us-central1';
const ALERT_TTL_MS = 24 * 60 * 60 * 1000;
const ESCALATION_DELAY_SECONDS = 60;
const SENDGRID_API_KEY = defineSecret('SENDGRID_API_KEY');
const TWILIO_ACCOUNT_SID = defineSecret('TWILIO_ACCOUNT_SID');
const TWILIO_AUTH_TOKEN = defineSecret('TWILIO_AUTH_TOKEN');
const EMAIL_FROM = defineString('EMAIL_FROM');
const TWILIO_PHONE_NUMBER = defineString('TWILIO_PHONE_NUMBER');
const APP_ORIGIN = defineString('APP_ORIGIN');

const cleanText = domain.cleanText;
const validEmail = domain.validEmail;
const validPhone = domain.validPhone;

function validateContacts(value) {
  try {
    return domain.validateContacts(value);
  } catch (error) {
    throw new HttpsError('invalid-argument', error.message);
  }
}

function validateLocation(value) {
  try {
    return domain.validateLocation(value);
  } catch (error) {
    throw new HttpsError('invalid-argument', error.message);
  }
}

function htmlEscape(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[character]));
}

function functionUrl(name) {
  const projectId = process.env.GCLOUD_PROJECT || admin.app().options.projectId;
  return `https://${REGION}-${projectId}.cloudfunctions.net/${name}`;
}

const tokenDigest = domain.tokenDigest;
const sameDigest = domain.sameDigest;

function safeTrackingLink(value) {
  if (typeof value !== 'string' || !value) return '';
  try {
    const app = new URL(APP_ORIGIN.value());
    const link = new URL(value);
    const token = link.searchParams.get('track') || '';
    if (link.origin !== app.origin || !link.pathname.startsWith(app.pathname) ||
        !/^[a-f0-9]{32}$/.test(token)) return '';
    return link.toString();
  } catch (error) {
    return '';
  }
}

function event(message, type, at) {
  return { type, message, at: at || Date.now() };
}

function getTwilioClient() {
  const sid = TWILIO_ACCOUNT_SID.value();
  const token = TWILIO_AUTH_TOKEN.value();
  if (!sid || !token) throw new Error('Twilio credentials are not configured.');
  return twilioSdk(sid, token);
}

function ackEmailHtml({ alert, contact, token, alertId, contactId }) {
  const locationUrl = alert.location
    ? `https://www.google.com/maps?q=${encodeURIComponent(`${alert.location.lat},${alert.location.lng}`)}`
    : '';
  const ackUrl = `${functionUrl('acknowledgeEmergency')}?alertId=${encodeURIComponent(alertId)}` +
    `&contactId=${encodeURIComponent(contactId)}&token=${encodeURIComponent(token)}`;
  const locationButton = locationUrl
    ? `<a href="${locationUrl}" style="display:inline-block;padding:12px 18px;background:#eef2ff;color:#203a9b;text-decoration:none;border-radius:8px;font-weight:700">View Location</a>`
    : '<p>GPS location was not available when the alert was created.</p>';
  const liveLocation = alert.trackingLink
    ? `<p><a href="${alert.trackingLink}" style="display:inline-block;padding:12px 18px;background:#eef2ff;color:#203a9b;text-decoration:none;border-radius:8px;font-weight:700">View Live Location</a></p>`
    : '';
  return `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#172033;line-height:1.5">` +
    `<h1>BeSafe emergency alert</h1><p>${htmlEscape(alert.userName)} has sent an SOS alert and may need assistance.</p>` +
    `<p><strong>Message:</strong> ${htmlEscape(alert.message)}</p>` +
    `<p><strong>Emergency time:</strong> ${new Date(alert.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</p>` +
    (alert.location ? `<p><strong>Coordinates:</strong> ${alert.location.lat.toFixed(6)}, ${alert.location.lng.toFixed(6)}</p>` : '') +
    `<p><a href="${htmlEscape(ackUrl)}" style="display:inline-block;padding:12px 18px;background:#c62828;color:#fff;text-decoration:none;border-radius:8px;font-weight:700">Accept Emergency</a></p>` +
    `<p>${locationButton}</p>${liveLocation}<p>If you cannot assist, contact emergency services. This alert link expires in 24 hours.</p>` +
    `<p>BeSafe does not guarantee route safety or replace emergency services.</p></body></html>`;
}

async function updateContact(alertRef, contactId, updater, message, type) {
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(alertRef);
    if (!snapshot.exists) return;
    const data = snapshot.data();
    const contacts = Array.isArray(data.contacts) ? data.contacts : [];
    const index = contacts.findIndex((contact) => contact.id === contactId);
    if (index < 0) return;
    const nextContacts = contacts.slice();
    nextContacts[index] = updater({ ...nextContacts[index] });
    const events = Array.isArray(data.events) ? data.events.slice() : [];
    events.push(event(message, type));
    transaction.update(alertRef, { contacts: nextContacts, events });
  });
}

async function sendAlertEmail(alertRef, alert, contact, alertId, token) {
  try {
    const apiKey = SENDGRID_API_KEY.value();
    const from = EMAIL_FROM.value();
    if (!apiKey || !validEmail(from)) throw new Error('SendGrid or EMAIL_FROM is not configured.');
    sgMail.setApiKey(apiKey);
    await sgMail.send({
      to: contact.email,
      from,
      subject: `BeSafe SOS alert from ${alert.userName}`,
      text: `${alert.userName} sent an SOS alert. ${alert.message}\n` +
        `Time: ${new Date(alert.createdAt).toISOString()}\n` +
        (alert.location
          ? `Coordinates: ${alert.location.lat}, ${alert.location.lng}\n` +
            `Map: https://www.google.com/maps?q=${alert.location.lat},${alert.location.lng}\n`
          : 'GPS location unavailable.\n') +
        (alert.trackingLink ? `Live location: ${alert.trackingLink}\n` : '') +
        `Accept: ${functionUrl('acknowledgeEmergency')}?alertId=${alertId}&contactId=${contact.id}&token=${token}`,
      html: ackEmailHtml({ alert, contact, token, alertId, contactId: contact.id })
    });
    await updateContact(alertRef, contact.id, (item) => ({
      ...item,
      emailStatus: 'sent',
      emailSentAt: Date.now()
    }), `Emergency email sent to ${contact.name}.`, 'email_sent');
  } catch (error) {
    console.error('Emergency email delivery failed', {
      alertId,
      contactId: contact.id,
      message: error.message
    });
    await updateContact(alertRef, contact.id, (item) => ({
      ...item,
      emailStatus: 'failed',
      emailError: cleanText(error.message, 160)
    }), `Emergency email failed for ${contact.name}.`, 'email_failed');
  }
}

async function rateLimitEmergency(uid, ipAddress) {
  const now = Date.now();
  const ipHash = crypto.createHash('sha256').update(ipAddress || 'unknown').digest('hex');
  const uidRef = db.collection('_emergency_rate_limits').doc(`uid-${uid}`);
  const ipRef = db.collection('_emergency_rate_limits').doc(`ip-${ipHash}`);
  await db.runTransaction(async (transaction) => {
    const [uidSnapshot, ipSnapshot] = await Promise.all([
      transaction.get(uidRef),
      transaction.get(ipRef)
    ]);
    [uidSnapshot, ipSnapshot].forEach((snapshot) => {
      const lastAt = snapshot.exists ? snapshot.data().lastAt : 0;
      if (typeof lastAt === 'number' && now - lastAt < 60000) {
        throw new HttpsError('resource-exhausted', 'An SOS was just submitted. Wait before sending another.');
      }
    });
    const expiresAt = new Date(now + 600000);
    transaction.set(uidRef, { lastAt: now, expiresAt });
    transaction.set(ipRef, { lastAt: now, expiresAt });
  });
}

exports.createEmergency = onCall({
  region: REGION,
  secrets: [SENDGRID_API_KEY],
  maxInstances: 20
}, async (request) => {
  if (!request.auth || !request.auth.uid) {
    throw new HttpsError('unauthenticated', 'A secure guest session could not be established.');
  }
  const data = request.data || {};
  const contacts = validateContacts(data.contacts);
  const location = validateLocation(data.location);
  const trackingLink = safeTrackingLink(data.trackingLink);
  const userName = cleanText(data.name, 50) || 'BeSafe user';
  const message = cleanText(data.message, 1000);
  if (!message) throw new HttpsError('invalid-argument', 'An emergency message is required.');

  await rateLimitEmergency(request.auth.uid, request.rawRequest.ip);
  const now = Date.now();
  const alertId = crypto.randomUUID();
  const alertRef = db.collection('emergencies').doc(alertId);
  const emailTokens = new Map();
  const savedContacts = contacts.map((contact) => {
    const token = crypto.randomBytes(32).toString('hex');
    emailTokens.set(contact.id, token);
    return {
      ...contact,
      emailStatus: 'pending',
      emailSentAt: null,
      emailError: '',
      acknowledgedAt: null,
      ackTokenHash: tokenDigest(token),
      callStatus: 'Not started',
      callSid: '',
      callAttemptedAt: null
    };
  });
  const alert = {
    ownerUid: request.auth.uid,
    ownerEmail: cleanText(request.auth.token.email, 100),
    userName,
    message,
    location,
    trackingLink,
    locationUpdatedAt: location ? now : null,
    status: 'awaiting_acknowledgement',
    acceptedBy: null,
    createdAt: now,
    escalationAt: now + ESCALATION_DELAY_SECONDS * 1000,
    expiresAt: now + ALERT_TTL_MS,
    escalationStartedAt: null,
    nextCallIndex: 2,
    resolvedAt: null,
    contacts: savedContacts,
    events: [event(`${userName} initiated an SOS alert.`, 'created', now)]
  };

  await alertRef.create(alert);
  try {
    await getFunctions().taskQueue('startEmergencyEscalation').enqueue(
      { alertId, action: 'initial' },
      { scheduleDelaySeconds: ESCALATION_DELAY_SECONDS }
    );
  } catch (error) {
    console.error('Emergency escalation task could not be scheduled', { alertId, message: error.message });
    await alertRef.update({
      escalationError: 'The server could not schedule automatic calls.',
      events: admin.firestore.FieldValue.arrayUnion(
        event('Automatic call escalation could not be scheduled.', 'escalation_schedule_failed')
      )
    });
  }

  await Promise.all(savedContacts.map((contact) =>
    sendAlertEmail(alertRef, alert, contact, alertId, emailTokens.get(contact.id))));
  return { alertId };
});

exports.updateEmergencyLocation = onCall({
  region: REGION,
  maxInstances: 20
}, async (request) => {
  if (!request.auth || !request.auth.uid) {
    throw new HttpsError('unauthenticated', 'A secure session is required.');
  }
  const alertId = cleanText(request.data && request.data.alertId, 80);
  if (!/^[a-f0-9-]{36}$/i.test(alertId)) {
    throw new HttpsError('invalid-argument', 'The emergency reference is invalid.');
  }
  const location = validateLocation(request.data && request.data.location);
  if (!location) throw new HttpsError('invalid-argument', 'A current GPS position is required.');
  const alertRef = db.collection('emergencies').doc(alertId);
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(alertRef);
    if (!snapshot.exists || snapshot.data().ownerUid !== request.auth.uid) {
      throw new HttpsError('not-found', 'This emergency could not be found.');
    }
    const data = snapshot.data();
    const now = Date.now();
    if (data.resolvedAt || data.expiresAt <= now) {
      throw new HttpsError('failed-precondition', 'This emergency is no longer active.');
    }
    if (typeof data.locationUpdatedAt === 'number' && now - data.locationUpdatedAt < 15000) {
      throw new HttpsError('resource-exhausted', 'Location was updated too recently.');
    }
    const events = Array.isArray(data.events) ? data.events.slice() : [];
    events.push(event('Live emergency location updated.', 'location_updated', now));
    transaction.update(alertRef, {
      location,
      locationUpdatedAt: now,
      events
    });
  });
  return { updated: true };
});

async function claimInitialCalls(alertRef) {
  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(alertRef);
    if (!snapshot.exists) return [];
    const data = snapshot.data();
    if (data.acceptedBy || data.resolvedAt || Date.now() >= data.expiresAt ||
        data.escalationStartedAt) return [];
    const contacts = Array.isArray(data.contacts) ? data.contacts.slice() : [];
    const eligible = contacts.map((contact, index) => ({ contact, index }))
      .filter(({ contact }) => contact.phone && contact.callStatus === 'Not started')
      .sort((a, b) => a.contact.priority - b.contact.priority)
      .slice(0, 2);
    const now = Date.now();
    eligible.forEach(({ contact, index }) => {
      contacts[index] = {
        ...contact,
        callStatus: 'Initiated',
        callAttemptedAt: now
      };
    });
    const events = Array.isArray(data.events) ? data.events.slice() : [];
    events.push(event('The 60-second response window ended; priority calls started.', 'escalation_started', now));
    transaction.update(alertRef, {
      contacts,
      escalationStartedAt: now,
      nextCallIndex: eligible.length,
      events
    });
    return eligible.map(({ contact }) => ({ ...contact }));
  });
}

async function claimNextCall(alertRef) {
  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(alertRef);
    if (!snapshot.exists) return null;
    const data = snapshot.data();
    if (data.acceptedBy || data.resolvedAt || Date.now() >= data.expiresAt) return null;
    const contacts = Array.isArray(data.contacts) ? data.contacts.slice() : [];
    if (contacts.some((contact) =>
      ['Initiated', 'Ringing', 'Answered'].includes(contact.callStatus))) return null;
    const eligible = contacts.map((contact, index) => ({ contact, index }))
      .filter(({ contact }) => contact.phone && contact.callStatus === 'Not started')
      .sort((a, b) => a.contact.priority - b.contact.priority);
    if (!eligible.length) return null;
    const selected = eligible[0];
    contacts[selected.index] = {
      ...selected.contact,
      callStatus: 'Initiated',
      callAttemptedAt: Date.now()
    };
    const events = Array.isArray(data.events) ? data.events.slice() : [];
    events.push(event(`Calling priority contact ${selected.contact.priority}.`, 'call_started'));
    transaction.update(alertRef, {
      contacts,
      nextCallIndex: (Number(data.nextCallIndex) || 0) + 1,
      events
    });
    return { ...contacts[selected.index] };
  });
}

async function saveCallSid(alertRef, contactId, callSid) {
  let shouldCancel = false;
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(alertRef);
    if (!snapshot.exists) return;
    const data = snapshot.data();
    const contacts = data.contacts.slice();
    const index = contacts.findIndex((item) => item.id === contactId);
    if (index < 0) return;
    contacts[index] = { ...contacts[index], callSid };
    shouldCancel = Boolean(data.acceptedBy || data.resolvedAt);
    transaction.update(alertRef, { contacts });
  });
  if (shouldCancel) {
    try {
      await getTwilioClient().calls(callSid).update({ status: 'completed' });
    } catch (error) {
      console.error('Accepted emergency call could not be cancelled', { callSid, message: error.message });
    }
  }
}

async function startCall(alertId, contact) {
  const alertRef = db.collection('emergencies').doc(alertId);
  try {
    const client = getTwilioClient();
    const from = TWILIO_PHONE_NUMBER.value();
    if (!validPhone(from)) throw new Error('TWILIO_PHONE_NUMBER is not configured.');
    const callback = `${functionUrl('twilioStatus')}?alertId=${encodeURIComponent(alertId)}` +
      `&contactId=${encodeURIComponent(contact.id)}`;
    const voice = `${functionUrl('twilioVoice')}?alertId=${encodeURIComponent(alertId)}`;
    const call = await client.calls.create({
      to: contact.phone,
      from,
      url: voice,
      method: 'POST',
      statusCallback: callback,
      statusCallbackMethod: 'POST',
      statusCallbackEvent: ['initiated', 'ringing', 'answered', 'completed']
    });
    await saveCallSid(alertRef, contact.id, call.sid);
  } catch (error) {
    console.error('Priority emergency call could not be started', {
      alertId,
      contactId: contact.id,
      message: error.message
    });
    await updateContact(alertRef, contact.id, (item) => ({
      ...item,
      callStatus: 'Failed',
      callError: cleanText(error.message, 160)
    }), `The call to ${contact.name} failed.`, 'call_failed');
    const next = await claimNextCall(alertRef);
    if (next) await startCall(alertId, next);
  }
}

exports.startEmergencyEscalation = onTaskDispatched({
  region: REGION,
  secrets: [TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN],
  retryConfig: { maxAttempts: 3, minBackoffSeconds: 30 },
  rateLimits: { maxConcurrentDispatches: 10 }
}, async (request) => {
  const { alertId, action } = request.data || {};
  if (typeof alertId !== 'string') return;
  const alertRef = db.collection('emergencies').doc(alertId);
  if (action === 'next') {
    const next = await claimNextCall(alertRef);
    if (next) await startCall(alertId, next);
    return;
  }
  const contacts = await claimInitialCalls(alertRef);
  await Promise.all(contacts.map((contact) => startCall(alertId, contact)));
});

exports.twilioStatus = onRequest({
  region: REGION,
  secrets: [TWILIO_AUTH_TOKEN, TWILIO_ACCOUNT_SID],
  maxInstances: 20
}, async (request, response) => {
  try {
    const signature = request.get('X-Twilio-Signature') || '';
    const url = `${request.protocol}://${request.get('host')}${request.originalUrl}`;
    if (!twilioSdk.validateRequest(TWILIO_AUTH_TOKEN.value(), signature, url, request.body)) {
      response.status(403).send('Forbidden');
      return;
    }
    const alertId = cleanText(request.query.alertId, 80);
    const contactId = cleanText(request.query.contactId, 100);
    const status = domain.twilioStatusName(cleanText(request.body.CallStatus, 40));
    if (!alertId || !contactId || !status) {
      response.status(400).send('Invalid callback');
      return;
    }
    const alertRef = db.collection('emergencies').doc(alertId);
    let shouldTryNext = false;
    await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(alertRef);
      if (!snapshot.exists) return;
      const data = snapshot.data();
      const contacts = data.contacts.slice();
      const index = contacts.findIndex((item) => item.id === contactId);
      if (index < 0) return;
      const previous = contacts[index].callStatus;
      if (previous === 'Failed' || previous === 'Completed') return;
      contacts[index] = {
        ...contacts[index],
        callStatus: status,
        callSid: cleanText(request.body.CallSid, 50) || contacts[index].callSid
      };
      shouldTryNext = status === 'Failed';
      const events = Array.isArray(data.events) ? data.events.slice() : [];
      events.push(event(`Call to ${contacts[index].name}: ${status}.`, 'call_status'));
      transaction.update(alertRef, { contacts, events });
    });
    if (shouldTryNext) {
      const next = await claimNextCall(alertRef);
      if (next) await startCall(alertId, next);
    }
    response.status(200).send('OK');
  } catch (error) {
    console.error('Twilio status callback failed', { message: error.message });
    response.status(500).send('Callback failed');
  }
});

exports.twilioVoice = onRequest({
  region: REGION,
  secrets: [TWILIO_AUTH_TOKEN],
  maxInstances: 20
}, async (request, response) => {
  const alertId = cleanText(request.query.alertId, 80);
  if (!alertId) {
    response.status(400).type('text/xml').send('<Response><Hangup/></Response>');
    return;
  }
  try {
    const signature = request.get('X-Twilio-Signature') || '';
    const url = `${request.protocol}://${request.get('host')}${request.originalUrl}`;
    if (!twilioSdk.validateRequest(TWILIO_AUTH_TOKEN.value(), signature, url, request.body)) {
      response.status(403).type('text/xml').send('<Response><Hangup/></Response>');
      return;
    }
    const snapshot = await db.collection('emergencies').doc(alertId).get();
    if (!snapshot.exists) {
      response.status(404).type('text/xml').send('<Response><Hangup/></Response>');
      return;
    }
    const name = htmlEscape(snapshot.data().userName || 'A BeSafe user');
    response.type('text/xml').send(
      `<Response><Say voice="alice">Emergency SOS from ${name}. ` +
      'A location and response link were sent to your email. Please check the email and confirm if you can help.' +
      '</Say><Hangup/></Response>'
    );
  } catch (error) {
    console.error('Twilio emergency voice response failed', { alertId, message: error.message });
    response.status(500).type('text/xml').send('<Response><Hangup/></Response>');
  }
});

function setPrivateHeaders(response) {
  response.set('Cache-Control', 'no-store, max-age=0');
  response.set('Referrer-Policy', 'no-referrer');
  response.set('X-Content-Type-Options', 'nosniff');
  response.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
}

function ackPage(alertId, contactId, token, message, isPost) {
  const hidden = `<input type="hidden" name="alertId" value="${htmlEscape(alertId)}">` +
    `<input type="hidden" name="contactId" value="${htmlEscape(contactId)}">` +
    `<input type="hidden" name="token" value="${htmlEscape(token)}">`;
  const action = isPost ? '' : '<button type="submit">Confirm acceptance</button>';
  const content = isPost
    ? `<h1>${message}</h1><p>You can close this page.</p>`
    : `<h1>BeSafe emergency acknowledgement</h1><p>${message}</p>` +
      `<form method="post">${hidden}${action}</form>`;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<title>BeSafe acknowledgement</title><body style="font:16px Arial,sans-serif;max-width:560px;margin:12vh auto;padding:24px;color:#172033">` +
    `${content}<p>Only confirm if you are able to respond. If there is immediate danger, contact local emergency services.</p></body></html>`;
}

function parseAckData(request) {
  return {
    alertId: cleanText((request.body && request.body.alertId) || request.query.alertId, 80),
    contactId: cleanText((request.body && request.body.contactId) || request.query.contactId, 100),
    token: cleanText((request.body && request.body.token) || request.query.token, 128)
  };
}

async function notifyAccepted(alertRef, alertId, acceptedBy) {
  try {
    const apiKey = SENDGRID_API_KEY.value();
    const from = EMAIL_FROM.value();
    if (!apiKey || !validEmail(from)) return;
    sgMail.setApiKey(apiKey);
    const snapshot = await alertRef.get();
    if (!snapshot.exists) return;
    const alert = snapshot.data();
    const recipients = Array.from(new Set([
      alert.ownerEmail,
      ...alert.contacts
        .filter((contact) => contact.id !== acceptedBy.id)
        .map((contact) => contact.email)
    ].filter(validEmail)));
    if (!recipients.length) return;
    const message = `${acceptedBy.name} accepted the BeSafe emergency at ${new Date(acceptedBy.at).toISOString()}.`;
    await Promise.all(recipients.map((to) => sgMail.send({
      to,
      from,
      subject: `BeSafe: ${acceptedBy.name} accepted the emergency`,
      text: `${message}\nAlert reference: ${alertId}`,
      html: `<p>${htmlEscape(message)}</p><p>Alert reference: ${htmlEscape(alertId)}</p>`
    })));
  } catch (error) {
    console.error('Emergency acceptance notifications could not be sent', {
      alertId,
      message: error.message
    });
  }
}

async function cancelActiveCalls(alert) {
  let client;
  try {
    client = getTwilioClient();
  } catch (error) {
    return;
  }
  await Promise.all((alert.contacts || []).filter((contact) =>
    contact.callSid && ['Initiated', 'Ringing'].includes(contact.callStatus)
  ).map(async (contact) => {
    try {
      await client.calls(contact.callSid).update({ status: 'completed' });
    } catch (error) {
      console.error('Active emergency call could not be stopped', {
        callSid: contact.callSid,
        message: error.message
      });
    }
  }));
}

exports.acknowledgeEmergency = onRequest({
  region: REGION,
  secrets: [SENDGRID_API_KEY, TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN],
  maxInstances: 20
}, async (request, response) => {
  setPrivateHeaders(response);
  const { alertId, contactId, token } = parseAckData(request);
  if (!/^[a-f0-9-]{36}$/i.test(alertId) || !/^[a-zA-Z0-9_-]{1,100}$/.test(contactId) ||
      !/^[a-f0-9]{64}$/.test(token)) {
    response.status(400).send('This acknowledgement link is invalid or expired.');
    return;
  }
  const alertRef = db.collection('emergencies').doc(alertId);
  try {
    const snapshot = await alertRef.get();
    if (!snapshot.exists) {
      response.status(404).send('This acknowledgement link is invalid or expired.');
      return;
    }
    const alert = snapshot.data();
    if (alert.expiresAt <= Date.now()) {
      response.status(410).send('This acknowledgement link has expired.');
      return;
    }
    const contact = alert.contacts.find((item) => item.id === contactId);
    if (!contact || !sameDigest(contact.ackTokenHash, tokenDigest(token))) {
      response.status(403).send('This acknowledgement link is invalid or expired.');
      return;
    }
    if (request.method === 'GET') {
      response.status(200).type('html').send(ackPage(
        alertId,
        contactId,
        token,
        `Confirm that you can assist ${htmlEscape(alert.userName)}.`,
        false
      ));
      return;
    }
    if (request.method !== 'POST') {
      response.set('Allow', 'GET, POST');
      response.status(405).send('Method not allowed.');
      return;
    }

    let acceptedBy;
    let newlyAccepted = false;
    await db.runTransaction(async (transaction) => {
      const current = await transaction.get(alertRef);
      if (!current.exists) throw new Error('This acknowledgement link is invalid or expired.');
      const data = current.data();
      if (data.expiresAt <= Date.now()) throw new Error('This acknowledgement link has expired.');
      const contacts = data.contacts.slice();
      const index = contacts.findIndex((item) =>
        item.id === contactId && sameDigest(item.ackTokenHash, tokenDigest(token)));
      if (index < 0) throw new Error('This acknowledgement link is invalid or expired.');
      if (data.acceptedBy) {
        acceptedBy = data.acceptedBy;
        return;
      }
      const at = Date.now();
      acceptedBy = { id: contactId, name: contacts[index].name, at };
      newlyAccepted = true;
      contacts[index] = { ...contacts[index], acknowledgedAt: at };
      const events = Array.isArray(data.events) ? data.events.slice() : [];
      events.push(event(`${acceptedBy.name} accepted the emergency.`, 'accepted', at));
      transaction.update(alertRef, {
        contacts,
        acceptedBy,
        status: 'accepted',
        events
      });
    });
    if (newlyAccepted) {
      await cancelActiveCalls(alert);
      await notifyAccepted(alertRef, alertId, acceptedBy);
    }
    response.status(200).type('html').send(ackPage(
      alertId,
      contactId,
      token,
      acceptedBy && acceptedBy.id === contactId
        ? `${htmlEscape(acceptedBy.name)}, your acceptance has been recorded.`
        : 'This emergency has already been accepted by another trusted contact.',
      true
    ));
  } catch (error) {
    console.error('Emergency acknowledgement request failed', { alertId, message: error.message });
    response.status(400).send(error.message || 'This acknowledgement could not be recorded.');
  }
});

exports.resolveEmergency = onCall({
  region: REGION,
  secrets: [TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN]
}, async (request) => {
  if (!request.auth || !request.auth.uid) {
    throw new HttpsError('unauthenticated', 'A secure session is required.');
  }
  const alertId = cleanText(request.data && request.data.alertId, 80);
  if (!/^[a-f0-9-]{36}$/i.test(alertId)) {
    throw new HttpsError('invalid-argument', 'The emergency reference is invalid.');
  }
  const alertRef = db.collection('emergencies').doc(alertId);
  let stoppedAlert;
  await db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(alertRef);
    if (!snapshot.exists || snapshot.data().ownerUid !== request.auth.uid) {
      throw new HttpsError('not-found', 'This emergency could not be found.');
    }
    const data = snapshot.data();
    stoppedAlert = data;
    if (data.resolvedAt) return;
    const now = Date.now();
    const events = Array.isArray(data.events) ? data.events.slice() : [];
    events.push(event('The user ended emergency monitoring.', 'resolved', now));
    transaction.update(alertRef, {
      status: 'resolved',
      resolvedAt: now,
      events
    });
  });
  if (stoppedAlert) await cancelActiveCalls(stoppedAlert);
  return { resolved: true };
});

