'use strict';

const demoService = require('./demo.service');
const { success, error } = require('../../utils/response');
const logger = require('../../utils/logger');

function webhookAuthorized(req) {
  const secret =
    req.headers['x-webhook-secret'] || req.headers['x-carepulse-secret'];
  const expected = process.env.CAREPULSE_WEBHOOK_SECRET;
  return Boolean(expected) && secret === expected;
}

async function register(req, res) {
  try {
    const {
      name,
      email,
      phone,
      company,
      job_title,
      country,
      message,
      first_name,
      last_name,
    } = req.body || {};

    const fullName =
      String(name || '').trim() ||
      `${String(first_name || '').trim()} ${String(last_name || '').trim()}`.trim();
    const workEmail = String(email || '').trim().toLowerCase();

    if (!fullName || !workEmail) {
      return error(res, 'Name and email required', 400);
    }

    const existing = await demoService.findPendingByEmail(workEmail);
    if (existing) {
      return error(res, 'A pending request already exists for this email', 409);
    }

    const ip =
      req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() ||
      req.socket?.remoteAddress ||
      null;

    const id = await demoService.createLead({
      name: fullName,
      email: workEmail,
      phone,
      company,
      job_title,
      country,
      message,
      ip_address: ip,
    });

    await demoService.sendReceivedEmail({ name: fullName, email: workEmail });

    const nameParts = fullName.split(/\s+/);
    await demoService.notifyZeviqAdmin({
      first_name: nameParts[0] || fullName,
      last_name: nameParts.slice(1).join(' ') || '',
      organisation: company || '',
      job_title: job_title || '',
      country: country || 'United Kingdom',
      work_email: workEmail,
      phone: phone || '',
      message: message || '',
      product_type: 'carepulse',
      product_name: 'CarePulse',
    });

    return success(res, { id }, 'Demo request submitted', 201);
  } catch (err) {
    logger.error('[Demo register]', err.message);
    return error(res, err.message || 'Failed to submit', err.statusCode || 500);
  }
}

async function check(req, res) {
  try {
    const email = String(req.query.email || '').trim().toLowerCase();
    if (!email) return error(res, 'Email required', 400);

    const lead = await demoService.findLatestByEmail(email);
    if (!lead) {
      return res.json({ registered: false });
    }

    if (lead.status === 'rejected') {
      return res.json({
        registered: true,
        status: 'rejected',
        reason: lead.rejection_reason,
      });
    }

    if (lead.status === 'approved') {
      const now = new Date();
      const expires = lead.expires_at ? new Date(lead.expires_at) : null;
      if (expires && now > expires) {
        return res.json({ registered: true, status: 'expired' });
      }
      return res.json({
        registered: true,
        status: 'approved',
        slug: lead.slug,
        name: lead.name,
      });
    }

    return res.json({
      registered: true,
      status: 'pending',
      name: lead.name,
    });
  } catch (err) {
    logger.error('[Demo check]', err.message);
    return error(res, 'Failed to check status', 500);
  }
}

async function approveByEmail(req, res) {
  if (!webhookAuthorized(req)) {
    return error(res, 'Unauthorized', 401);
  }
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email) return error(res, 'Email required', 400);
    const result = await demoService.approveByEmail(email);
    return success(res, result, 'Approved + accounts created');
  } catch (err) {
    logger.error('[Demo approve]', err.message);
    return error(res, err.message || 'Failed to approve', err.statusCode || 500);
  }
}

async function rejectByEmail(req, res) {
  if (!webhookAuthorized(req)) {
    return error(res, 'Unauthorized', 401);
  }
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email) return error(res, 'Email required', 400);
    await demoService.rejectByEmail(email, req.body?.reason);
    return success(res, null, 'Lead rejected');
  } catch (err) {
    logger.error('[Demo reject]', err.message);
    return error(res, err.message || 'Failed to reject', err.statusCode || 500);
  }
}

module.exports = { register, check, approveByEmail, rejectByEmail };
