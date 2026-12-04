import { formatMoney } from '../../utils/billing';
import './billing.css';

/**
 * One line under an appointment (doctor view only): fee, platform commission and what the doctor keeps.
 * The commission becomes "due" when the visit is marked completed, not when it is booked.
 */
export default function AppointmentMoney({ appointment: a }) {
  if (!a || a.fee_at_booking == null) return null;
  const rate = Number(a.commission_rate) || 0;
  const completed = String(a.status || '').toLowerCase() === 'completed';
  return (
    <div className="bl-money" aria-label="Visit earnings">
      <span>Fee <b>{formatMoney(a.fee_at_booking)}</b></span>
      {rate > 0 ? (
        <>
          <span className="is-fee">Commission {rate}% <b>−{formatMoney(a.platform_fee)}</b>{completed ? '' : ' (charged when completed)'}</span>
          <span className="is-net">You keep <b>{formatMoney(a.doctor_net)}</b></span>
        </>
      ) : (
        <span className="is-net">No commission on this visit</span>
      )}
    </div>
  );
}
