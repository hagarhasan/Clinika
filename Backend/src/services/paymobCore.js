'use strict';
// التحقق من توقيع (HMAC) كولباك Paymob وتقييم نتيجة العملية — دوال صافية.
// المرجع: developers.paymob.com → Webhook callbacks and HMAC → HMAC Transaction Callback
const crypto = require('crypto');

// 20 مفتاح بالترتيب الأبجدي بالظبط زي ما التوثيق بيقول (للـ POST "Transaction processed callback")
const HMAC_KEYS = [
  'amount_cents', 'created_at', 'currency', 'error_occured', 'has_parent_transaction', 'id', 'integration_id',
  'is_3d_secure', 'is_auth', 'is_capture', 'is_refunded', 'is_standalone_payment', 'is_voided', 'order.id',
  'owner', 'pending', 'source_data.pan', 'source_data.sub_type', 'source_data.type', 'success',
];

const dig = (o, path) => path.split('.').reduce((a, k) => (a === null || a === undefined ? undefined : a[k]), o);

/** بنلزق قيم الحقول (من obj) ورا بعض من غير فواصل. true/false بتتحول لنص. */
function hmacString(obj) {
  return HMAC_KEYS.map((k) => {
    const v = dig(obj, k);
    return v === undefined || v === null ? '' : String(v);
  }).join('');
}

const computeHmac = (obj, secret) => crypto.createHmac('sha512', secret).update(hmacString(obj), 'utf8').digest('hex');

/** مقارنة آمنة ضد timing attacks */
function verifyHmac(obj, received, secret) {
  if (!obj || typeof received !== 'string' || !secret) return false;
  const expected = Buffer.from(computeHmac(obj, secret), 'utf8');
  const got = Buffer.from(received.toLowerCase(), 'utf8');
  return expected.length === got.length && crypto.timingSafeEqual(expected, got);
}

/**
 * بعد ما التوقيع يتأكد: هل العملية دي دفع ناجح فعلًا لنفس الـ payment؟
 * الحالات: paid | failed | ignore (لسه pending أو refund...) | mismatch (المبلغ مش مطابق)
 */
function evaluateCallback(payment, obj) {
  if (!obj || typeof obj !== 'object') return { outcome: 'ignore', reason: 'no transaction object' };
  if (obj.pending === true) return { outcome: 'ignore', reason: 'pending' };
  if (obj.is_refunded === true || obj.is_voided === true) return { outcome: 'ignore', reason: 'refunded or voided' };
  if (obj.is_auth === true && obj.is_capture !== true) return { outcome: 'ignore', reason: 'authorized but not captured' };
  if (obj.success === true && obj.error_occured !== true) {
    if (Number(obj.amount_cents) !== Number(payment.amount_cents)) {
      return { outcome: 'mismatch', reason: `amount ${obj.amount_cents} does not match expected ${payment.amount_cents}` };
    }
    if (obj.currency && String(obj.currency).toUpperCase() !== String(payment.currency).toUpperCase()) {
      return { outcome: 'mismatch', reason: `currency ${obj.currency} does not match ${payment.currency}` };
    }
    return { outcome: 'paid' };
  }
  return { outcome: 'failed', reason: 'transaction was not successful' };
}

module.exports = { HMAC_KEYS, hmacString, computeHmac, verifyHmac, evaluateCallback };
