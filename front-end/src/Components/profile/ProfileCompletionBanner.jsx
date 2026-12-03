import { Link, useLocation } from 'react-router-dom';
import '../billing/billing.css';

/**
 * Shown on every doctor page until the profile is complete. The list comes from the backend
 * (profile.profile_completion), so the rule lives in one place. Credentials are not required.
 */
export default function ProfileCompletionBanner({ completion }) {
  const { pathname } = useLocation();
  if (!completion || completion.complete) return null;
  const missing = completion.missing || [];
  const onProfile = pathname.endsWith('/my-profile');
  return (
    <div className="bl-alert bl-alert--warn bl-banner" role="status">
      <div>
        <strong>Complete your profile ({completion.percent}%)</strong>
        <span>Patients can only book you with full details. Still missing: {missing.map((m) => m.label).join(', ')}.</span>
      </div>
      {!onProfile && <Link to={missing[0]?.to || '/doctor-dashboard/my-profile'} className="btn btn-warning btn-sm">Complete now</Link>}
    </div>
  );
}
