import { Link, useLocation } from 'react-router-dom';
import './billing.css';

/** Shown at the top of the doctor dashboard while the subscription is not active (profile.billing.billing_active === false). */
export default function SubscriptionBanner({ billing }) {
  const { pathname } = useLocation();
  if (!billing || billing.billing_active !== false) return null;
  if (pathname.endsWith('/billing')) return null;
  const expired = Boolean(billing.subscription_expires_at);
  return (
    <div className="bl-alert bl-alert--warn bl-banner" role="alert">
      <div>
        <strong>{expired ? 'Your subscription has expired' : 'Your subscription is not active yet'}</strong>
        <span>You are hidden from patients and nobody can book with you until you {expired ? 'renew' : 'subscribe'}.</span>
      </div>
      <Link to="/doctor-dashboard/billing" className="btn btn-primary btn-sm">{expired ? 'Renew now' : 'Subscribe now'}</Link>
    </div>
  );
}
