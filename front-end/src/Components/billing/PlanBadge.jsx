import { planLabel } from '../../utils/billing';
import './billing.css';

/**
 * Admin helper: which plan a doctor chose and whether the upfront payment is done.
 * `billing` is the object the API puts on a doctor: { plan, billing_active, days_left, commission_rate }.
 */
export default function PlanBadge({ billing, showState = true }) {
  if (!billing) return <span className="bl-badge">—</span>;
  const isSubscription = billing.plan === 'weekly' || billing.plan === 'monthly';
  return (
    <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '0.3rem' }}>
      <span className="bl-badge bl-badge--primary">
        {isSubscription ? `${planLabel(billing.plan)} plan` : `Commission ${Number(billing.commission_rate) || 0}%`}
      </span>
      {showState && (isSubscription ? (
        <span className={`bl-badge ${billing.billing_active ? 'bl-badge--success' : 'bl-badge--warn'}`}>
          {billing.billing_active ? `Paid · ${billing.days_left}d left` : 'Not paid'}
        </span>
      ) : (
        <span className="bl-badge">No upfront payment</span>
      ))}
    </span>
  );
}
