import { useCallback, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getErrorMessage } from '../../api/adminApi';
import { getAdminBillingOverview, settleLedgerEntry } from '../../api/billingApi';
import { Banner, Modal, Pager, showingRange } from './adminUi';
import useServerList from './useServerList';
import { formatDay, formatMoney, planLabel } from '../../utils/billing';
import '../../Components/billing/billing.css';

const PAGE_SIZE = 15;
const rangeText = (page, shown, total) => {
  const [from, to] = showingRange(page, PAGE_SIZE, total, shown);
  return `Showing ${from}–${to} of ${total}`;
};
const TABS = [['overview', 'Overview'], ['payments', 'Payments'], ['ledger', 'Commissions'], ['refunds', 'Refunds']];
const BADGE = { paid: 'bl-badge--success', pending: 'bl-badge--warn', failed: 'bl-badge--danger', due: 'bl-badge--warn' };
const PURPOSE = { subscription: 'Subscription', dues: 'Commission dues', appointment: 'Online visit' };

export default function AdminBilling() {
  const [tab, setTab] = useState('overview');
  const [banner, setBanner] = useState(null);

  return (
    <div className="bl-page">
      <Helmet><title>Billing | Clinika Admin</title></Helmet>
      <div>
        <div className="bl-crumb">Admin Portal / <b>Billing</b></div>
        <h1>Billing &amp; Subscriptions</h1>
        <p className="bl-sub">Subscription income, payments and commissions owed by doctors.</p>
      </div>
      <Banner banner={banner} onClose={() => setBanner(null)} />
      <div className="bl-chips" role="tablist" aria-label="Billing sections">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={`bl-chip ${tab === id ? 'is-active' : ''}`} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>
      {tab === 'overview' && <Overview />}
      {tab === 'payments' && <Payments />}
      {tab === 'ledger' && <Ledger setBanner={setBanner} />}
      {tab === 'refunds' && <Refunds setBanner={setBanner} />}
    </div>
  );
}

function Stat({ label, value, hint }) {
  return (
    <div className="bl-stat">
      <span className="bl-stat__label">{label}</span>
      <span className="bl-stat__value">{value}</span>
      {hint && <span className="bl-stat__hint">{hint}</span>}
    </div>
  );
}

function Overview() {
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ['billing', 'admin-overview'], queryFn: ({ signal }) => getAdminBillingOverview(signal) });
  if (isLoading) return <div className="bl-card p-4">Loading…</div>;
  if (isError) {
    return (
      <div className="bl-alert bl-alert--error" role="alert">
        <span>{getErrorMessage(error)}</span>
        <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => refetch()}>Retry</button>
      </div>
    );
  }
  const cur = data.currency;
  const s = data.subscriptions || {};
  const c = data.commission || {};
  const plans = data.doctors_by_plan || {};
  const online = data.online_payments || {};
  return (
    <>
      <section className="bl-card p-4">
        <h2>Subscriptions</h2>
        <div className="bl-grid bl-grid--4" style={{ marginTop: '0.8rem' }}>
          <Stat label="Revenue (all time)" value={formatMoney(s.revenue_total, cur)} />
          <Stat label="Revenue (this month)" value={formatMoney(s.revenue_this_month, cur)} />
          <Stat label="Active" value={s.active ?? 0} hint="Paid and running" />
          <Stat label="Ending in 3 days" value={s.expiring_in_3_days ?? 0} hint={`${s.expired ?? 0} already expired`} />
        </div>
      </section>
      <section className="bl-card p-4">
        <h2>Commissions ({c.percent}% per completed visit)</h2>
        <div className="bl-grid bl-grid--4" style={{ marginTop: '0.8rem' }}>
          <Stat label="Accrued" value={formatMoney(c.accrued_total, cur)} />
          <Stat label="Due" value={formatMoney(c.due, cur)} hint="Not yet paid by doctors" />
          <Stat label="Collected" value={formatMoney(c.collected, cur)} />
          <Stat label="Pending payments" value={data.pending_payments ?? 0} hint="Started, not confirmed" />
        </div>
      </section>
      <section className="bl-card p-4">
        <h2>Online visits (paid by patients)</h2>
        <div className="bl-grid bl-grid--4" style={{ marginTop: '0.8rem' }}>
          <Stat label="Collected (all time)" value={formatMoney(online.total, cur)} />
          <Stat label="Collected (this month)" value={formatMoney(online.this_month, cur)} />
          <Stat label="Awaiting payment" value={online.awaiting_payment ?? 0} hint="Slots held right now" />
          <Stat label="Refunds to send" value={online.refund_due ?? 0} hint="See the Refunds tab" />
        </div>
      </section>
      <section className="bl-card p-4">
        <h2>Doctors by plan</h2>
        <div className="bl-grid bl-grid--4" style={{ marginTop: '0.8rem' }}>
          {['weekly', 'monthly', 'commission'].map((p) => <Stat key={p} label={planLabel(p)} value={plans[p] ?? 0} />)}
        </div>
      </section>
    </>
  );
}

