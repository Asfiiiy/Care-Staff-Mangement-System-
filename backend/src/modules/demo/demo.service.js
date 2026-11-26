'use strict';

const pool = require('../../config/db');
const { sendMail } = require('../../utils/mailer');
const usersService = require('../users/users.service');
const logger = require('../../utils/logger');

async function findPendingByEmail(email) {
  const [[row]] = await pool.query(
    `SELECT id FROM demo_leads
      WHERE email = ? AND status = 'pending'
      ORDER BY created_at DESC LIMIT 1`,
    [email]
  );
  return row || null;
}

async function findLatestByEmail(email) {
  const [[row]] = await pool.query(
    `SELECT id, name, email, status, slug, expires_at, rejection_reason
       FROM demo_leads
      WHERE email = ?
      ORDER BY created_at DESC LIMIT 1`,
    [email]
  );
  return row || null;
}

async function createLead(payload) {
  const {
    name,
    email,
    phone,
    company,
    job_title,
    country,
    message,
    ip_address,
  } = payload;

  const [result] = await pool.query(
    `INSERT INTO demo_leads
       (name, email, phone, company, job_title, country, message, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      name,
      email,
      phone || null,
      company || null,
      job_title || null,
      country || null,
      message || null,
      ip_address || null,
    ]
  );
  return result.insertId;
}

async function sendReceivedEmail({ name, email }) {
  const first = String(name || '').split(' ')[0] || 'there';
  try {
    await sendMail({
      to: email,
      subject: 'CarePulse Demo Request Received',
      html: `
<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto">
  <div style="background:linear-gradient(135deg,#6366f1,#4f46e5);padding:30px;text-align:center">
    <h1 style="color:white;margin:0">CarePulse</h1>
  </div>
  <div style="padding:30px;background:#f9fafb">
    <h2>Hi ${first},</h2>
    <p>Thank you for requesting a demo of CarePulse!</p>
    <p>Our team will review your request within <strong>24 hours</strong> and send you access credentials.</p>
    <p>Questions? <a href="mailto:info@zeviqai.co.uk">info@zeviqai.co.uk</a></p>
    <p>— ZevIQ AI Team</p>
  </div>
</div>`,
    });
  } catch (err) {
    logger.error('[Demo Email]', err.message);
  }
}

async function notifyZeviqAdmin(payload) {
  const zeviqUrl = (process.env.ZEVIQ_ADMIN_URL || 'https://zeviqai.co.uk').replace(/\/$/, '');
  const zeviqSecret = process.env.ZEVIQ_WEBHOOK_SECRET || '';
  try {
    const res = await fetch(`${zeviqUrl}/api/demo-bookings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-secret': zeviqSecret,
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      logger.error(`[Demo ZevIQ] ${res.status} ${text.slice(0, 200)}`);
    }
  } catch (err) {
    logger.error('[Demo ZevIQ]', err.message);
  }
}

async function uniqueSlug(base) {
  let slug = base;
  let i = 2;
  for (;;) {
    const [[exists]] = await pool.query(
      `SELECT id FROM demo_leads WHERE slug = ? LIMIT 1`,
      [slug]
    );
    if (!exists) return slug;
    slug = `${base}${i++}`;
  }
}

async function loadRoleMap() {
  const [rows] = await pool.query(`SELECT id, name FROM roles`);
  const byName = {};
  for (const r of rows) {
    byName[String(r.name || '').toLowerCase()] = r.id;
  }
  // CarePulse currently has Admin + Employee only.
  const adminId = byName.admin || 1;
  const employeeId = byName.employee || adminId;
  return {
    admin: adminId,
    manager: adminId,
    staff: employeeId,
  };
}

