// Everything about members: register, list, view, update, delete.

const express = require('express');
const db = require('../database');
const { today } = require('../helpers');
const { sendWelcomeEmail, sendSuspensionEmail } = require('../emailService');

const router = express.Router();

const VALID_STATUSES = new Set(['active', 'suspended']);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const isPositiveInteger = (value) =>
  typeof value === 'number' && Number.isInteger(value) && value > 0;

const cleanText = (value) => typeof value === 'string' ? value.trim() : null;

const validateMemberFields = (body, existingMember = null) => {
  body = body && typeof body === 'object' ? body : {};
  if (body.name !== undefined) {
    if (typeof body.name !== 'string') {
      return { error: 'name must be a string' };
    }
    if (!body.name.trim()) {
      return { error: 'name cannot be empty' };
    }
  }

  if (body.email !== undefined) {
    if (typeof body.email !== 'string') {
      return { error: 'email must be a string' };
    }
    if (!EMAIL_PATTERN.test(body.email.trim())) {
      return { error: 'email must be a valid email address' };
    }
  }

  if (body.phone !== undefined && body.phone !== null &&
      typeof body.phone !== 'string') {
    return { error: 'phone must be a string or null' };
  }

  if (body.status !== undefined && !VALID_STATUSES.has(body.status)) {
    return { error: "status must be 'active' or 'suspended'" };
  }

  if (!existingMember && (!cleanText(body.name) || !cleanText(body.email))) {
    return { error: 'name and email are required' };
  }

  return {
    values: {
      name:
        body.name === undefined
          ? existingMember?.name
          : cleanText(body.name),
      email:
        body.email === undefined
          ? existingMember?.email
          : cleanText(body.email).toLowerCase(),
      phone:
        body.phone === undefined
          ? existingMember?.phone ?? null
          : body.phone === null
            ? null
            : cleanText(body.phone) || null,
      status:
        body.status === undefined
          ? existingMember?.status
          : body.status
    }
  };
};

// GET /api/members  -> list all members
router.get('/', (req, res) => {
  const members = db.prepare('SELECT * FROM members').all();
  res.json(members);
});

// GET /api/members/:id  -> get one member
router.get('/:id', (req, res) => {
  if (!isPositiveInteger(Number(req.params.id))) {
    return res.status(400).json({ error: 'Member id must be a positive integer' });
  }
  const member = db.prepare('SELECT * FROM members WHERE id = ?').get(req.params.id);
  if (!member) {
    return res.status(404).json({ error: 'Member not found' });
  }
  res.json(member);
});

// GET /api/members/:id/borrows  -> all books this member has borrowed
router.get('/:id/borrows', (req, res) => {
  if (!isPositiveInteger(Number(req.params.id))) {
    return res.status(400).json({ error: 'Member id must be a positive integer' });
  }
  const member = db.prepare('SELECT * FROM members WHERE id = ?').get(req.params.id);
  if (!member) {
    return res.status(404).json({ error: 'Member not found' });
  }
  const records = db
    .prepare(
      `SELECT borrow_records.*, books.title, books.author
       FROM borrow_records
       JOIN books ON books.id = borrow_records.book_id
       WHERE borrow_records.member_id = ?`
    )
    .all(req.params.id);
  res.json(records);
});

// POST /api/members  -> register a new member (sends a welcome email)
router.post('/', async (req, res) => {
  const validation = validateMemberFields(req.body);
  if (validation.error) {
    return res.status(400).json({ error: validation.error });
  }

  const { name, email, phone } = validation.values;
  const existing = db
    .prepare('SELECT id FROM members WHERE lower(email) = lower(?)')
    .get(email);
  if (existing) {
    return res.status(400).json({ error: 'A member with this email already exists' });
  }

  const result = db
    .prepare('INSERT INTO members (name, email, phone, status, join_date) VALUES (?, ?, ?, ?, ?)')
    .run(name, email, phone, 'active', today());

  const newMember = db.prepare('SELECT * FROM members WHERE id = ?').get(result.lastInsertRowid);

  // Send the welcome email (we don't stop the response if it fails)
  await sendWelcomeEmail(newMember);

  res.status(201).json(newMember);
});

// PUT /api/members/:id  -> update a member (e.g. suspend or reactivate)
router.put('/:id', async (req, res) => {
  if (!isPositiveInteger(Number(req.params.id))) {
    return res.status(400).json({ error: 'Member id must be a positive integer' });
  }

  const member = db.prepare('SELECT * FROM members WHERE id = ?').get(req.params.id);
  if (!member) {
    return res.status(404).json({ error: 'Member not found' });
  }

  const validation = validateMemberFields(req.body, member);
  if (validation.error) {
    return res.status(400).json({ error: validation.error });
  }
  const { name, email, phone, status } = validation.values;

  const existing = db
    .prepare('SELECT id FROM members WHERE lower(email) = lower(?) AND id != ?')
    .get(email, req.params.id);
  if (existing) {
    return res.status(400).json({ error: 'A member with this email already exists' });
  }

  db.prepare('UPDATE members SET name = ?, email = ?, phone = ?, status = ? WHERE id = ?').run(
    name,
    email,
    phone,
    status,
    req.params.id
  );

  const updated = db.prepare('SELECT * FROM members WHERE id = ?').get(req.params.id);

  // If the member was just suspended, let them know by email
  if (member.status === 'active' && status === 'suspended') {
    await sendSuspensionEmail(updated);
  }

  res.json(updated);
});

// DELETE /api/members/:id  -> remove a member
router.delete('/:id', (req, res) => {
  if (!isPositiveInteger(Number(req.params.id))) {
    return res.status(400).json({ error: 'Member id must be a positive integer' });
  }

  const member = db.prepare('SELECT * FROM members WHERE id = ?').get(req.params.id);
  if (!member) {
    return res.status(404).json({ error: 'Member not found' });
  }

  const borrowed = db
    .prepare("SELECT id FROM borrow_records WHERE member_id = ? AND status != 'returned'")
    .get(req.params.id);
  if (borrowed) {
    return res.status(400).json({ error: 'This member still has unreturned books' });
  }

  try {
    db.exec('BEGIN IMMEDIATE');
    const borrowedDuringDelete = db
      .prepare("SELECT id FROM borrow_records WHERE member_id = ? AND status != 'returned'")
      .get(req.params.id);
    if (borrowedDuringDelete) {
      db.exec('ROLLBACK');
      return res.status(400).json({ error: 'This member still has unreturned books' });
    }
    db.prepare('DELETE FROM members WHERE id = ?').run(req.params.id);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  res.json({ message: 'Member deleted' });
});

module.exports = router;
