const db = require('./database');
const { today } = require('./helpers');
const { sendOverdueEmail } = require('./emailService');

function markOverdueRecords() {
  db
    .prepare("UPDATE borrow_records SET status = 'overdue' WHERE status = 'active' AND due_date < ?")
    .run(today());
}

async function sendOverdueReminders() {
  markOverdueRecords();

  const records = db
    .prepare("SELECT * FROM borrow_records WHERE status = 'overdue'")
    .all();
  let sent = 0;

  for (const record of records) {
    const member = db.prepare('SELECT * FROM members WHERE id = ?').get(record.member_id);
    const book = db.prepare('SELECT * FROM books WHERE id = ?').get(record.book_id);

    if (!member || !book) {
      continue;
    }

    await sendOverdueEmail(member, book, record);
    sent++;
  }

  return sent;
}

module.exports = { markOverdueRecords, sendOverdueReminders };
