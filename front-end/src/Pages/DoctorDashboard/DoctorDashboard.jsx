import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { getMe } from '../../api/authApi';
import { getMyDoctorProfile, getDoctorStats, getSlots, getSchedules } from '../../api/doctorsApi';
import { getTodayAppointments, listAppointments } from '../../api/appointmentsApi';
import DashboardLayout from '../../Components/Dashboard/DashboardLayout';
import { dashboardNavConfig } from '../../Components/Dashboard/navConfig';
import { formatName } from '../../utils/format';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';
import { useUnreadCount } from '../../hooks/useNotifications';
import SubscriptionBanner from '../../Components/billing/SubscriptionBanner';
import ProfileCompletionBanner from '../../Components/profile/ProfileCompletionBanner';
import { getLogoutDestination } from '../../utils/logoutNavigation';


export const TOKEN_KEY = 'token';
export const errMsg = (e) => {
  const d = e?.detail;
  if (typeof d === 'string') return d;
  if (Array.isArray(d)) return d.map((x) => x.msg).filter(Boolean).join(', ');
  return e?.message || 'Something went wrong';
};
export const hhmm = (t) => (t || '').slice(0, 5);
export const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const to12 = (t) => {
  const h = Number(t.slice(0, 2));
  return `${String(h % 12 || 12).padStart(2, '0')}:${t.slice(3, 5)} ${h < 12 ? 'AM' : 'PM'}`;
};
export const fmtDate = (d) =>
  d ? new Date(`${d}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
export const isoDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const dayText = (d) => {
  const diff = Math.round((new Date(`${d}T00:00:00`) - new Date(new Date().toDateString())) / 864e5);
  const tag = { 0: 'Today', 1: 'Tomorrow', '-1': 'Yesterday' }[diff];
  return tag ? `${tag}, ${fmtDate(d)}` : fmtDate(d);
};
export const initials = (n = '') =>
  n.trim().split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
export const drName = (n = '') => formatName(n);

// Colours are CSS variables (see theme.css) so the whole doctor portal follows light/dark mode.
export const C = {
  primary: 'var(--doc-primary)', text: 'var(--doc-text)', muted: 'var(--doc-muted)', secondary: 'var(--doc-secondary)',
  low: 'var(--doc-low)', container: 'var(--doc-container)', high: 'var(--doc-high)', white: 'var(--doc-white)',
  border: 'var(--doc-border)', outline: 'var(--doc-outline)', errBg: 'var(--doc-err-bg)', errText: 'var(--doc-err-text)',
  error: 'var(--doc-error)', primaryFixed: 'var(--doc-primary-fixed)', sec: 'var(--doc-sec)',
};
export const card = { backgroundColor: 'var(--doc-white)', borderRadius: '16px', boxShadow: 'var(--doc-card-shadow)', padding: '24px' };
export const pill = (bg, color) => ({
  display: 'inline-flex', alignItems: 'center', gap: '6px', backgroundColor: bg, color,
  padding: '4px 12px', borderRadius: '999px', fontSize: '11px', fontWeight: 700,
  letterSpacing: '0.06em', textTransform: 'uppercase',
});
export const btn = (bg, color, extra = {}) => ({
  backgroundColor: bg, color, padding: '10px 16px', borderRadius: '12px', border: 'none',
  fontWeight: 600, fontSize: 14, cursor: 'pointer', ...extra,
});
export const STATUS_UI = {
  pending: { bg: C.secondary, color: 'var(--doc-text)', dot: C.sec },
  confirmed: { bg: C.primaryFixed, color: C.primary, dot: C.primary },
  completed: { bg: C.container, color: C.muted, dot: C.primary },
  cancelled: { bg: C.errBg, color: C.errText, dot: C.error },
  rejected: { bg: C.errBg, color: C.errText, dot: C.error },
  no_show: { bg: C.errBg, color: C.errText, dot: C.error },
};

const DoctorDataContext = createContext(null);
export const useDoctorData = () => useContext(DoctorDataContext);

export default function DoctorDashboard() {
  const navigate = useNavigate();
  const location = useLocation();
  const { logout: authLogout, token } = useAuth();
  const { showToast } = useToast();
  const unread = useUnreadCount().data?.unread ?? 0;
  // Download every doctor page once when the dashboard opens, so tabs open instantly.
  useEffect(() => {
    import('./DoctorOverview');
    import('./DoctorAppointments');
    import('./DoctorAvailability');
    import('./DoctorBilling');
    import('./DashDoctProfile');
    import('../Shared/NotificationsPage');
  }, []);
  const [state, setState] = useState({
    user: null, profile: null, stats: null, today: [], appointments: [], slots: [], schedules: [], loading: true, error: '',
  });
  const logout = useCallback(() => {
    const redirectTo = getLogoutDestination(location);
    authLogout();
    showToast({
      type: 'info',
      title: 'Logged Out',
      message: 'You have been logged out successfully. Stay safe & healthy!',
    });
    setState((p) => ({ ...p, user: null, profile: null, loading: false }));
    navigate(redirectTo, { replace: true });
  }, [navigate, location, authLogout, showToast]);

  const load = useCallback(async (isActive = () => true) => {
    if (!token) {
      if (isActive()) {
        setState((p) => ({ ...p, loading: false, error: '' }));
      }
      return;
    }
    if (isActive()) setState((p) => ({ ...p, loading: true, error: '' }));
    try {
      const me = await getMe();
      if (!isActive()) return;
      if (!me || me.role !== 'doctor') {
        setState((p) => ({ ...p, loading: false, error: 'This account is not a doctor account.' }));
        return;
      }

      const prof = await getMyDoctorProfile();
      if (!isActive()) return;

      const docId = Number(prof?.id);
      const validId = Number.isInteger(docId) && docId > 0;
      const [st, td, ap, sl, sc] = await Promise.all([
        getDoctorStats().catch(() => null),
        getTodayAppointments().catch(() => ({ data: [] })),
        listAppointments({ limit: 100 }).catch(() => ({ data: [] })),
        validId ? getSlots(docId, isoDate()).catch(() => []) : [],
        validId ? getSchedules(docId).catch(() => []) : [],
      ]);
      if (!isActive()) return;

      setState({
        user: me, profile: prof, stats: st ?? null,
        today: Array.isArray(td?.data) ? td.data : [],
        appointments: Array.isArray(ap?.data) ? ap.data : [],
        slots: Array.isArray(sl) ? sl : [],
        schedules: Array.isArray(sc) ? sc : [],
        loading: false, error: '',
      });
    } catch (e) {
      if (!isActive()) return;
      const code = e?.status;
      if (code === 401 || code === 403) {
        setState((p) => ({ ...p, loading: false, error: '' }));
        return;
      }
      setState((p) => ({ ...p, loading: false, error: errMsg(e) }));
    }
  }, [token]);

  useEffect(() => {
    let active = true;
    const t = setTimeout(() => load(() => active), 0);
    return () => { active = false; clearTimeout(t); };
  }, [load]);

  const refresh = useCallback(() => load(() => true), [load]);
  const setUser = useCallback((fn) => setState((p) => ({ ...p, user: typeof fn === 'function' ? fn(p.user) : fn })), []);
  const setProfile = useCallback((fn) => setState((p) => ({ ...p, profile: typeof fn === 'function' ? fn(p.profile) : fn })), []);
  const setAppointments = useCallback((fn) => setState((p) => ({ ...p, appointments: typeof fn === 'function' ? fn(p.appointments) : fn })), []);
  const setSchedules = useCallback((fn) => setState((p) => ({ ...p, schedules: typeof fn === 'function' ? fn(p.schedules) : fn })), []);

  const ctx = useMemo(
    () => ({ ...state, setUser, setProfile, setAppointments, setSchedules, refresh }),
    [state, setUser, setProfile, setAppointments, setSchedules, refresh]
  );

  const name = drName(state.user?.full_name || [state.user?.first_name, state.user?.last_name].filter(Boolean).join(' ') || 'Doctor');
  const specialty = state.profile?.specialty?.name || 'General Medicine';

  return (
    <DoctorDataContext.Provider value={ctx}>
      <Helmet><title>Doctor Portal | Clinika</title></Helmet>
      <DashboardLayout
        role="doctor"
        portalLabel={dashboardNavConfig.doctor.portalLabel}
        userName={name}
        userSubtitle={specialty}
        navItems={dashboardNavConfig.doctor.items}
        badge={unread}
        unread={unread}
        onLogout={logout}
      >
        {state.error && (
          <div style={{ ...card, backgroundColor: 'var(--doc-err-bg)', color: 'var(--doc-err-text)', fontSize: 13, padding: '12px 16px', marginBottom: 18 }}>
            <i className="fa-solid fa-circle-exclamation" /> {state.error}
          </div>
        )}
        <SubscriptionBanner billing={state.profile?.billing} />
        <ProfileCompletionBanner completion={state.profile?.profile_completion} />
        <Outlet context={{ user: state.user, profile: state.profile, refresh }} />
      </DashboardLayout>
    </DoctorDataContext.Provider>
  );
}
