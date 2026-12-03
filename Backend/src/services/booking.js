'use strict';
const crypto = require('crypto');
const settings = require('../config');
const { HttpError } = require('../errors');
const { query, scalar, one, exec, isUniqueViolation, insert } = require('../db');
const { notify, logActivity } = require('./notifications');
const { findSlot } = require('./slots');
const { nowLocal, normMinute, hhmm, pad } = require('../utils/time');
const { commissionFor } = require('./billingMath');
const { expireUnpaidAppointments } = require('./holds');

async function createBooking(c, { patient, doctor, appointmentDate, startTime, reason, consultationType, actor, status = null, clinicId = null }) {
  await expireUnpaidAppointments(c);
  if (!doctor.is_active || doctor.billing_active === false) throw new HttpError(400, 'This doctor is not available for booking');
  if (consultationType === 'online' && !doctor.offers_online) {
    throw new HttpError(400, 'This doctor does not offer online consultations');
  }

  if (!doctor.accepting_new_patients) {
    const seenBefore = await scalar(
      `SELECT id FROM appointments WHERE doctor_id = $1 AND patient_id = $2 AND status <> 'cancelled' LIMIT 1`,
      [doctor.id, patient.id],
      c
    );
    if (seenBefore === null) throw new HttpError(400, 'This doctor is not accepting new patients');
  }

  const slot = await findSlot(doctor, appointmentDate, startTime, clinicId, c);
  const start = normMinute(startTime);

  const clash = await scalar(
    `SELECT id FROM appointments WHERE patient_id = $1 AND appointment_date = $2::date AND start_time = $3::time
       AND status IN ('pending','confirmed','awaiting_payment')`,
    [patient.id, appointmentDate, start],
    c
  );
  if (clash) throw new HttpError(409, 'The patient already has an appointment at this time');

  const rate = doctor.billing_plan === 'commission' ? Number(doctor.commission_rate || 0) : 0;
  const commission = { rate, ...commissionFor(doctor.consultation_fee, rate) };

  // الكشف الأونلاين اللي المريض بيحجزه بنفسه لازم يتدفع أونلاين: الميعاد بيتحجز مؤقتًا لحد ما الدفع يتأكد.
  // الأدمن (status محدد) والكشف الحضوري (بيتدفع في العيادة) مش بيتأثروا.
  const needsPayment =
    settings.ONLINE_PAYMENT_REQUIRED && (consultationType === 'online' || settings.PREPAY_IN_PERSON) && !status && actor.role === 'patient' && Number(doctor.consultation_fee) > 0;
  const finalStatus = needsPayment ? 'awaiting_payment' : status || (settings.AUTO_CONFIRM_APPOINTMENTS ? 'confirmed' : 'pending');
  let appt;
  try {
    appt = await insert(
      'appointments',
      {
        patient_id: patient.id,
        doctor_id: doctor.id,
        appointment_date: appointmentDate,
        start_time: start,
        end_time: slot.end_time,
        status: finalStatus,
        reason: reason ?? null,
        reminder_sent: false,
        consultation_type: consultationType,
        fee_at_booking: doctor.consultation_fee,
        // لقطة العمولة وقت الحجز: بتفضل ثابتة حتى لو الدكتور غيّر خطته بعد كده. الخصم الفعلي بيتسجل لما الكشف يتم.
        commission_rate: commission.rate,
        platform_fee: commission.platform_fee,
        doctor_net: commission.doctor_net,
        clinic_id: slot.clinic_id,
        payment_status: needsPayment ? 'awaiting' : 'not_required',
        payment_expires_at: needsPayment ? new Date(Date.now() + settings.PAYMENT_HOLD_MINUTES * 60000) : null,
        created_at: new Date(),
        updated_at: new Date(),
      },
      c
    );
  } catch (e) {
    if (isUniqueViolation(e)) throw new HttpError(409, 'This time slot is already booked');
    throw e;
  }

  const reference = `APT-${nowLocal().year}-${pad(appt.id, 4)}`;

  const meetingLink =
    consultationType === 'online' ? `${settings.ONLINE_MEETING_BASE_URL.replace(/\/+$/, '')}/Clinika-${crypto.randomBytes(8).toString('hex')}` : null;
  await exec('UPDATE appointments SET reference_number = $1, meeting_link = $2 WHERE id = $3', [reference, meetingLink, appt.id], c);

  const when = `${appointmentDate} ${hhmm(start)}`;
  if (needsPayment) {
    // الدكتور مبيعرفش بالحجز غير بعد ما الدفع يتأكد
    await notify(c, patient.user_id, 'Complete your payment', `Pay within ${settings.PAYMENT_HOLD_MINUTES} minutes to confirm your visit with Dr. ${doctor.full_name} on ${when} (${reference}).`, 'appointment');
  } else {
    await notify(c, doctor.user_id, 'New appointment', `${patient.full_name} booked ${when} (${reference}).`, 'appointment');
    await notify(c, patient.user_id, 'Appointment booked', `Your appointment with Dr. ${doctor.full_name} on ${when} was booked (${reference}).`, 'appointment');
  }
  await logActivity(c, actor.id, 'appointment_booked', 'appointment', appt.id, `${patient.full_name} booked Dr. ${doctor.full_name} on ${when}`);
  return appt.id;
}

module.exports = { createBooking };