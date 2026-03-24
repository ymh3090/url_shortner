# SQLite Guide — How the database works in this project

---

## What is SQLite?

SQLite is a **file-based relational database**.  
Unlike MySQL or PostgreSQL, there is no separate server process — the entire database lives in a single `.db` file on your disk.

That makes it perfect for small projects: zero configuration, zero setup, just a file.

---

## Why sql.js instead of better-sqlite3?

The most popular SQLite library for Node is `better-sqlite3`, but it requires a **C compiler** to build from source (`node-gyp`). On many machines (especially sandboxed environments) that fails.

`sql.js` is SQLite compiled to **WebAssembly** — pure JavaScript, no compiler needed.  
The trade-off: it works entirely **in memory** and you must manually save/load the `.db` file.

---

## The save/load pattern

```js
// LOAD — at startup
const fileBuffer = fs.readFileSync(DB_FILE);   // read bytes from disk
db = new SQL.Database(fileBuffer);             // give those bytes to sql.js

// SAVE — after every write (INSERT / UPDATE / DELETE)
function saveDatabase() {
  const data = db.export();                    // get current state as Uint8Array
  fs.writeFileSync(DB_FILE, Buffer.from(data)); // write bytes to disk
}
```

`Buffer.from(data)` converts a `Uint8Array` to a Node.js `Buffer` so `writeFileSync` can handle it.

---

## Core sql.js methods

### `db.run(sql, params)`

Executes SQL that **doesn't return rows** (INSERT, UPDATE, DELETE, CREATE TABLE).

```js
db.run("INSERT INTO urls (short_code, long_url) VALUES (?, ?)", ["V1StGX", "https://..."]);
```

The `?` placeholders are filled in order from the array.  
Never do: `"INSERT INTO urls VALUES ('" + userInput + "')"` — that's an SQL injection vulnerability.

---

### `db.prepare(sql).getAsObject(params)`

Runs a SELECT and returns the **first matching row** as a plain JS object.  
Returns `{}` (empty object) if nothing was found.

```js
const row = db.prepare("SELECT long_url FROM urls WHERE short_code = ?")
              .getAsObject(["V1StGX"]);

// row → { long_url: "https://example.com/..." }
// or  → {}  (if not found)
```

---

### `db.exec(sql)`

Runs a SELECT and returns **all rows**, useful for fetching lists.

```js
const result = db.exec("SELECT * FROM urls ORDER BY id DESC");
// result → [{ columns: ["id","short_code","long_url","created_at"], values: [[1,"V1StGX","https://..."]] }]
```

It returns an array of result-sets (usually just one).

---

## The table schema explained

```sql
CREATE TABLE IF NOT EXISTS urls (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  short_code TEXT    NOT NULL UNIQUE,
  long_url   TEXT    NOT NULL,
  created_at TEXT    DEFAULT (datetime('now'))
);
```

| Column       | Type    | Constraint        | Meaning                                      |
|--------------|---------|-------------------|----------------------------------------------|
| `id`         | INTEGER | PRIMARY KEY, AUTOINCREMENT | Unique row number, SQLite fills it in automatically |
| `short_code` | TEXT    | NOT NULL, UNIQUE  | The 6-char code; cannot be NULL or duplicated |
| `long_url`   | TEXT    | NOT NULL          | The original long URL                        |
| `created_at` | TEXT    | DEFAULT datetime  | Filled automatically with the current time   |

`IF NOT EXISTS` — this line is safe to run on every startup; it only creates the table once.

---

## SQL statements used in this project

```sql
-- Insert a new row
INSERT INTO urls (short_code, long_url) VALUES (?, ?)

-- Find by long URL (check for duplicates before inserting)
SELECT short_code FROM urls WHERE long_url = ?

-- Find by short code (used during redirect)
SELECT long_url FROM urls WHERE short_code = ?

-- Get all rows, newest first
SELECT short_code, long_url, created_at FROM urls ORDER BY id DESC
```

---

## Where is the database file?

`urls.db` is created automatically in the same folder as `server.js` the first time you run it.  
You can open it with any SQLite viewer (e.g. [DB Browser for SQLite](https://sqlitebrowser.org/)) to inspect your data.
