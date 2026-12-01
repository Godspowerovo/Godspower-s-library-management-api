// The borrowing process: borrow a book, return a book, see records.

const express = require('express');
const db = require('../database');
const { today, daysFromNow } = require('../helpers');
const { sendBorrowEmail, sendReturnEmail } = require('../emailService');
const { markOverdueRecords, sendOverdueReminders } = require('../overdueChecker');

const router = express.Router();

const VALID_STATUSES = new Set(['active', 'returned', 'overdue']);

const isPositiveInteger = (value) =>
  typeof value === 'number' && Number.isInteger(value) && value > 0;

// GET /api/borrows  -> list all records (optional filter: /api/borrows?status=overdue)
router.get('/', (req, res) => {
  markOverdueRecords(); // make sure statuses are up to date first

  const status = req.query.status;
  let records;

  if (status) {
    if (!VALID_STATUSES.has(status)) {
      return res.status(400).json({
        error: "status must be 'active', 'returned', or 'overdue'"
      });
    }
    records = db.prepare('SELECT * FROM borrow_records WHERE status = ?').all(status);
  } else {
    records = db.prepare('SELECT * FROM borrow_records').all();
  }
  res.json(records);
});

// GET /api/borrows/:id  -> one record
router.get('/:id', (req, res) => {
  if (!isPositiveInteger(Number(req.params.id))) {
    return res.status(400).json({ error: 'Borrow record id must be a positive integer' });
  }
  markOverdueRecords();
  const record = db.prepare('SELECT * FROM borrow_records WHERE id = ?').get(req.params.id);
  if (!record) {
    return res.status(404).json({ error: 'Borrow record not found' });
  }
  res.json(record);
});

// POST /api/borrows  -> borrow a book
// Send: { "member_id": 1, "book_id": 2 }
router.post('/', async (req, res) => {
  const { member_id, book_id } = req.body;

  if (!member_id || !book_id) {
    return res.status(400).json({ error: 'member_id and book_id are required' });
  }
  if (!isPositiveInteger(member_id) || !isPositiveInteger(book_id)) {
    return res.status(400).json({ error: 'member_id and book_id must be positive integers' });
  }

  // Step 1: check the member exists and is allowed to borrow
  const member = db.prepare('SELECT * FROM members WHERE id = ?').get(member_id);
  if (!member) {
    return res.status(404).json({ error: 'Member not found' });
  }
  if (member.status === 'suspended') {
    return res.status(403).json({ error: 'This member is suspended and cannot borrow books' });
  }

  // Step 2: check the book exists and a copy is available
  const book = db.prepare('SELECT * FROM books WHERE id = ?').get(book_id);
  if (!book) {
    return res.status(404).json({ error: 'Book not found' });
  }
  if (book.available_copies < 1) {
    return res.status(400).json({ error: 'No copies of this book are available right now' });
  }

  // Step 3: create the borrow record and update the copy count atomically
  const loanDays = Number(process.env.LOAN_DAYS);
  const validLoanDays = Number.isInteger(loanDays) && loanDays > 0 ? loanDays : 14;
  const borrowDate = today();
  const dueDate = daysFromNow(validLoanDays);

  let record;
  try {
    db.exec('BEGIN IMMEDIATE');

    const availableBook = db
      .prepare('SELECT * FROM books WHERE id = ? AND available_copies > 0')
      .get(book_id);
    if (!availableBook) {
      db.exec('ROLLBACK');
      return res.status(400).json({ error: 'No copies of this book are available right now' });
    }

    const result = db
      .prepare(
        `INSERT INTO borrow_records (member_id, book_id, borrow_date, due_date, status)
         VALUES (?, ?, ?, ?, 'active')`
      )
      .run(member_id, book_id, borrowDate, dueDate);

    db.prepare(
      'UPDATE books SET available_copies = available_copies - 1 WHERE id = ? AND available_copies > 0'
    ).run(book_id);

    db.exec('COMMIT');
    record = db
      .prepare('SELECT * FROM borrow_records WHERE id = ?')
      .get(result.lastInsertRowid);
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  // Step 5: email the member
  await sendBorrowEmail(member, book, record);

  res.status(201).json(record);
});

// PUT /api/borrows/:id/return  -> return a book
router.put('/:id/return', async (req, res) => {
  if (!isPositiveInteger(Number(req.params.id))) {
    return res.status(400).json({ error: 'Borrow record id must be a positive integer' });
  }

  const record = db.prepare('SELECT * FROM borrow_records WHERE id = ?').get(req.params.id);
  if (!record) {
    return res.status(404).json({ error: 'Borrow record not found' });
  }
  if (record.status === 'returned') {
    return res.status(400).json({ error: 'This book has already been returned' });
  }
  if (record.status !== 'active' && record.status !== 'overdue') {
    return res.status(400).json({ error: 'This borrow record cannot be returned' });
  }

  let updated;
  try {
    db.exec('BEGIN IMMEDIATE');

    db.prepare(
      "UPDATE borrow_records SET return_date = ?, status = 'returned' WHERE id = ?"
    ).run(today(), req.params.id);

    db.prepare('UPDATE books SET available_copies = available_copies + 1 WHERE id = ?').run(
      record.book_id
    );

    db.exec('COMMIT');
    updated = db.prepare('SELECT * FROM borrow_records WHERE id = ?').get(req.params.id);
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  const member = db.prepare('SELECT * FROM members WHERE id = ?').get(record.member_id);
  const book = db.prepare('SELECT * FROM books WHERE id = ?').get(record.book_id);

  await sendReturnEmail(member, book, updated);

  res.json(updated);
});

// POST /api/borrows/send-overdue-reminders  -> send reminder emails right now
// (this also runs automatically every day, see server.js)
router.post('/send-overdue-reminders', async (req, res) => {
  const count = await sendOverdueReminders();
  res.json({ message: `Overdue reminders sent: ${count}` });
});

module.exports = router;
