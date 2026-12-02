import { formatMoney } from '../../utils/billing';
import { useBillingPlans } from '../../hooks/useBilling';
import './billing.css';

/**
 * Three cards for the doctor registration form: weekly / monthly subscription, or a percentage of every visit.
 * Prices come from GET /billing/plans, so changing them in the backend env updates this screen.
 */
export default function PlanPicker({ value, onChange, disabled = false, invalid = false }) {
  const { data, isLoading, isError, refetch } = useBillingPlans();
  const currency = data?.currency || 'EGP';
  const byId = Object.fromEntries((data?.plans || []).map((p) => [p.id, p]));
  const weekly = byId.weekly;
  const monthly = byId.monthly;
  const commission = byId.commission;
  const percent = commission?.percent ?? data?.commission_percent;

  // How much cheaper the monthly plan is compared with paying weekly for the same 30 days.
  const saving = weekly && monthly && monthly.days
    ? Math.round((1 - monthly.price / ((weekly.price / weekly.days) * monthly.days)) * 100)
    : 0;

  const options = [
    {
      id: 'weekly',
      name: 'Weekly',
      price: weekly ? formatMoney(weekly.price, currency) : '—',
      per: weekly ? `/ ${weekly.days} days` : '',
      meta: 'Pay upfront. Keep 100% of every visit fee.',
    },
    {
      id: 'monthly',
      name: 'Monthly',
      price: monthly ? formatMoney(monthly.price, currency) : '—',
      per: monthly ? `/ ${monthly.days} days` : '',
      meta: 'Pay upfront. Keep 100% of every visit fee.',
      tag: saving > 0 ? `Save ${saving}%` : '',
    },
    {
      id: 'commission',
      name: 'Per visit',
      price: percent !== undefined ? `${percent}%` : '—',
      per: 'of each visit',
      meta: 'No upfront payment. The fee is taken only from completed visits.',
    },
  ];

  return (
    <div>
      <fieldset className="bl-plans" disabled={disabled} aria-describedby="bl-plan-hint">
        <legend className="visually-hidden">Choose how you want to pay Clinika</legend>
        {options.map((o) => (
          <label key={o.id} className={`bl-plan ${value === o.id ? 'is-selected' : ''}`}>
            <input type="radio" name="billing_plan" value={o.id} checked={value === o.id} onChange={() => onChange(o.id)} />
            {o.tag && <span className="bl-plan__tag">{o.tag}</span>}
            <span className="bl-plan__check" aria-hidden="true" />
            <span className="bl-plan__name">{o.name}</span>
            <span className="bl-plan__price">{isLoading ? '…' : o.price} <small>{o.per}</small></span>
            <p className="bl-plan__meta">{o.meta}</p>
          </label>
        ))}
      </fieldset>
      <p id="bl-plan-hint" className={`bl-plan-hint ${invalid ? 'is-error' : ''}`}>
        {invalid && !value
          ? 'Please choose a plan to continue.'
          : value === 'commission'
            ? 'Nothing to pay now. Your request is sent for admin approval.'
            : value
              ? 'After you submit, you will be taken to the secure payment page. Your account is activated once an admin approves it.'
              : 'You can change your plan later from your dashboard.'}
        {isError && (
          <>
            {' '}Prices could not be loaded.{' '}
            <button type="button" className="btn btn-link btn-sm p-0 align-baseline" onClick={() => refetch()}>Retry</button>
          </>
        )}
      </p>
    </div>
  );
}
