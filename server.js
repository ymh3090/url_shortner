// ─────────────────────────────────────────────
//  URL Shortener — server.js
//  Stack: Express.js + sql.js (SQLite in JS) + nanoid
// ─────────────────────────────────────────────

// "require" is Node's way of importing a package (like Python's import)
const express = require("express");
const { nanoid } = require("nanoid"); // generates short random IDs like "V1StGXR8"
const initSqlJs = require("sql.js");  // pure-JS SQLite — no C compiler needed
const path = require("path");         // built-in: helps build file paths safely
const fs = require("fs");             // built-in: read/write files

// ── 1. BOOTSTRAP ─────────────────────────────
const app = express();                // create an Express application
const PORT = 3000;
const DB_FILE = path.join(__dirname, "urls.db"); // __dirname = folder this file lives in

// Tell Express to parse JSON bodies (needed for POST requests from the frontend)
app.use(express.json());

// Serve everything in the "public" folder as static files
// (our index.html lives there, so http://localhost:3000/ opens it automatically)
app.use(express.static(path.join(__dirname, "public")));

// ── 2. DATABASE SETUP ────────────────────────
// sql.js works in memory, but we save/load a binary file so data survives restarts.
let db; // will hold our SQLite database object

async function initDatabase() {
  // initSqlJs() returns a promise — "await" pauses here until it's ready
  const SQL = await initSqlJs();

  if (fs.existsSync(DB_FILE)) {
    // If a saved database file already exists, load it into memory
    const fileBuffer = fs.readFileSync(DB_FILE); // read the raw bytes
    db = new SQL.Database(fileBuffer);            // hand those bytes to sql.js
  } else {
    // First run: create a brand-new empty database in memory
    db = new SQL.Database();
  }

  // Create the table if it doesn't already exist.
  // INTEGER PRIMARY KEY AUTOINCREMENT → SQLite auto-assigns an ID (1, 2, 3 …)
  // TEXT NOT NULL                     → these columns must have a value
  // UNIQUE(short_code)                → no two rows can share the same code
  db.run(`
    CREATE TABLE IF NOT EXISTS urls (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      short_code TEXT    NOT NULL UNIQUE,
      long_url   TEXT    NOT NULL,
      created_at TEXT    DEFAULT (datetime('now'))
    )
  `);

  saveDatabase(); // write initial file so the folder is ready
  console.log("Database ready");
}

// Helper: persist in-memory db back to disk after every write
function saveDatabase(){
  // db.export() returns a Uint8Array (raw bytes)
  const data = db.export();
  fs.writeFileSync(DB_FILE, Buffer.from(data));
}

// ── 3. API ROUTES ────────────────────────────

// ── POST /api/shorten ─────────────────────────────────────────────────────────
// PURPOSE : accept a long URL, store it, return a short URL
//
// How an API route works in Express:
//   app.METHOD(PATH, HANDLER)
//   • METHOD  = http verb (get, post, put, delete …)
//   • PATH    = URL pattern
//   • HANDLER = function(req, res) — req = incoming request, res = your response
// ─────────────────────────────────────────────────────────────────────────────
app.post("/api/shorten", (req, res) => {
  // req.body is the JSON the browser sent us, e.g. { "url": "https://..." }
  const { url } = req.body;

  // ── Validation ───────────────────────────
  if (!url) {
    // HTTP 400 = Bad Request (client sent something wrong)
    return res.status(400).json({ error: "URL is required" });
  }

  // Basic check: must start with http:// or https://
  try {
    new URL(url); // the built-in URL class throws if the string is not a valid URL
  } catch {
    return res.status(400).json({ error: "Invalid URL — must include http:// or https://" });
  }

  // ── Check for duplicates ─────────────────
  // db.prepare() compiles a SQL statement (faster & safe from SQL-injection)
  // The ? placeholder is filled in by .getAsObject({ $1: ... })
  const existing = db
    .prepare("SELECT short_code FROM urls WHERE long_url = ?")
    .getAsObject([url]); // returns {} if nothing found, or { short_code: "abc" }

  if (existing.short_code) {
    // We already have a short code for this URL — just return it
    return res.json({
      shortUrl: `http://localhost:${PORT}/${existing.short_code}`,
      shortCode: existing.short_code,
    });
  }

  // ── Generate a unique short code ─────────
  // nanoid(6) produces a 6-character random string, e.g. "V1StGX"
  // The loop handles the astronomically-unlikely case of a collision
  let shortCode;
  let attempts = 0;//num of
  do {
    shortCode = nanoid(6);
    attempts++;
    if (attempts > 10) {
      return res.status(500).json({ error: "Could not generate a unique code" });
    }
    const clash = db
      .prepare("SELECT 1 FROM urls WHERE short_code = ?")
      .getAsObject([shortCode]);
    if (!clash["1"]) break; // no clash — we're good
  } while (true);

  // ── Insert into SQLite ────────────────────
  // The VALUES (?, ?) pattern prevents SQL injection — never build SQL by
  // concatenating user input like `"... VALUES ('" + url + "')"` !
  db.run("INSERT INTO urls (short_code, long_url) VALUES (?, ?)", [shortCode, url]);
  saveDatabase(); // flush to disk

  // HTTP 201 = Created (standard for successful resource creation)
  return res.status(201).json({
    shortUrl: `http://localhost:${PORT}/${shortCode}`,
    shortCode,
  });
});

// ── GET /api/urls ─────────────────────────────────────────────────────────────
// PURPOSE : return all stored URLs (for the "history" table in the frontend)
// ─────────────────────────────────────────────────────────────────────────────
app.get("/api/urls", (req, res) => {
  // db.exec() runs a query and returns an array of result-sets.
  // Each result-set has { columns: [...], values: [[...], [...]] }
  const result = db.exec("SELECT short_code, long_url, created_at FROM urls ORDER BY id DESC");

  if (!result.length) return res.json([]); // empty table → return empty array

  const { columns, values } = result[0];

  // Convert the raw rows into nice JS objects: [{ short_code, long_url, created_at }, ...]
  const rows = values.map((row) =>
    Object.fromEntries(columns.map((col, i) => [col, row[i]]))
  );

  res.json(rows);
});

// ── GET /:code ────────────────────────────────────────────────────────────────
// PURPOSE : redirect a short code to the original long URL
// :code   = Express "route parameter" — anything after / is captured as req.params.code
// ─────────────────────────────────────────────────────────────────────────────
app.get("/:code", (req, res) => {
  const { code } = req.params; // e.g. "V1StGX"

  const row = db
    .prepare("SELECT long_url FROM urls WHERE short_code = ?")
    .getAsObject([code]);

  if (!row.long_url) {
    // HTTP 404 = Not Found
    return res.status(404).send(`
      <h2>404 — Short URL not found</h2>
      <p>Code <strong>${code}</strong> does not exist.</p>
      <a href="/">← Back to home</a>
    `);
  }

  // HTTP 302 = Temporary Redirect — browser goes to the long URL immediately
  res.redirect(302, row.long_url);
});

// ── 4. START SERVER ──────────────────────────
// We must wait for the database before accepting requests — hence async/await
initDatabase().then(() => {
  app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });
});
