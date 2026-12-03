'use strict';
const { exec } = require('../db');

/**
 * لما كشف يتم (completed) والدكتور على خطة النسبة: بنسجّل العمولة كمستحقة عليه في دفتره.
 * مرة واحدة بس لكل موعد (UNIQUE على appointment_id) فتكرار الاستدعاء مبيخصمش مرتين.
 * المواعيد القديمة (قبل الميزة) platform_fee فيها NULL فمبتتخصمش بأثر رجعي. بيرجّع true لو اتسجلت فعلًا.
 */
async function recordCommission(c, appt, { collected = false } = {}) {
  const amount = Number(appt.platform_fee);
  if (!(amount > 0)) return false;
  const r = await exec(
    `INSERT INTO doctor_ledger (doctor_id, appointment_id, kind, amount, status, created_at, settled_at)
     VALUES ($1, $2, 'commission', $3, $4, $5, $6) ON CONFLICT (appointment_id) DO NOTHING`,
    // لو الكشف اتدفع أونلاين فالمنصة استلمت الفلوس وخصمت عمولتها من المصدر: مفيش حاجة مستحقة على الدكتور
    [appt.doctor_id, appt.id, amount, collected ? 'paid' : 'due', new Date(), collected ? new Date() : null],
    c
  );
  return r.rowCount > 0;
}

module.exports = { recordCommission };
