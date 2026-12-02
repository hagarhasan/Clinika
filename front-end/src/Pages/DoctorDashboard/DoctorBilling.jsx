import { useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { useQuery } from '@tanstack/react-query';
import { useDoctorData } from './DoctorDashboard';
import { listMyPayments } from '../../api/billingApi';
import { useBillingActions, useBillingMe, useEarnings, useMyLedger } from '../../hooks/useBilling';
import { billingErrorMessage, formatDay, formatMoney, goToCheckout, planLabel } from '../../utils/billing';
import '../../Components/billing/billing.css';

const PAGE = 10;
const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const STATUS_BADGE = { paid: 'bl-badge--success', pending: 'bl-badge--warn', failed: 'bl-badge--danger', due: 'bl-badge--warn' };
const PURPOSE_LABEL = { subscription: 'Subscription', dues: 'Commission dues' };

export default function DoctorBilling() {
  const { refresh } = useDoctorData() || {};
  const me = useBillingMe();
  const { subscribe, payDues, toCommission } = useBillingActions();
  const [message, setMessage] = useState({ type: '', text: '' });
  const [confirmSwitch, setConfirmSwitch] = useState(false);

  const billing = me.data;
  const currency = billing?.plans?.currency || 'EGP';
  const planList = billing?.plans?.plans || [];
  const weekly = planList.find((p) => p.id === 'weekly');
  const monthly = planList.find((p) => p.id === 'monthly');
  const isSub = billing?.plan === 'weekly' || billing?.plan === 'monthly';
  const daysLeft = billing?.subscription?.days_left ?? 0;
  const totalDays = billing?.plan === 'weekly' ? 7 : 30;
  const busy = subscribe.isPending || payDues.isPending || toCommission.isPending;

  const fail = (error) => setMessage({ type: 'error', text: billingErrorMessage(error) });

  const pay = (plan) => {
    setMessage({ type: '', text: '' });
    subscribe.mutate(plan, {
      onSuccess: (res) => { if (!goToCheckout(res?.checkout_url)) fail({ message: 'The payment link was not returned. Please try again.' }); },
      onError: fail,
    });
  };

  const payAllDues = () => {
    setMessage({ type: '', text: '' });
    payDues.mutate(undefined, {
      onSuccess: (res) => { if (!goToCheckout(res?.checkout_url)) fail({ message: 'The payment link was not returned. Please try again.' }); },
      onError: fail,
    });
  };

  const doSwitch = () => {
    // The backend answers 400 while days are left, until the request is sent again with confirm = true.
    toCommission.mutate(daysLeft > 0, {
      onSuccess: () => {
        setConfirmSwitch(false);
        setMessage({ type: 'ok', text: 'You are now on the per-visit commission plan.' });
        refresh?.();
      },
      onError: (e) => { setConfirmSwitch(false); fail(e); },
    });
  };

  return (
    <div className="bl-page">
      <Helmet><title>Billing | Clinika</title></Helmet>
      <div>
        <div className="bl-crumb">Doctor Portal / <b>Billing</b></div>
        <h1>Billing &amp; Earnings</h1>
        <p className="bl-sub">Your plan, what you owe Clinika and what you keep from every visit.</p>
      </div>

      {message.text && (
        <div className={`bl-alert ${message.type === 'ok' ? 'bl-alert--ok' : 'bl-alert--error'}`} role={message.type === 'ok' ? 'status' : 'alert'}>
          <span>{message.text}</span>
        </div>
      )}

      {me.isLoading && <div className="bl-card bl-card--pad p-4">Loading your billing details…</div>}
      {me.isError && (
        <div className="bl-alert bl-alert--error" role="alert">
          <span>{billingErrorMessage(me.error)}</span>
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => me.refetch()}>Retry</button>
        </div>
      )}

      {billing && (
        <>
          <section className="bl-card p-4" aria-labelledby="bl-plan-title">
            <div className="bl-row bl-row--between">
              <div>
                <h2 id="bl-plan-title">Your plan</h2>
                <div className="bl-row">
                  <span className="bl-badge bl-badge--primary">{planLabel(billing.plan)}</span>
                  {isSub && (
                    <span className={`bl-badge ${billing.billing_active ? 'bl-badge--success' : 'bl-badge--danger'}`}>
                      {billing.billing_active ? 'Active' : 'Expired'}
                    </span>
                  )}
                  {!isSub && <span className="bl-badge">{Number(billing.commission_rate) || 0}% per completed visit</span>}
                </div>
              </div>
            </div>

            {isSub ? (
              <>
                <div className="bl-progress" aria-hidden="true"><span style={{ width: `${Math.max(0, Math.min(100, (daysLeft / totalDays) * 100))}%` }} /></div>
                <p className="bl-sub">
                  {billing.billing_active
                    ? `${daysLeft} day${daysLeft === 1 ? '' : 's'} left · ends ${formatDay(billing.subscription?.expires_at)}`
                    : `Ended ${formatDay(billing.subscription?.expires_at)}. Patients cannot see or book you until you renew.`}
                </p>
              </>
            ) : (
              <p className="bl-sub">No upfront payment. {Number(billing.commission_rate) || 0}% of each completed visit is added to your dues.</p>
            )}

            {billing.pending_payment?.checkout_url && (
              <div className="bl-alert bl-alert--warn" style={{ marginTop: '1rem' }}>
                <div>
                  <strong>You have an unfinished payment</strong>
                  <span>{formatMoney(billing.pending_payment.amount, billing.pending_payment.currency)} · {PURPOSE_LABEL[billing.pending_payment.purpose] || 'Payment'}</span>
                </div>
                <button type="button" className="btn btn-warning btn-sm" onClick={() => goToCheckout(billing.pending_payment.checkout_url)}>Continue payment</button>
              </div>
            )}

            <div className="bl-row" style={{ marginTop: '1rem' }}>
              {weekly && (
                <button type="button" className={`btn btn-sm ${billing.plan === 'weekly' ? 'btn-primary' : 'btn-outline-primary'}`} disabled={busy} onClick={() => pay('weekly')}>
                  {billing.plan === 'weekly' ? 'Renew weekly' : 'Subscribe weekly'} · {formatMoney(weekly.price, currency)}
                </button>
              )}
              {monthly && (
                <button type="button" className={`btn btn-sm ${billing.plan === 'monthly' ? 'btn-primary' : 'btn-outline-primary'}`} disabled={busy} onClick={() => pay('monthly')}>
                  {billing.plan === 'monthly' ? 'Renew monthly' : 'Subscribe monthly'} · {formatMoney(monthly.price, currency)}
                </button>
              )}
              {isSub && (
                <button type="button" className="btn btn-sm btn-outline-secondary" disabled={busy} onClick={() => setConfirmSwitch(true)}>
                  Switch to per-visit commission
                </button>
              )}
            </div>
            {subscribe.isPending && <p className="bl-sub">Opening the secure payment page…</p>}

            {confirmSwitch && (
              <div className="bl-confirm" role="alertdialog" aria-label="Confirm plan change">
                {daysLeft > 0
                  ? `Your subscription still has ${daysLeft} day${daysLeft === 1 ? '' : 's'} left. If you switch now you lose them and will pay a commission on each completed visit instead.`
                  : 'You will pay a commission on each completed visit instead of a subscription.'}
                <div className="bl-row">
                  <button type="button" className="btn btn-sm btn-warning" disabled={busy} onClick={doSwitch}>{toCommission.isPending ? 'Switching…' : 'Yes, switch'}</button>
                  <button type="button" className="btn btn-sm btn-outline-secondary" disabled={busy} onClick={() => setConfirmSwitch(false)}>Keep my plan</button>
                </div>
              </div>
            )}
          </section>

          {billing.dues?.count > 0 && (
            <section className="bl-card p-4" aria-labelledby="bl-dues-title">
              <div className="bl-row bl-row--between">
                <div>
                  <h2 id="bl-dues-title">Commission dues</h2>
                  <p className="bl-sub" style={{ margin: 0 }}>{billing.dues.count} completed visit{billing.dues.count === 1 ? '' : 's'} waiting to be settled.</p>
                </div>
                <div className="bl-row">
                  <strong style={{ fontSize: '1.4rem', color: 'var(--bl-text)' }}>{formatMoney(billing.dues.amount, currency)}</strong>
                  <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={payAllDues}>{payDues.isPending ? 'Opening…' : 'Pay dues'}</button>
                </div>
              </div>
            </section>
          )}

          <EarningsSection currency={currency} showCommission={!isSub} />
          <LedgerSection currency={currency} />
          <PaymentsSection currency={currency} />
        </>
      )}
    </div>
  );
}

