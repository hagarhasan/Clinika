import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Helmet } from 'react-helmet-async';
import { formatDate, formatName } from '../../utils/format';
import { getErrorMessage } from '../../api/adminApi';
import { formatDateTime, Pager, showingRange } from './adminUi';
import { adminAllListQueryOptions, useAdminRequest } from './adminQueries';

const STATUS_KEYS = ['pending', 'confirmed', 'completed', 'cancelled', 'no_show'];
const STATUS_LABEL = { pending: 'Pending', confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled', no_show: 'Missed' };
const AUDIT_PAGE = 20;

const sum = (rows, key) => rows.reduce((acc, r) => acc + (r[key] || 0), 0);

function downloadCsv(name, header, rows) {
  const cell = (v) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [header, ...rows].map((r) => r.map(cell).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function AppointmentsReport() {
  const [range, setRange] = useState({ date_from: '', date_to: '' });
  const [applied, setApplied] = useState({});
  const reportQuery = useAdminRequest('/admin/reports/appointments', applied);
  const loading = reportQuery.isLoading;
  const data = reportQuery.data?.data || null;
  const daily = data && Array.isArray(data.daily) ? data.daily : [];
  const perDoctor = data && Array.isArray(data.per_doctor) ? data.per_doctor : [];
  // Read these once, up front, so nothing below touches `data.` while it is still null.
  const dateFrom = data ? data.date_from : '';
  const dateTo = data ? data.date_to : '';
  const max = Math.max(1, ...daily.map((d) => d.total));

  const apply = (event) => {
    event.preventDefault();
    setApplied(Object.fromEntries(Object.entries(range).filter(([, v]) => v)));
  };

  return (
    <>
      <form className="cl-pd-card cl-ad-toolbar" onSubmit={apply}>
        <div className="cl-ad-actions" style={{ alignItems: 'flex-end' }}>
          <div className="cl-pd-field"><label htmlFor="rp-from">From</label><input id="rp-from" type="date" value={range.date_from} onChange={(e) => setRange({ ...range, date_from: e.target.value })} /></div>
          <div className="cl-pd-field"><label htmlFor="rp-to">To</label><input id="rp-to" type="date" value={range.date_to} onChange={(e) => setRange({ ...range, date_to: e.target.value })} /></div>
          <button type="submit" className="cl-pd-btn cl-pd-btn--primary">Apply</button>
        </div>
        <button
          type="button"
          className="cl-pd-btn cl-ad-btn-icon"
          disabled={!data || !daily.length}
          onClick={() => downloadCsv(`appointments-${dateFrom}-to-${dateTo}.csv`, ['Date', ...STATUS_KEYS.map((k) => STATUS_LABEL[k]), 'Total'], daily.map((d) => [d.date, ...STATUS_KEYS.map((k) => d[k] || 0), d.total]))}
        >
          <span className="material-symbols-outlined" aria-hidden="true">download</span> Export CSV
        </button>
      </form>

      {reportQuery.isError && <div className="cl-ad-banner cl-ad-banner--error" role="alert">{reportQuery.error?.message || 'Could not load the report.'}</div>}
      {loading && <div className="cl-ad-loading" role="status"><span className="spinner-border spinner-border-sm" aria-hidden="true" /> Loading report…</div>}

      {data && !loading && (
        <>
          <p className="cl-pd-muted">Report period: {formatDate(dateFrom)} – {formatDate(dateTo)}</p>
          <div className="cl-ad-grid cl-ad-grid--4" style={{ marginBottom: '1.5rem' }}>
            {[['Total', sum(daily, 'total')], ...STATUS_KEYS.filter((k) => ['completed', 'cancelled', 'no_show'].includes(k)).map((k) => [STATUS_LABEL[k], sum(daily, k)])].map(([label, value]) => (
              <div key={label} className="cl-pd-card cl-ad-stat"><span><span className="cl-ad-stat__label">{label}</span><span className="cl-ad-stat__value">{value}</span></span></div>
            ))}
          </div>

          <section className="cl-pd-card cl-ad-info-card" style={{ marginBottom: '1.5rem' }}>
            <h3>Appointments per day</h3>
            {daily.length === 0 ? <p className="cl-ad-note">No appointments in this period.</p> : (
              <div className="cl-ad-bars" role="img" aria-label="Appointments per day">
                {daily.map((d) => (
                  <div key={d.date} className="cl-ad-bar-col" title={`${formatDate(d.date)}: ${d.total}`}>
                    <span style={{ height: `${(d.total / max) * 100}%` }} />
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="cl-pd-card cl-ad-table-card">
            <div className="cl-ad-table-scroll">
              <table className="cl-ad-table">
                <thead><tr><th>Doctor</th>{STATUS_KEYS.map((k) => <th key={k}>{STATUS_LABEL[k]}</th>)}<th>Total</th></tr></thead>
                <tbody>
                  {perDoctor.map((d) => (
                    <tr key={d.doctor_id}>
                      <td><span className="cl-ad-cell-title">Dr. {formatName(d.doctor)}</span></td>
                      {STATUS_KEYS.map((k) => <td key={k}>{d[k] || 0}</td>)}
                      <td><b>{d.total}</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!perDoctor.length && <div className="cl-ad-empty"><h3>No data for this period</h3></div>}
          </section>
        </>
      )}
    </>
  );
}

// Entity types the backend writes to the audit log. They are always offered as filters (with a
// count of 0 until something is logged); any other type found in the data is added automatically.
const KNOWN_ENTITIES = ['appointment', 'doctor', 'patient', 'user', 'clinic', 'specialty', 'contact_message', 'medical_record', 'prescription'];

const prettyEntity = (type) => String(type || 'other').replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

// The audit log is loaded once (all pages) and filtered here. Filter chips are built from the
// entity types that really exist in the data, so they always match what the backend stores.
function AuditLog() {
  const [entity, setEntity] = useState('');
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const query = useQuery({ ...adminAllListQueryOptions('/admin/audit-logs', { limit: 100 }), staleTime: 60 * 1000 });
  const all = useMemo(() => (Array.isArray(query.data?.data) ? query.data.data : []), [query.data]);

  const entityTypes = useMemo(() => {
    const counts = new Map();
    all.forEach((log) => {
      const key = log.entity_type || 'other';
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    KNOWN_ENTITIES.forEach((type) => { if (!counts.has(type)) counts.set(type, 0); });
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || KNOWN_ENTITIES.indexOf(a[0]) - KNOWN_ENTITIES.indexOf(b[0]));
  }, [all]);

  const actions = useMemo(() => {
    const counts = new Map();
    all
      .filter((log) => !entity || (log.entity_type || 'other') === entity)
      .forEach((log) => counts.set(log.action, (counts.get(log.action) || 0) + 1));
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [all, entity]);

  const filtered = useMemo(
    () => all.filter((log) => (!entity || (log.entity_type || 'other') === entity) && (!action || log.action === action)),
    [all, entity, action]
  );
  const rows = filtered.slice((page - 1) * AUDIT_PAGE, page * AUDIT_PAGE);
  const [from, to] = showingRange(page, AUDIT_PAGE, filtered.length, rows.length);
  const loading = query.isLoading;
  const error = query.isError ? getErrorMessage(query.error, 'Could not load the audit log.') : '';

  return (
    <>
      <section className="cl-pd-card cl-ad-toolbar">
        <div className="cl-ad-filters">
          <button type="button" className={`cl-ad-filter ${entity === '' ? 'is-active' : ''}`} onClick={() => { setEntity(''); setAction(''); setPage(1); }}>
            All ({all.length})
          </button>
          {entityTypes.map(([value, count]) => (
            <button key={value} type="button" style={count === 0 && entity !== value ? { opacity: 0.55 } : undefined} className={`cl-ad-filter ${entity === value ? 'is-active' : ''}`} onClick={() => { setEntity(value); setAction(''); setPage(1); }}>
              {prettyEntity(value)} ({count})
            </button>
          ))}
        </div>
        {actions.length > 1 && (
          <div className="cl-ad-filters" style={{ marginTop: '0.6rem' }}>
            <button type="button" className={`cl-ad-filter ${action === '' ? 'is-active' : ''}`} onClick={() => { setAction(''); setPage(1); }}>Any action</button>
            {actions.map(([value, count]) => (
              <button key={value} type="button" className={`cl-ad-filter ${action === value ? 'is-active' : ''}`} onClick={() => { setAction(value); setPage(1); }}>
                {prettyEntity(value)} ({count})
              </button>
            ))}
          </div>
        )}
      </section>
      <section className="cl-pd-card cl-ad-table-card">
        <div className="cl-ad-table-scroll">
          <table className="cl-ad-table">
            <thead><tr><th>When</th><th>Action</th><th>Entity</th><th>By (user id)</th></tr></thead>
            <tbody>
              {rows.map((log) => (
                <tr key={log.id}>
                  <td>{formatDateTime(log.created_at)}</td>
                  <td><span className="cl-ad-cell-title">{String(log.action).replace(/_/g, ' ')}</span></td>
                  <td>{log.entity_type}{log.entity_id ? ` #${log.entity_id}` : ''}</td>
                  <td>{log.user_id ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {loading && <div className="cl-ad-loading" role="status"><span className="spinner-border spinner-border-sm" aria-hidden="true" /> Loading…</div>}
        {error && <div className="cl-ad-banner cl-ad-banner--error" style={{ margin: '1rem' }} role="alert">{error}</div>}
        {!loading && !error && !filtered.length && <div className="cl-ad-empty"><h3>No log entries</h3></div>}
        <div className="cl-ad-foot">
          <span>Showing <b>{from} - {to}</b> of <b>{filtered.length}</b> entries</span>
          <Pager page={page} pageSize={AUDIT_PAGE} total={filtered.length} onChange={setPage} />
        </div>
      </section>
    </>
  );
}

export default function Reports() {
  const [tab, setTab] = useState('appointments');
  return (
    <>
      <Helmet><title>Reports | Clinika Admin</title></Helmet>
      <header className="cl-ad-head">
        <div><h1>Reports</h1><p>Appointment statistics for any period, and the log of admin actions.</p></div>
      </header>
      <div className="cl-ad-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'appointments'} className={`cl-ad-tab ${tab === 'appointments' ? 'is-active' : ''}`} onClick={() => setTab('appointments')}>
          <span className="material-symbols-outlined" aria-hidden="true">bar_chart</span> Appointments
        </button>
        <button type="button" role="tab" aria-selected={tab === 'audit'} className={`cl-ad-tab ${tab === 'audit' ? 'is-active' : ''}`} onClick={() => setTab('audit')}>
          <span className="material-symbols-outlined" aria-hidden="true">history</span> Audit log
        </button>
      </div>
      {tab === 'appointments' ? <AppointmentsReport /> : <AuditLog />}
    </>
  );
}
