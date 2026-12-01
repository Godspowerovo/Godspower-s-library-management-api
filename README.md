# Library Management API

A small API for keeping track of books, members, and borrowed books. It uses
Express and SQLite, and can send email notifications.

## Run the API

You need Node.js 24 or newer. In PowerShell, go to this folder and install the
packages:

```powershell
cd C:\Users\USER\Desktop\GP-library-api\library-api
npm install
```

Copy `.env.example` to `.env` if you have not already done so:

```powershell
Copy-Item .env.example .env
```

For testing without email, clear the example values in `.env`:

```env
EMAIL_USER=
EMAIL_PASS=
```

Notifications will then be printed in the terminal. To send real email, put
your SMTP settings in `.env`. For Gmail, use an App Password.

Start the server:

```powershell
npm start
```

Keep that terminal open. Visit <http://localhost:3000> to check that the server
is running. Use `npm run dev` if you want it to restart when you edit a file.

The app creates `library.db` in this folder and saves the library data there.

## Routes

| Method | URL | Purpose |
|---|---|---|
| GET | `/` | Check the server |
| GET | `/api/books` | List books; add `?search=word` to search |
| GET | `/api/books/:id` | Get a book |
| POST | `/api/books` | Add a book |
| PUT | `/api/books/:id` | Edit a book |
| DELETE | `/api/books/:id` | Delete a book if it isn't borrowed |
| GET | `/api/members` | List members |
| GET | `/api/members/:id` | Get a member |
| GET | `/api/members/:id/borrows` | See a member's borrow history |
| POST | `/api/members` | Add a member |
| PUT | `/api/members/:id` | Edit a member or change their status |
| DELETE | `/api/members/:id` | Delete a member with no unreturned books |
| GET | `/api/borrows` | List borrow records; filter with `?status=overdue` |
| GET | `/api/borrows/:id` | Get a borrow record |
| POST | `/api/borrows` | Borrow a book |
| PUT | `/api/borrows/:id/return` | Return a book |
| POST | `/api/borrows/send-overdue-reminders` | Send overdue reminders now |

Requests that create or update records should send JSON with the
`Content-Type: application/json` header.

For example, add a book:

```json
{
  "title": "Things Fall Apart",
  "author": "Chinua Achebe",
  "isbn": "9780385474542",
  "genre": "Fiction",
  "publication_year": 1958,
  "available_copies": 3
}
```

Add a member:

```json
{
  "name": "Ada Obi",
  "email": "ada@example.com",
  "phone": "08012345678"
}
```

To borrow a book, use the member and book IDs returned by the API:

```json
{
  "member_id": 1,
  "book_id": 1
}
```

Suspended members can't borrow, and books with no available copies can't be
borrowed. Borrowing reduces the copy count; returning adds one back. Loans are
due after `LOAN_DAYS` (14 days). Overdue loans are checked when you
view borrow records, and reminder emails are scheduled for 8:00 AM each day.
