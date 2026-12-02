# Library Management API

An Express API for managing books, library members, and borrowing records. Data is stored in SQLite.

## Run locally

Use a Node.js version that supports the built-in `node:sqlite` module. From this project folder, install the dependencies:

```powershell
npm install
```

Create a `.env` file from the example if you don't already have one:

```powershell
Copy-Item .env.example .env
```

Start the API:

```powershell
npm start
```

It listens on port `3000` by default. Set `PORT` in `.env` to use another port. Open <http://localhost:3000/> to check that it's running.

The SQLite database is named `library.db` and is created in the working directory.

## Email

The API sends emails when a member joins, borrows a book, returns a book, or is suspended. It also sends overdue reminders.

Set `EMAIL_HOST`, `EMAIL_USER`, and `EMAIL_PASS` in `.env` to configure SMTP. `EMAIL_PORT` defaults to `587`; `EMAIL_FROM` is optional and defaults to `EMAIL_USER`. If `EMAIL_USER` or `EMAIL_PASS` is empty, email messages are printed in the terminal instead. Delivery errors are logged in the terminal.

Overdue reminders run at 8:00 AM while the API process is running. You can also trigger them with `POST /api/borrows/send-overdue-reminders`.

## Routes

| Method | URL | Purpose |
|---|---|---|
| GET | `/` | Check that the API is running |
| GET | `/api/books` | List books; use `?search=word` to search titles, authors, or genres |
| GET | `/api/books/:id` | Get a book |
| POST | `/api/books` | Add a book |
| PUT | `/api/books/:id` | Update a book |
| DELETE | `/api/books/:id` | Delete a book if it has no unreturned loans |
| GET | `/api/members` | List members |
| GET | `/api/members/:id` | Get a member |
| GET | `/api/members/:id/borrows` | Get a member's borrowing history |
| POST | `/api/members` | Add a member |
| PUT | `/api/members/:id` | Update a member or change their status |
| DELETE | `/api/members/:id` | Delete a member if they have no unreturned books |
| GET | `/api/borrows` | List borrowing records; filter with `?status=overdue` |
| GET | `/api/borrows/:id` | Get a borrowing record |
| POST | `/api/borrows` | Borrow a book |
| PUT | `/api/borrows/:id/return` | Return a book |
| POST | `/api/borrows/send-overdue-reminders` | Send overdue reminders now |

Send JSON requests with the `Content-Type: application/json` header.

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

Borrow a book using the member and book IDs returned by the API:

```json
{
  "member_id": 1,
  "book_id": 1
}
```

Suspended members can't borrow, and a book must have an available copy to be borrowed. Loan length is set by `LOAN_DAYS` in `.env`; it defaults to 14 days. Borrow records are marked overdue when their due date has passed.