async function approveByEmail(email) {
  const [[lead]] = await pool.query(
    `SELECT id, name, email FROM demo_leads
      WHERE email = ? AND status = 'pending'
      ORDER BY created_at DESC LIMIT 1`,
    [email]
  );
  if (!lead) {
    const err = new Error('No pending lead');
    err.statusCode = 404;
    throw err;
  }

  const base =
    String(lead.name || 'demo')
      .split(/\s+/)[0]
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .slice(0, 20) || 'demo';
  const slug = await uniqueSlug(base);
  const cap = slug.charAt(0).toUpperCase() + slug.slice(1);
  const password = `${cap}@749demo`;

  const expires = new Date();
  expires.setDate(expires.getDate() + 3);

  await pool.query(
    `UPDATE demo_leads
        SET status = 'approved',
            approved_at = NOW(),
            expires_at = ?,
            slug = ?,
            accounts_created = 1
      WHERE id = ?`,
    [expires, slug, lead.id]
  );

  const roleMap = await loadRoleMap();
  const accounts = [
    { suffix: 'admin', roleKey: 'admin', label: 'Admin' },
    { suffix: 'manager', roleKey: 'manager', label: 'Manager' },
    { suffix: 'staff', roleKey: 'staff', label: 'Staff' },
  ];

  const emailList = [];
  for (const a of accounts) {
    const demoEmail = `${slug}_${a.suffix}@pulse.zeviqai.co.uk`;
    emailList.push({ role: a.label, email: demoEmail });
    const [[exists]] = await pool.query(
      `SELECT id FROM users WHERE email = ? LIMIT 1`,
      [demoEmail]
    );
    if (exists) continue;
    try {
      await usersService.create({
        name: `${lead.name} (${a.label})`,
        email: demoEmail,
        password,
        role_id: roleMap[a.roleKey] || 1,
        is_active: true,
      });
    } catch (err) {
      logger.error(`[Demo User] ${demoEmail}:`, err.message);
    }
  }

  const firstName = String(lead.name || '').split(' ')[0] || 'there';
  const accountRows = emailList
    .map(
      (a) => `<tr>
          <td style="padding:8px;border-top:1px solid #e5e7eb">${a.role}</td>
          <td style="padding:8px;border-top:1px solid #e5e7eb"><code>${a.email}</code></td>
        </tr>`
    )
    .join('');

  try {
    await sendMail({
      to: email,
      subject: 'Your CarePulse Demo is Ready — Login Credentials',
      html: `
<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto">
  <div style="background:linear-gradient(135deg,#6366f1,#4f46e5);padding:30px;text-align:center">
    <h1 style="color:white;margin:0">CarePulse Demo Ready!</h1>
  </div>
  <div style="padding:30px;background:#f9fafb">
    <h2>Hi ${firstName},</h2>
    <p>Your CarePulse demo has been <strong style="color:#16a34a">approved</strong>!
    You have <strong>3 days</strong> of full access.</p>
    <div style="background:white;border:2px solid #6366f1;border-radius:12px;padding:24px;margin:20px 0">
      <h3 style="color:#6366f1;margin-top:0">Your Login Credentials</h3>
      <p><strong>URL:</strong> <a href="https://pulse.zeviqai.co.uk">pulse.zeviqai.co.uk</a></p>
      <p style="background:#f3f4f6;padding:10px;border-radius:8px">
        <strong>Password (all accounts):</strong><br>
        <code style="font-size:16px;color:#6366f1">${password}</code>
      </p>
      <table style="width:100%;border-collapse:collapse">
        <tr style="background:#f3f4f6">
          <th style="padding:8px;text-align:left">Role</th>
          <th style="padding:8px;text-align:left">Email</th>
        </tr>
        ${accountRows}
      </table>
    </div>
    <div style="background:#fef3c7;border-radius:8px;padding:15px;margin:20px 0">
      <p style="margin:0"><strong>3-day access</strong> starting now.</p>
    </div>
    <p>— ZevIQ AI Team</p>
  </div>
</div>`,
    });
  } catch (err) {
    logger.error('[Demo Cred Email]', err.message);
  }

  return { slug, expires_at: expires, accounts: emailList };
}

async function rejectByEmail(email, reason) {
  const [[lead]] = await pool.query(
    `SELECT id FROM demo_leads
      WHERE email = ? AND status = 'pending'
      ORDER BY created_at DESC LIMIT 1`,
    [email]
  );
  if (!lead) {
    const err = new Error('No pending lead');
    err.statusCode = 404;
    throw err;
  }
  await pool.query(
    `UPDATE demo_leads
        SET status = 'rejected',
            rejected_at = NOW(),
            rejection_reason = ?
      WHERE id = ?`,
    [reason || 'Not approved', lead.id]
  );
  return true;
}

module.exports = {
  findPendingByEmail,
  findLatestByEmail,
  createLead,
  sendReceivedEmail,
  notifyZeviqAdmin,
  approveByEmail,
  rejectByEmail,
};
