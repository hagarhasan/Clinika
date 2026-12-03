import { request } from './client.js';

// ---- Public ----------------------------------------------------------------
/** { currency, commission_percent, plans: [{ id, type, price, days | percent }] } */
export const getBillingPlans = (signal) => request('/billing/plans', { signal }).then((r) => r.data);
/** Public (no token). Status of one payment: { reference, purpose, plan, amount, currency, status, paid_at } */
export const getPaymentStatus = (reference, signal) =>
  request(`/payments/status/${encodeURIComponent(reference)}`, { signal }).then((r) => r.data);

/**
 * Polls the backend until a payment is settled ('paid' | 'failed') or the time runs out
 * (then the last known status, usually 'pending', is returned). The bank confirmation reaches the
 * backend separately from the browser redirect, so the status in the return URL cannot be trusted.
 */
export async function waitForPayment(reference, { intervalMs = 2000, timeoutMs = 60000, signal } = {}) {
  const started = Date.now();
  for (;;) {
    const result = await getPaymentStatus(reference, signal);
    if (result.status !== 'pending' || Date.now() - started >= timeoutMs) return result;
    await new Promise((resolve, reject) => {
      const timer = setTimeout(resolve, intervalMs);
      signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); }, { once: true });
    });
  }
}

// ---- Doctor ----------------------------------------------------------------
/** { plan, commission_rate, billing_active, subscription:{expires_at,days_left,active}, dues:{count,amount}, pending_payment, last_payments[], plans } */
export const getBillingMe = (signal) => request('/billing/me', { signal }).then((r) => r.data);
/** plan: 'weekly' | 'monthly'. Returns { reference, amount, currency, checkout_url } */
export const startSubscriptionCheckout = (plan) => request('/billing/subscription/checkout', { method: 'POST', body: { plan } }).then((r) => r.data);
/** The backend answers 400 while subscription days are left, until it is called with confirm = true. */
export const switchToCommission = (confirm = false) => request('/billing/plan', { method: 'PUT', body: { plan: 'commission', confirm } }).then((r) => r.data);
/** Pays every due commission at once. Returns { reference, amount, currency, checkout_url } */
export const startDuesCheckout = () => request('/billing/dues/checkout', { method: 'POST' }).then((r) => r.data);
export const listMyPayments = (params, signal) => request('/billing/payments', { params, signal });
/** { data, total } of { id, amount, status, appointment:{ reference_number, appointment_date, fee, patient_name } } */
export const listMyLedger = (params, signal) => request('/billing/ledger', { params, signal });
/** { completed_count, gross, commission, net, expected_net, dues_total } for date_from..date_to (default: last 30 days) */
export const getEarnings = (params, signal) => request('/billing/earnings', { params, signal }).then((r) => r.data);

// ---- Admin -----------------------------------------------------------------
export const getAdminBillingOverview = (signal) => request('/admin/billing/overview', { signal }).then((r) => r.data);
export const markRefunded = (appointmentId) => request(`/admin/billing/appointments/${appointmentId}/refunded`, { method: 'PATCH' }).then((r) => r.data);
export const settleLedgerEntry = (id) => request(`/admin/billing/ledger/${id}/settle`, { method: 'PATCH' }).then((r) => r.data);
/** Manual subscription (bank transfer / InstaPay). plan: 'weekly' | 'monthly' */
export const grantSubscription = (doctorId, plan, note) =>
  request(`/admin/doctors/${doctorId}/subscription`, { method: 'POST', body: { plan, ...(note ? { note } : {}) } }).then((r) => r.data);
