// Everything about books: add, list, view, update, delete.

const express = require('express');
const db = require('../database');

const router = express.Router();

const validateBookFields = (body, existingBook = null) => {
  const cleanText = (value) => typeof value === 'string' ? value.trim() : null;
  const title = cleanText(body.title);
  const author = cleanText(body.author);
  const isbn = cleanText(body.isbn);
  const genre = cleanText(body.genre);

  if (existingBook) {
    if (body.title !== undefined) {
      if (typeof body.title !== 'string') {
        return { error: 'title must be a string' };
      }
      if (!title) {
        return { error: 'title cannot be empty' };
      }
    }
    if (body.author !== undefined) {
      if (typeof body.author !== 'string') {
        return { error: 'author must be a string' };
      }
      if (!author) {
        return { error: 'author cannot be empty' };
      }
    }
    if (body.isbn !== undefined) {
      if (typeof body.isbn !== 'string') {
        return { error: 'isbn must be a string' };
      }
      if (!isbn) {
        return { error: 'isbn cannot be empty' };
      }
    }
  } else {
    if (!title || !author || !isbn) {
      return { error: 'title, author and isbn are required' };
    }
    if (typeof body.title !== 'string' || typeof body.author !== 'string' ||
        typeof body.isbn !== 'string') {
      return { error: 'title, author and isbn must be strings' };
    }
  }

  if (body.genre !== undefined && body.genre !== null && typeof body.genre !== 'string') {
    return { error: 'genre must be a string or null' };
  }

  if (body.publication_year !== undefined && body.publication_year !== null) {
    if (!Number.isInteger(body.publication_year) ||
        body.publication_year < 1000 ||
        body.publication_year > 9999) {
      return { error: 'publication_year must be a four-digit integer' };
    }
  }

  if (body.available_copies !== undefined &&
      (!Number.isInteger(body.available_copies) || body.available_copies < 0)) {
    return { error: 'available_copies must be a non-negative integer' };
  }

  return {
    values: {
      title: title || existingBook?.title,
      author: author || existingBook?.author,
      isbn: isbn || existingBook?.isbn,
      genre:
        body.genre === undefined
          ? existingBook?.genre ?? null
          : body.genre === null
            ? null
            : genre || null,
      publication_year:
        body.publication_year === undefined
          ? existingBook?.publication_year
          : body.publication_year,
      available_copies:
        body.available_copies === undefined
          ? existingBook?.available_copies
          : body.available_copies
    }
  };
};

// GET /api/books  -> list all books (optional search: /api/books?search=harry)
router.get('/', (req, res) => {
  const search = req.query.search;

  if (search) {
    const books = db
      .prepare('SELECT * FROM books WHERE title LIKE ? OR author LIKE ? OR genre LIKE ?')
      .all(`%${search}%`, `%${search}%`, `%${search}%`);
    return res.json(books);
  }

  const books = db.prepare('SELECT * FROM books').all();
  res.json(books);
});

// GET /api/books/:id  -> get one book
router.get('/:id', (req, res) => {
  const book = db.prepare('SELECT * FROM books WHERE id = ?').get(req.params.id);
  if (!book) {
    return res.status(404).json({ error: 'Book not found' });
  }
  res.json(book);
});

// POST /api/books  -> add a new book
router.post('/', (req, res) => {
  const validation = validateBookFields(req.body);
  if (validation.error) {
    return res.status(400).json({ error: validation.error });
  }

  // Make sure the ISBN is not already used
  const existing = db.prepare('SELECT id FROM books WHERE isbn = ?').get(validation.values.isbn);
  if (existing) {
    return res.status(400).json({ error: 'A book with this ISBN already exists' });
  }

  const result = db
    .prepare(
      `INSERT INTO books (title, author, isbn, genre, publication_year, available_copies)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      validation.values.title,
      validation.values.author,
      validation.values.isbn,
      validation.values.genre,
      validation.values.publication_year ?? null,
      validation.values.available_copies ?? 1
    );

  const newBook = db.prepare('SELECT * FROM books WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(newBook);
});

// PUT /api/books/:id  -> update a book
router.put('/:id', (req, res) => {
  const book = db.prepare('SELECT * FROM books WHERE id = ?').get(req.params.id);
  if (!book) {
    return res.status(404).json({ error: 'Book not found' });
  }

  const validation = validateBookFields(req.body, book);
  if (validation.error) {
    return res.status(400).json({ error: validation.error });
  }

  const { title, author, isbn, genre, publication_year, available_copies } =
    validation.values;

  // Make sure the ISBN is not used by another book
  const existing = db
    .prepare('SELECT id FROM books WHERE isbn = ? AND id != ?')
    .get(isbn, req.params.id);
  if (existing) {
    return res.status(400).json({ error: 'A book with this ISBN already exists' });
  }

  db.prepare(
    `UPDATE books
     SET title = ?, author = ?, isbn = ?, genre = ?, publication_year = ?, available_copies = ?
     WHERE id = ?`
  ).run(title, author, isbn, genre, publication_year, available_copies, req.params.id);

  const updated = db.prepare('SELECT * FROM books WHERE id = ?').get(req.params.id);
  res.json(updated);
});

// DELETE /api/books/:id  -> delete a book
router.delete('/:id', (req, res) => {
  const book = db.prepare('SELECT * FROM books WHERE id = ?').get(req.params.id);
  if (!book) {
    return res.status(404).json({ error: 'Book not found' });
  }

  // Don't delete a book that is currently borrowed
  const borrowed = db
    .prepare("SELECT id FROM borrow_records WHERE book_id = ? AND status != 'returned'")
    .get(req.params.id);
  if (borrowed) {
    return res.status(400).json({ error: 'This book is currently borrowed and cannot be deleted' });
  }

  db.prepare('DELETE FROM books WHERE id = ?').run(req.params.id);
  res.json({ message: 'Book deleted' });
});

module.exports = router;
