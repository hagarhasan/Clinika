import { useState } from 'react';
import { Link } from 'react-router-dom';
import Avatar from '../../Components/ui/Avatar';
import { useDoctorData, to12, hhmm, toMin, C, card, pill, btn, STATUS_UI } from './DoctorDashboard';

export default function DoctorOverview() {
  const { today, appointments, profile, schedules, loading } = useDoctorData();
  const [demoView, setDemoView] = useState(false);

  const list = demoView
    ? [
        { id: 'd1', patient_name: 'Omar Khaled', start_time: '09:30', duration_minutes: 30, consultation_type: 'in_person', status: 'confirmed', note: 'Consultation Room 3B' },
        { id: 'd2', patient_name: 'Mona Hassan', start_time: '11:00', duration_minutes: 30, consultation_type: 'online', status: 'confirmed', note: 'Tele-consult Link Prepared' },
        { id: 'd3', patient_name: 'Karim Youssef', start_time: '14:15', duration_minutes: 45, consultation_type: 'in_person', status: 'pending', note: 'Routine Checkup Request' },
      ]
    : (today.length ? today : appointments.slice(0, 5));

  const bookedCount = list.length;

  // Daily capacity comes from the real working hours for today, not a made-up number.
  // day_of_week: Monday = 0 ... Sunday = 6 (same convention as the availability page).
  const todayIdx = (new Date().getDay() + 6) % 7;
  const todaySchedules = (Array.isArray(schedules) ? schedules : [])
    .filter((sc) => Number(sc.day_of_week) === todayIdx && sc.is_active !== false && sc.start_time && sc.end_time)
    .sort((a, b) => toMin(hhmm(a.start_time)) - toMin(hhmm(b.start_time)));
  const slotMins = Number(profile?.slot_duration_minutes) > 0 ? Number(profile.slot_duration_minutes) : 30;
  const totalSlots = todaySchedules.reduce(
    (sum, sc) => sum + Math.max(0, Math.floor((toMin(hhmm(sc.end_time)) - toMin(hhmm(sc.start_time))) / slotMins)),
    0
  );
  const takenToday = today.filter((a) => !['cancelled', 'rejected', 'no_show'].includes(String(a.status || '').toLowerCase())).length;
  const usedSlots = Math.min(takenToday, totalSlots);
  const remaining = Math.max(0, totalSlots - takenToday);
  const pct = totalSlots ? Math.min(100, Math.round((takenToday / totalSlots) * 100)) : 0;

  return (
    <div className="cl-doctor-overview-grid">
      {/* Left: Today's Appointments */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: C.text }}>Today&apos;s Appointments</h2>
            <span style={pill(C.primaryFixed, C.primary)}>{bookedCount} Active</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              type="button"
              onClick={() => setDemoView((v) => !v)}
              style={btn(C.low, C.text, { border: `1px solid ${C.border}`, padding: '6px 12px', fontSize: 12 })}
            >
              {demoView ? 'Live Data' : 'Toggle Demo View'}
            </button>
            <Link to="/doctor-dashboard/manage-appointments" style={{ fontSize: 13, fontWeight: 700, color: C.primary, textDecoration: 'none' }}>
              View All →
            </Link>
          </div>
        </div>

        {loading ? (
          <div style={card}>Loading appointments...</div>
        ) : list.length === 0 ? (
          <div style={{ ...card, textAlign: 'center', color: C.muted }}>No appointments scheduled for today.</div>
        ) : (
          list.map((a, idx) => {
            const pName = a.patient_name || a.patient?.full_name || `Patient #${a.id ?? idx + 1}`;
            const stKey = (a.status || 'pending').toLowerCase();
            const st = STATUS_UI[stKey] || STATUS_UI.pending;
            const isOnline = a.consultation_type === 'online';
            const tStr = a.start_time ? to12(hhmm(a.start_time)) : '09:30 AM';
            return (
              <div key={a.id ?? idx} style={{ ...card, padding: '18px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <Avatar
                    bare
                    src={a.patient?.avatar_url}
                    name={pName}
                    style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: C.primaryFixed, color: C.primary, display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 14, flexShrink: 0, objectFit: 'cover' }}
                  />
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 15, color: C.text }}>{pName}</strong>
                      <span style={pill(C.low, C.muted)}>{isOnline ? 'Online' : 'In-person'}</span>
                    </div>
                    <div style={{ fontSize: 12, color: C.muted, marginTop: 4 }}>
                      <i className="fa-regular fa-clock" /> {tStr} • {a.duration_minutes || profile?.slot_duration_minutes || 30} mins • {a.note || a.reason || (isOnline ? 'Tele-consult Link Prepared' : 'Consultation Room')}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={pill(st.bg, st.color)}>
                    <span style={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: st.dot }} />
                    {stKey}
                  </span>
                  <Link to="/doctor-dashboard/manage-appointments" style={{ ...btn(C.low, C.text, { border: `1px solid ${C.border}`, textDecoration: 'none', padding: '8px 14px', fontSize: 13 }) }}>
                    {stKey === 'pending' ? 'Review' : 'View Details'}
                  </Link>
                </div>
              </div>
            );
          })
        )}
      </section>

      {/* Right: Daily Capacity & Clinic */}
      <aside style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ ...card, padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <strong style={{ fontSize: 16, color: C.text }}>Daily Capacity</strong>
            <span style={{ fontSize: 11, fontWeight: 700, color: C.primary }}>{usedSlots} / {totalSlots} SLOTS</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div
              role="img"
              aria-label={`${pct}% of today's slots are booked`}
              style={{ width: 58, height: 58, borderRadius: '50%', background: `conic-gradient(${C.primary} ${pct * 3.6}deg, ${C.container} 0deg)`, display: 'grid', placeItems: 'center', flexShrink: 0 }}
            >
              <div style={{ width: 44, height: 44, borderRadius: '50%', backgroundColor: C.white, display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 13, color: C.text }}>{pct}%</div>
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 14, color: C.text }}>{totalSlots ? `${remaining} Slots Remaining` : 'No working hours today'}</div>
              <div style={{ fontSize: 12, color: C.muted }}>{totalSlots ? 'Synchronized with active schedule' : 'Set your hours in Availability'}</div>
            </div>
          </div>

          {todaySchedules.map((sc, i) => (
            <div key={sc.id ?? i} style={{ backgroundColor: C.low, padding: '10px 12px', borderRadius: 10, fontSize: 12, display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ fontWeight: 600, color: C.text }}>{to12(hhmm(sc.start_time))} - {to12(hhmm(sc.end_time))}</span>
              <span style={{ color: C.muted }}>Working Hours</span>
            </div>
          ))}
        </div>

        <div style={{ ...card, padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: C.primaryFixed, color: C.primary, display: 'grid', placeItems: 'center', fontWeight: 700 }}>+</div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 14, color: C.text }}>{profile?.clinic?.name || 'Clinika Medical Center'}</div>
              <div style={{ fontSize: 12, color: C.muted }}>{profile?.clinic?.address || profile?.room || 'Consultation Suite'}</div>
            </div>
          </div>
          <p style={{ margin: 0, fontSize: 12, color: C.muted, lineHeight: 1.5 }}>
            Need to adjust working days or consultation durations? Updates sync with booking slots.
          </p>
          <Link to="/doctor-dashboard/manage-availability" style={{ ...btn(C.low, C.primary, { border: `1px solid ${C.border}`, textDecoration: 'none', textAlign: 'center', fontSize: 13 }) }}>
            <i className="fa-regular fa-clock" /> Update Time Slots
          </Link>
        </div>
      </aside>
    </div>
  );
}