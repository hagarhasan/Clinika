'use strict';
// حسابات الاشتراك والعمولة — دوال صافية (من غير داتابيز) عشان تتختبر بسهولة.
const settings = require('../config');

const PLAN_DAYS = { weekly: 7, monthly: 30 };
const isSubscriptionPlan = (p) => p === 'weekly' || p === 'monthly';

/** سعر الاشتراك بالجنيه */
const planPrice = (plan) => ({ weekly: settings.SUBSCRIPTION_WEEKLY_PRICE, monthly: settings.SUBSCRIPTION_MONTHLY_PRICE }[plan]);
/** المبلغ بالقروش (cents) — الأرقام الصحيحة بس لتفادي أخطاء الكسور */
const toCents = (egp) => Math.round(Number(egp) * 100);

/** رسوم المنصة بتتخصم من سعر الكشف (المريض بيدفع السعر المعروض بس): الدكتور بياخد السعر - الرسوم. التقريب بالقروش. */
function commissionFor(fee, ratePercent) {
  const feeCents = toCents(fee || 0);
  const commissionCents = Math.round((feeCents * Number(ratePercent || 0)) / 100);
  return { platform_fee: commissionCents / 100, doctor_net: (feeCents - commissionCents) / 100 };
}

/** الدكتور "شغال" لو خطته نسبة، أو اشتراكه لسه ساري */
function isBillingActive(d, now = new Date()) {
  if (!d) return false;
  if (!isSubscriptionPlan(d.billing_plan)) return true;
  return !!d.subscription_expires_at && new Date(d.subscription_expires_at) > now;
}

/** التجديد بيتحسب من نهاية الاشتراك الحالي لو لسه ساري (عشان الدكتور ميخسرش أيام) */
function extendExpiry(current, days, now = new Date()) {
  const base = current && new Date(current) > now ? new Date(current) : now;
  return new Date(base.getTime() + days * 86400000);
}

function daysLeft(expires, now = new Date()) {
  if (!expires) return 0;
  return Math.max(0, Math.ceil((new Date(expires) - now) / 86400000));
}

/** الخطط المعروضة في صفحة التسجيل */
function listPlans() {
  return {
    currency: settings.PAYMENT_CURRENCY,
    commission_percent: settings.PLATFORM_COMMISSION_PERCENT,
    online_payment_required: settings.ONLINE_PAYMENT_REQUIRED,
    prepay_in_person: settings.PREPAY_IN_PERSON,
    plans: [
      { id: 'weekly', type: 'subscription', price: planPrice('weekly'), days: PLAN_DAYS.weekly },
      { id: 'monthly', type: 'subscription', price: planPrice('monthly'), days: PLAN_DAYS.monthly },
      { id: 'commission', type: 'commission', price: 0, percent: settings.PLATFORM_COMMISSION_PERCENT },
    ],
  };
}

module.exports = { PLAN_DAYS, isSubscriptionPlan, planPrice, toCents, commissionFor, isBillingActive, extendExpiry, daysLeft, listPlans };
