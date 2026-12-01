// Returns a date as YYYY-MM-DD.
function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Returns today's local date.
function today() {
  return formatDate(new Date());
}

// Returns the date a number of days from today.
function daysFromNow(days) {
  if (!Number.isInteger(days) || days < 0) {
    throw new Error('days must be a non-negative integer');
  }

  const date = new Date();
  date.setDate(date.getDate() + days);
  return formatDate(date);
}

module.exports = { today, daysFromNow };
