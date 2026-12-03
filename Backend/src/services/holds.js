'use strict';
// الحجز الأونلاين بيتحجز مؤقتًا (awaiting_payment) لحد ما الدفع يتأكد. لو الوقت خلص من غير دفع بنلغيه ونفضّي الميعاد.
const { query, exec } = require('../db');

async function expireUnpaidAppointments(c) {
  const rows = await query(
    `UPDATE appointments SET status = 'cancelled', payment_status = 'expired', cancelled_by = 'system',
            cancellation_reason = 'Payment was not completed in time', updated_at = now()
     WHERE status = 'awaiting_payment' AND payment_expires_at IS NOT NULL AND payment_expires_at < now() RETURNING id`,
    [],
    c
  );
  if (rows.length) {
    await exec(`UPDATE payments SET status = 'failed' WHERE purpose = 'appointment' AND status = 'pending' AND appointment_id = ANY($1::int[])`, [rows.map((r) => r.id)], c);
  }
  return rows.length;
}

module.exports = { expireUnpaidAppointments };
