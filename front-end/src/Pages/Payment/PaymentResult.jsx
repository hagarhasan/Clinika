import { useCallback, useEffect, useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../context/AuthContext';
import { waitForPayment } from '../../api/billingApi';
import { formatMoney, billingErrorMessage } from '../../utils/billing';
import '../../Components/billing/billing.css';

const POLL_TIMEOUT_MS = 60000;

/**
 * Where Paymob sends the browser after the card page (/payment-result?payment=<reference>).
 * The query string is NOT trusted (anyone can type ?success=true): we only take our own
 * reference from it and ask the backend, which learns the real result from Paymob's signed webhook.
 */
export default function PaymentResult() {
  const [params] = useSearchParams();
  const reference = params.get('payment');
  const { token, role } = useAuth();
  const queryClient = useQueryClient();
  const [state, setState] = useState({ phase: reference ? 'checking' : 'no-ref', payment: null, error: '' });
  const [attempt, setAttempt] = useState(0);

  const check = useCallback(() => {
    if (!reference) return undefined;
    const controller = new AbortController();
    setState({ phase: 'checking', payment: null, error: '' });
    waitForPayment(reference, { timeoutMs: POLL_TIMEOUT_MS, signal: controller.signal })
      .then((payment) => {
        const phase = payment.status === 'paid' ? 'paid' : payment.status === 'failed' ? 'failed' : 'pending';
        setState({ phase, payment, error: '' });
        if (phase === 'paid') queryClient.invalidateQueries({ queryKey: ['billing'] });
      })
      .catch((error) => {
        if (error?.name === 'AbortError') return;
        setState({ phase: 'error', payment: null, error: error?.status === 404 ? 'We could not find this payment.' : billingErrorMessage(error) });
      });
    return () => controller.abort();
  }, [reference, queryClient]);

  useEffect(() => check(), [check, attempt]);

  const isDoctor = Boolean(token) && role === 'doctor';
  const { phase, payment, error } = state;
  const isDues = payment?.purpose === 'commission_dues' || payment?.purpose === 'dues';
  const isAppointment = payment?.purpose === 'appointment';

  const billingLink = isDoctor
    ? <Link className="btn btn-primary" to="/doctor-dashboard/billing">Go to Billing</Link>
    : <Link className="btn btn-primary" to="/login">Sign in</Link>;
  const apptLink = <Link className="btn btn-primary" to="/patient-dashboard/my-appointments">My appointments</Link>;
  const rebookLink = <Link className="btn btn-primary" to="/doctors">Find a doctor</Link>;
  const homeLink = <Link className="btn btn-outline-secondary" to="/">Back to Home</Link>;

  let content;
  if (phase === 'checking') {
    content = (
      <>
        <div className="bl-result__icon is-wait"><div className="bl-spinner" /></div>
        <h1>Confirming your payment…</h1>
        <p>This usually takes a few seconds. Please keep this page open and do not pay again.</p>
      </>
    );
  } else if (phase === 'paid') {
    content = (
      <>
        <div className="bl-result__icon is-ok" aria-hidden="true">✓</div>
        <h1>Payment received</h1>
        {payment?.amount != null && <div className="bl-result__amount">{formatMoney(payment.amount, payment.currency)}</div>}
        <p>
          {isAppointment
            ? 'Your online visit is booked. You can find it, and the meeting link, in My Appointments.'
            : isDues
            ? 'Your commission dues were settled. Thank you!'
            : isDoctor
              ? 'Your subscription is active. Patients can find and book you.'
              : 'Your subscription payment was received. Your request is waiting for admin approval; you will be able to sign in as soon as it is approved.'}
        </p>
        <div className="bl-result__actions">{isAppointment ? apptLink : billingLink}{homeLink}</div>
      </>
    );
  } else if (phase === 'failed') {
    content = (
      <>
        <div className="bl-result__icon is-fail" aria-hidden="true">✕</div>
        <h1>Payment did not go through</h1>
        <p>No money was taken from you. {isAppointment ? 'The slot was released, so you can book again.' : isDoctor ? 'You can try again from the Billing page.' : 'Once your account is approved, you can pay from the Billing page after signing in.'}</p>
        <div className="bl-result__actions">{isAppointment ? rebookLink : billingLink}{homeLink}</div>
      </>
    );
  } else if (phase === 'pending') {
    content = (
      <>
        <div className="bl-result__icon is-wait" aria-hidden="true">…</div>
        <h1>Still confirming</h1>
        <p>The bank has not confirmed the payment yet. Please do not pay again: if it went through, it will appear automatically in a few minutes.</p>
        <div className="bl-result__actions">
          <button type="button" className="btn btn-primary" onClick={() => setAttempt((n) => n + 1)}>Check again</button>
          {homeLink}
        </div>
      </>
    );
  } else if (phase === 'error') {
    content = (
      <>
        <div className="bl-result__icon is-fail" aria-hidden="true">!</div>
        <h1>We could not check the payment</h1>
        <p>{error}</p>
        <div className="bl-result__actions">
          <button type="button" className="btn btn-primary" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
          {homeLink}
        </div>
      </>
    );
  } else {
    content = (
      <>
        <div className="bl-result__icon is-fail" aria-hidden="true">?</div>
        <h1>No payment to show</h1>
        <p>This page opens after a payment. If you just paid, go back to the website and check your Billing page.</p>
        <div className="bl-result__actions">{homeLink}</div>
      </>
    );
  }

  return (
    <>
      <Helmet><title>Payment | Clinika</title></Helmet>
      <main className="container"><div className="bl-result" role="status" aria-live="polite">{content}</div></main>
    </>
  );
}