function EarningsSection({ currency }) {
  const [range, setRange] = useState(() => {
    const to = new Date();
    const from = new Date();
    from.setDate(from.getDate() - 29);
    return { date_from: isoDay(from), date_to: isoDay(to) };
  });
  const { data, isLoading, isError, error } = useEarnings(range);
  const invalid = range.date_from > range.date_to;

  return (
    <section className="bl-card p-4" aria-labelledby="bl-earn-title">
      <div className="bl-row bl-row--between">
        <div>
          <h2 id="bl-earn-title">Earnings</h2>
          <p className="bl-sub" style={{ margin: 0 }}>Completed visits in the selected dates.</p>
        </div>
        <div className="bl-row">
          <label className="bl-field">From
            <input type="date" value={range.date_from} max={range.date_to} onChange={(e) => setRange((r) => ({ ...r, date_from: e.target.value }))} />
          </label>
          <label className="bl-field">To
            <input type="date" value={range.date_to} min={range.date_from} onChange={(e) => setRange((r) => ({ ...r, date_to: e.target.value }))} />
          </label>
        </div>
      </div>
      <div className="bl-grid bl-grid--4" style={{ marginTop: '1rem' }}>
        <Stat label="Gross" value={data?.gross} currency={currency} hint={data ? `${data.completed_count} completed visit${data.completed_count === 1 ? '' : 's'}` : ''} loading={isLoading} />
        <Stat label="Commission" value={data?.commission} currency={currency} hint="Taken by Clinika" loading={isLoading} />
        <Stat label="Net (you keep)" value={data?.net} currency={currency} hint="After commission" loading={isLoading} />
        <Stat label="Expected" value={data?.expected_net} currency={currency} hint="From upcoming visits" loading={isLoading} />
      </div>
      {invalid && <p className="bl-plan-hint is-error">The start date must be before the end date.</p>}
      {isError && <p className="bl-plan-hint is-error">{billingErrorMessage(error)}</p>}
    </section>
  );
}