function Filter({ value, onChange, options, label }) {
  return (
    <label className="bl-field">{label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

function TableState({ loading, error, empty }) {
  if (loading) return <div className="bl-empty">Loading…</div>;
  if (error) return <div className="bl-empty">{error}</div>;
  if (empty) return <div className="bl-empty">Nothing to show.</div>;
  return null;
}

function Payments() {
  const [status, setStatus] = useState('');
  const [purpose, setPurpose] = useState('');
  const [page, setPage] = useState(1);
  const { items, total, loading, error } = useServerList('/admin/billing/payments', {
    ...(status ? { status } : {}), ...(purpose ? { purpose } : {}), limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE,
  });
  return (
    <section className="bl-card p-4">
      <div className="bl-row">
        <Filter label="Status" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[['', 'All'], ['paid', 'Paid'], ['pending', 'Pending'], ['failed', 'Failed']]} />
        <Filter label="Type" value={purpose} onChange={(v) => { setPurpose(v); setPage(1); }} options={[['', 'All'], ['subscription', 'Subscription'], ['dues', 'Commission dues'], ['appointment', 'Online visits']]} />
      </div>
      <div className="bl-table-wrap" style={{ marginTop: '0.8rem' }}>
        <table className="bl-table">
          <thead><tr><th>Date</th><th>Doctor</th><th>For</th><th className="is-num">Amount</th><th>Status</th></tr></thead>
          <tbody>
            {items.map((p) => (
              <tr key={p.id}>
                <td>{formatDay(p.paid_at || p.created_at)}</td>
                <td>{p.doctor_name ? `Dr. ${p.doctor_name.replace(/^Dr\.?\s+/i, '')}` : '—'}</td>
                <td>{PURPOSE[p.purpose] || p.purpose}{p.plan ? ` · ${planLabel(p.plan)}` : ''}<small>{p.provider} · {p.reference}</small></td>
                <td className="is-num">{formatMoney(p.amount, p.currency)}</td>
                <td><span className={`bl-badge ${BADGE[p.status] || ''}`}>{p.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
        <TableState loading={loading} error={error} empty={!loading && !error && items.length === 0} />
      </div>
      {total > PAGE_SIZE && (
        <div className="bl-pager"><span>{rangeText(page, items.length, total)}</span><Pager page={page} pageSize={PAGE_SIZE} total={total} onChange={setPage} /></div>
      )}
    </section>
  );
}

function Refunds({ setBanner }) {
  const queryClient = useQueryClient();
  const [reloadKey, setReloadKey] = useState(0);
  const [busyId, setBusyId] = useState(null);
  const { items, loading, error } = useServerList('/admin/billing/refunds', {}, reloadKey);

  const markDone = async (id) => {
    setBusyId(id);
    try {
      await adminApi.patch(`/admin/billing/appointments/${id}/refunded`);
      setReloadKey((n) => n + 1);
      queryClient.invalidateQueries({ queryKey: ['billing'] });
      setBanner({ type: 'success', text: 'Refund marked as done.' });
    } catch (e) {
      setBanner({ type: 'error', text: getErrorMessage(e) });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="bl-card p-4">
      <h2>Refunds to send</h2>
      <p className="bl-sub">Online visits that were paid and then cancelled. Refund the patient from the Paymob dashboard (Payments, then Refund), then mark it here.</p>
      <div className="bl-table-wrap">
        <table className="bl-table">
          <thead><tr><th>Visit</th><th>Patient</th><th>Doctor</th><th className="is-num">Amount</th><th /></tr></thead>
          <tbody>
            {items.map((r) => (
              <tr key={r.id}>
                <td>{r.reference_number || `#${r.id}`}<small>{formatDay(r.appointment_date)} · cancelled by {r.cancelled_by || 'n/a'}</small></td>
                <td>{r.patient_name}<small>{r.patient_email}</small></td>
                <td>{r.doctor_name ? `Dr. ${r.doctor_name.replace(/^Dr\.?\s+/i, '')}` : '—'}</td>
                <td className="is-num">{formatMoney(r.fee_at_booking)}<small>{r.payment_reference}</small></td>
                <td className="is-num"><button type="button" className="btn btn-sm btn-outline-primary" disabled={busyId === r.id} onClick={() => markDone(r.id)}>{busyId === r.id ? 'Saving…' : 'Mark refunded'}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <TableState loading={loading} error={error} empty={!loading && !error && items.length === 0} />
      </div>
    </section>
  );
}

function Ledger({ setBanner }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState('due');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const { items, total, loading, error } = useServerList('/admin/billing/ledger', {
    ...(status ? { status } : {}), limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE,
  }, reloadKey);

  const settle = useCallback(async () => {
    setBusy(true);
    setFormError('');
    try {
      await settleLedgerEntry(target.id);
      setTarget(null);
      setReloadKey((n) => n + 1);
      queryClient.invalidateQueries({ queryKey: ['billing'] });
      setBanner({ type: 'success', text: 'Commission marked as settled.' });
    } catch (e) {
      setFormError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }, [target, queryClient, setBanner]);

  return (
    <section className="bl-card p-4">
      <Filter label="Status" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[['due', 'Due'], ['paid', 'Paid'], ['', 'All']]} />
      <div className="bl-table-wrap" style={{ marginTop: '0.8rem' }}>
        <table className="bl-table">
          <thead><tr><th>Visit</th><th>Doctor</th><th className="is-num">Fee</th><th className="is-num">Commission</th><th>Status</th><th /></tr></thead>
          <tbody>
            {items.map((r) => (
              <tr key={r.id}>
                <td>{r.reference_number || '—'}<small>{formatDay(r.appointment_date)}</small></td>
                <td>{r.doctor_name ? `Dr. ${r.doctor_name.replace(/^Dr\.?\s+/i, '')}` : '—'}</td>
                <td className="is-num">{r.fee_at_booking != null ? formatMoney(r.fee_at_booking) : '—'}</td>
                <td className="is-num">{formatMoney(r.amount)}</td>
                <td><span className={`bl-badge ${BADGE[r.status] || ''}`}>{r.status === 'due' ? 'Due' : 'Paid'}</span></td>
                <td className="is-num">{r.status === 'due' && <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => { setFormError(''); setTarget(r); }}>Settle</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <TableState loading={loading} error={error} empty={!loading && !error && items.length === 0} />
      </div>
      {total > PAGE_SIZE && (
        <div className="bl-pager"><span>{rangeText(page, items.length, total)}</span><Pager page={page} pageSize={PAGE_SIZE} total={total} onChange={setPage} /></div>
      )}
      {target && (
        <Modal title="Settle commission" subtitle="Use this when the doctor paid you outside the website (cash or bank transfer)." onClose={() => setTarget(null)}>
          <p>Mark <b>{formatMoney(target.amount)}</b> from Dr. {String(target.doctor_name || '').replace(/^Dr\.?\s+/i, '')} (visit {target.reference_number || `#${target.id}`}) as paid?</p>
          {formError && <p className="cl-ad-error" role="alert">{formError}</p>}
          <div className="cl-ad-modal__actions">
            <button type="button" className="cl-pd-btn" onClick={() => setTarget(null)} disabled={busy}>Cancel</button>
            <button type="button" className="cl-pd-btn cl-pd-btn--primary" onClick={settle} disabled={busy}>{busy ? 'Saving…' : 'Mark as paid'}</button>
          </div>
        </Modal>
      )}
    </section>
  );
}