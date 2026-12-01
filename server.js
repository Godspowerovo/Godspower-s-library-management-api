// This is the starting point of the app. Run it with: npm start

require('dotenv').config(); // loads the settings from the .env file

const express = require('express');
const cron = require('node-cron');

require('./src/database'); // makes sure the tables exist

const bookRoutes = require('./src/routes/books');
const memberRoutes = require('./src/routes/members');
const borrowRoutes = require('./src/routes/borrows');
const { sendOverdueReminders } = require('./src/overdueChecker');

const app = express();
const PORT = process.env.PORT || 3000;

// Lets the app read JSON sent in requests
app.use(express.json());

// Home route, just to check the API is running
app.get('/', (req, res) => {
  res.json({ message: 'Library Management API is running' });
});

// Connect each group of routes to its URL
app.use('/api/books', bookRoutes);
app.use('/api/members', memberRoutes);
app.use('/api/borrows', borrowRoutes);

// If no route matched
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// If something unexpected breaks, send a clean error
app.use((err, req, res, next) => {
  console.log(err);
  res.status(500).json({ error: 'Something went wrong on the server' });
});

// Every day at 8:00 AM, email members who have overdue books
cron.schedule('0 8 * * *', async () => {
  console.log('Checking for overdue books...');
  const count = await sendOverdueReminders();
  console.log('Overdue reminders sent:', count);
});

app.listen(PORT, () => {
  console.log(`Library API running on http://localhost:${PORT}`);
});
