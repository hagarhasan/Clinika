import { useState } from 'react';
import { updateMyClinic } from '../../api/doctorsApi';
import { getErrorMessage } from '../../api/client';

const EMPTY = { name: '', address: '', city: '', district: '', phone: '' };

/** The doctor's own clinic: what patients see when they book an in-person visit. */
export default function ClinicCard({ clinic, room, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const start = () => {
    setDraft({ ...EMPTY, ...Object.fromEntries(Object.keys(EMPTY).map((k) => [k, clinic?.[k] || ''])) });
    setError('');
    setEditing(true);
  };

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await updateMyClinic(Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, v.trim() || null])));
      await onSaved?.();
      setEditing(false);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const set = (key) => (event) => setDraft((d) => ({ ...d, [key]: event.target.value }));
  const fields = [
    ['name', 'Clinic name', true],
    ['address', 'Address', true],
    ['city', 'City', true],
    ['district', 'District', false],
    ['phone', 'Clinic phone', false],
  ];

  return (
    <section className="cl-pd-card cl-pd-section-card">
      <div className="cl-pd-section__head">
        <h2>My clinic</h2>
        {!editing && <button type="button" className="cl-pd-btn" onClick={start}>{clinic?.name ? 'Edit clinic' : 'Add my clinic'}</button>}
      </div>
      {editing ? (
        <form className="cl-pd-form" onSubmit={save}>
          {fields.map(([key, label, required]) => (
            <div className="cl-pd-field" key={key}>
              <label htmlFor={`clinic-${key}`}>{label}{required ? ' *' : ''}</label>
              <input id={`clinic-${key}`} value={draft[key]} onChange={set(key)} required={required} minLength={key === 'name' ? 2 : undefined} />
            </div>
          ))}
          {error && <p className="cl-pd-confirm__error cl-pd-field--wide" role="alert">{error}</p>}
          <div className="cl-pd-field--wide cl-pd-appt__actions">
            <button type="button" className="cl-pd-btn" disabled={saving} onClick={() => setEditing(false)}>Cancel</button>
            <button type="submit" className="cl-pd-btn cl-pd-btn--primary" disabled={saving}>{saving ? 'Saving...' : 'Save clinic'}</button>
          </div>
        </form>
      ) : clinic?.name ? (
        <dl className="cl-pd-info">
          <div><dt>Clinic</dt><dd>{clinic.name}</dd></div>
          <div><dt>Address</dt><dd>{[room && (/^room/i.test(room) ? room : `Room ${room}`), clinic.address, clinic.district, clinic.city].filter(Boolean).join(', ') || '—'}</dd></div>
          <div><dt>Phone</dt><dd>{clinic.phone || '—'}</dd></div>
        </dl>
      ) : (
        <p className="cl-pd-muted">You have not added your clinic yet. Patients need it to book an in-person visit.</p>
      )}
    </section>
  );
}
