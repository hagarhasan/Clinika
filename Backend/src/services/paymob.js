'use strict';
// عميل Paymob (Egypt) — Intention API + Unified Checkout.
// المرجع: developers.paymob.com → Intention APIs → Create Intention
const settings = require('../config');
const { HttpError } = require('../errors');

/** Paymob بيطلب رقم موبايل. بنحوّل 01XXXXXXXXX لـ +201XXXXXXXXX، وبنحط رقم افتراضي لو مفيش. */
function normalizePhone(phone) {
  const p = String(phone || '').replace(/[\s()-]/g, '');
  if (/^\+\d{8,15}$/.test(p)) return p;
  if (/^01\d{9}$/.test(p)) return `+2${p}`;
  if (/^201\d{9}$/.test(p)) return `+${p}`;
  return '+201000000000';
}

/** amountCents لازم يساوي مجموع items[].amount (شرط من Paymob) */
function buildIntentionBody({ amountCents, currency, itemName, itemDescription, user, reference, notificationUrl, redirectionUrl, extras }) {
  const first = user.first_name || 'Clinika';
  const last = user.last_name || 'User';
  return {
    amount: amountCents,
    currency,
    payment_methods: settings.paymobIntegrationIds,
    items: [{ name: itemName, amount: amountCents, description: itemDescription || itemName, quantity: 1 }],
    billing_data: {
      first_name: first,
      last_name: last,
      email: user.email,
      phone_number: normalizePhone(user.phone),
      country: 'EG',
      city: 'NA',
      street: 'NA',
      building: 'NA',
      floor: 'NA',
      apartment: 'NA',
      state: 'NA',
    },
    customer: { first_name: first, last_name: last, email: user.email },
    special_reference: reference, // بيرجع في الكولباك كـ order.merchant_order_id
    notification_url: notificationUrl, // Paymob بيبعت عليه POST بنتيجة العملية
    redirection_url: redirectionUrl, // المستخدم بيرجع هنا بعد الدفع
    extras: extras || {},
  };
}

async function createIntention(params) {
  const res = await fetch(`${settings.PAYMOB_BASE_URL.replace(/\/+$/, '')}/v1/intention/`, {
    method: 'POST',
    headers: { Authorization: `Token ${settings.PAYMOB_SECRET_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(buildIntentionBody(params)),
    signal: AbortSignal.timeout(15000),
  }).catch((e) => {
    console.error('Paymob request failed:', e.message);
    throw new HttpError(502, 'Payment gateway is unreachable. Please try again.');
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch (_) {
    /* not json */
  }
  if (!res.ok || !json || !json.client_secret) {
    console.error(`Paymob intention failed (${res.status}): ${text.slice(0, 500)}`);
    throw new HttpError(502, 'Payment gateway rejected the request. Please try again.');
  }
  return json; // { id, client_secret, intention_order_id, ... }
}

/** صفحة الدفع المستضافة عند Paymob (بتقبل كارت ومحافظ حسب الـ integrations) */
const checkoutUrl = (clientSecret) =>
  `${settings.PAYMOB_BASE_URL.replace(/\/+$/, '')}/unifiedcheckout/?publicKey=${encodeURIComponent(settings.PAYMOB_PUBLIC_KEY)}&clientSecret=${encodeURIComponent(clientSecret)}`;

module.exports = { normalizePhone, buildIntentionBody, createIntention, checkoutUrl };
