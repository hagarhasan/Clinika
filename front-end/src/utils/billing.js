export const PLAN_LABEL = { weekly: 'Weekly', monthly: 'Monthly', commission: 'Commission' };
export const planLabel = (plan) => PLAN_LABEL[plan] || '—';

export const formatMoney = (value, currency = 'EGP') => {
  const n = Number(value);
  const safe = Number.isFinite(n) ? n : 0;
  return `${safe.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${currency}`;
};

export const formatDay = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

/** The payment page is hosted by the gateway, so the browser leaves the app. Only http(s) links are followed. */
export function goToCheckout(url) {
  if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return false;
  window.location.assign(url);
  return true;
}

/** Friendly text for the errors the billing endpoints can return. */
export function billingErrorMessage(error) {
  const status = error?.status;
  if (status === 502 || status === 503) return 'The payment service is not available right now. Please try again in a little while.';
  if (status === 0) return error.message;
  return error?.message || 'Something went wrong. Please try again.';
}
