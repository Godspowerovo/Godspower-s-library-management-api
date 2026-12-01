// Sends library emails. Without email settings, it prints emails in the terminal.

const nodemailer = require('nodemailer');

const mail = process.env.EMAIL_USER && process.env.EMAIL_PASS
  ? nodemailer.createTransport({
      host: process.env.EMAIL_HOST,
      port: Number(process.env.EMAIL_PORT) || 587,
      secure: false,
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
      }
    })
  : null;

async function sendEmail(to, subject, message) {
  try {
    if (!mail) {
      console.log(`EMAIL | To: ${to} | Subject: ${subject} | ${message}`);
      return;
    }

    await mail.sendMail({
      from: process.env.EMAIL_FROM || process.env.EMAIL_USER,
      to,
      subject,
      text: message
    });
  } catch (error) {
    console.log(`Could not send email to ${to}: ${error.message}`);
  }
}

function sendWelcomeEmail(member) {
  return sendEmail(
    member.email,
    'Welcome to the Library',
    `Hello ${member.name}, Welcome to our library! Your membership is ${member.status}. The Library Team`
  );
}

function sendBorrowEmail(member, book, record) {
  return sendEmail(
    member.email,
    'Book borrowed: ' + book.title,
    `Hello ${member.name}, You borrowed "${book.title}". Borrow date: ${record.borrow_date}. Due date: ${record.due_date}. The Library Team`
  );
}

function sendReturnEmail(member, book, record) {
  return sendEmail(
    member.email,
    'Book returned: ' + book.title,
    `Hello ${member.name}, Thank you for returning "${book.title}" on ${record.return_date}. The Library Team`
  );
}

function sendOverdueEmail(member, book, record) {
  return sendEmail(
    member.email,
    'OVERDUE: ' + book.title,
    `Hello ${member.name}, "${book.title}" was due on ${record.due_date}. Please return it soon. The Library Team`
  );
}

function sendSuspensionEmail(member) {
  return sendEmail(
    member.email,
    'Your membership has been suspended',
    `Hello ${member.name}, Your membership has been suspended. Please contact the library desk. The Library Team`
  );
}

module.exports = {
  sendWelcomeEmail,
  sendBorrowEmail,
  sendReturnEmail,
  sendOverdueEmail,
  sendSuspensionEmail
};
