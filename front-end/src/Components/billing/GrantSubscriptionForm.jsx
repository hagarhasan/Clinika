import { useState } from 'react';
import './billing.css';

/** Admin: give a doctor a subscription by hand (they paid by bank transfer / InstaPay). */
export default function GrantSubscriptionForm({ onGrant, busy = false }) {
  const [plan, setPlan] = useState('monthly');
  const [note, setNote] = useState('');
  return (
    <form
      className="bl-grant"
      onSubmit={(event) => {
        event.preventDefault();
        onGrant(plan, note.trim());
      }}
    >
      <h3>Grant a subscription</h3>
      <p>Use this when the doctor paid outside the website. It adds the plan&apos;s days (or extends the current ones) and is recorded as a manual payment.</p>
      <div className="bl-row">
        <label className="bl-field">
          Plan
          <select value={plan} onChange={(e) => setPlan(e.target.value)} disabled={busy}>
            <option value="weekly">Weekly (7 days)</option>
            <option value="monthly">Monthly (30 days)</option>
          </select>
        </label>
        <label className="bl-field" style={{ flex: 1, minWidth: 180 }}>
          Note (optional)
          <input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="e.g. InstaPay ref 123456" disabled={busy} />
        </label>
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>{busy ? 'Saving…' : 'Grant'}</button>
      </div>
    </form>
  );
}