function Stat({ label, value, currency, hint, loading }) {
  return (
    <div className="bl-stat">
      <span className="bl-stat__label">{label}</span>
      <span className="bl-stat__value">{loading && value == null ? '…' : formatMoney(value ?? 0, currency)}</span>
      {hint && <span className="bl-stat__hint">{hint}</span>}
    </div>
  );
}

function LedgerSection({ currency }) {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(0);
  const params = useMemo(() => ({ ...(status ? { status } : {}), limit: PAGE, offset: page * PAGE }), [status, page]);
  const { data, isLoading, isError, error } = useMyLedger(params);
  const rows = data?.data || [];
  const total = data?.total ?? rows.length;
  const pages = Math.max(1, Math.ceil(total / PAGE));

  return (
    <section className="bl-card p-4" aria-labelledby="bl-ledger-title">
      <div className="bl-row bl-row--between">
        <div>
          <h2 id="bl-ledger-title">Commission per visit</h2>
          <p className="bl-sub" style={{ margin: 0 }}>Added when a visit is marked completed.</p>
        </div>
        <div className="bl-chips" role="tablist" aria-label="Filter commissions">
          {[['', 'All'], ['due', 'Due'], ['paid', 'Paid']].map(([value, label]) => (
            <button key={label} type="button" role="tab" aria-selected={status === value} className={`bl-chip ${status === value ? 'is-active' : ''}`} onClick={() => { setStatus(value); setPage(0); }}>{label}</button>
          ))}
        </div>
      </div>
      <div className="bl-table-wrap" style={{ marginTop: '0.8rem' }}>
        <table className="bl-table">
          <thead><tr><th>Visit</th><th>Patient</th><th className="is-num">Fee</th><th className="is-num">Commission</th><th>Status</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.appointment?.reference_number || '—'}<small>{formatDay(r.appointment?.appointment_date)}</small></td>
                <td>{r.appointment?.patient_name || '—'}</td>
                <td className="is-num">{r.appointment?.fee != null ? formatMoney(r.appointment.fee, currency) : '—'}</td>
                <td className="is-num">{formatMoney(r.amount, currency)}</td>
                <td><span className={`bl-badge ${STATUS_BADGE[r.status] || ''}`}>{r.status === 'due' ? 'Due' : 'Paid'}</span>{r.settled_at && <small>{formatDay(r.settled_at)}</small>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {isLoading && <div className="bl-empty">Loading…</div>}
        {isError && <div className="bl-empty">{billingErrorMessage(error)}</div>}
        {!isLoading && !isError && rows.length === 0 && <div className="bl-empty">No commissions {status ? `marked as ${status}` : 'yet'}.</div>}
      </div>
      {total > PAGE && (
        <div className="bl-pager">
          <span>Page {page + 1} of {pages} · {total} entries</span>
          <div>
            <button type="button" className="btn btn-sm btn-outline-secondary" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</button>
            <button type="button" className="btn btn-sm btn-outline-secondary" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>Next</button>
          </div>
        </div>
      )}
    </section>
  );
}

function PaymentsSection({ currency }) {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['billing', 'payments'],
    queryFn: ({ signal }) => listMyPayments({ limit: 10, offset: 0 }, signal),
  });
  const rows = data?.data || [];
  return (
    <section className="bl-card p-4" aria-labelledby="bl-pay-title">
      <h2 id="bl-pay-title">Recent payments</h2>
      <div className="bl-table-wrap">
        <table className="bl-table">
          <thead><tr><th>Date</th><th>For</th><th className="is-num">Amount</th><th>Status</th></tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.payment_id}>
                <td>{formatDay(p.paid_at || p.created_at)}</td>
                <td>{PURPOSE_LABEL[p.purpose] || p.purpose}{p.plan ? ` · ${planLabel(p.plan)}` : ''}<small>{p.reference}</small></td>
                <td className="is-num">{formatMoney(p.amount, p.currency || currency)}</td>
                <td><span className={`bl-badge ${STATUS_BADGE[p.status] || ''}`}>{p.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
        {isLoading && <div className="bl-empty">Loading…</div>}
        {isError && <div className="bl-empty">{billingErrorMessage(error)}</div>}
        {!isLoading && !isError && rows.length === 0 && <div className="bl-empty">No payments yet.</div>}
      </div>
    </section>
  );
}
