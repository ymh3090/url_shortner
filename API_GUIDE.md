# API Guide — How the Express routes work

This document walks through every API endpoint in `server.js` line by line.

---

## What is an API endpoint?

An **endpoint** is a URL your server listens on.  
When a browser or program sends an HTTP request to that URL, your server runs a function and sends back a response.

In Express, you define an endpoint like this:

```js
app.METHOD(PATH, (req, res) => {
  // your logic here
  res.json({ message: "hello" });
});
```

- `METHOD` — the HTTP verb: `get`, `post`, `put`, `delete`
- `PATH`   — the URL, e.g. `"/api/shorten"` or `"/:code"`
- `req`    — the **incoming** request (contains headers, body, URL params)
- `res`    — your **outgoing** response (call `res.json()`, `res.send()`, `res.redirect()` etc.)

---

## Middleware

Before any route runs, this line is crucial:

```js
app.use(express.json());
```

**What it does:** Express reads the raw bytes the browser sent, parses them as JSON,
and puts the result in `req.body`.  
Without this line, `req.body` is always `undefined`.

```js
app.use(express.static(path.join(__dirname, "public")));
```

**What it does:** Any file inside the `public/` folder is served automatically.  
`index.html` → `http://localhost:3000/`  
`public/cat.png` → `http://localhost:3000/cat.png`

---

## Endpoint 1 — POST /api/shorten

```
POST http://localhost:3000/api/shorten
Content-Type: application/json

{ "url": "https://www.example.com/very/long/path?q=test" }
```

### Full code walkthrough

```js
app.post("/api/shorten", (req, res) => {
```
Register a handler for POST requests to `/api/shorten`.

```js
  const { url } = req.body;
```
Destructure `url` from the parsed JSON body.  
This is shorthand for `const url = req.body.url;`

```js
  if (!url) {
    return res.status(400).json({ error: "URL is required" });
  }
```
`status(400)` sets the HTTP status code to **400 Bad Request**.  
`return` is important — it stops the function so the code below doesn't also run.

```js
  try {
    new URL(url);
  } catch {
    return res.status(400).json({ error: "Invalid URL" });
  }
```
`new URL(string)` is a built-in Node/browser class.  
It throws a `TypeError` if the string isn't a valid URL.  
We catch that error and reject the request early.

```js
  const existing = db
    .prepare("SELECT short_code FROM urls WHERE long_url = ?")
    .getAsObject([url]);
```
`db.prepare()` compiles a SQL statement.  
The `?` is a **placeholder** — sql.js replaces it with the value you pass.  
This is called a **parameterised query** and it prevents SQL injection attacks.  
`getAsObject()` returns the first matching row as a plain JS object, or `{}` if nothing was found.

```js
  if (existing.short_code) { ... }
```
If this URL was already shortened before, return the existing short code instead of creating a duplicate.

```js
  shortCode = nanoid(6);
```
`nanoid(6)` returns a 6-character random URL-safe string, e.g. `"V1StGX"`.  
It uses a cryptographically strong random generator.

```js
  db.run("INSERT INTO urls (short_code, long_url) VALUES (?, ?)", [shortCode, url]);
  saveDatabase();
```
`db.run()` executes a SQL statement (used for INSERT/UPDATE/DELETE — anything that doesn't return rows).  
`saveDatabase()` writes the in-memory database back to the `urls.db` file on disk.

```js
  return res.status(201).json({ shortUrl: ..., shortCode });
```
**HTTP 201 Created** is the correct status for successfully creating a resource.  
`{ shortCode }` is shorthand for `{ shortCode: shortCode }`.

### Example response

```json
{
  "shortUrl": "http://localhost:3000/V1StGX",
  "shortCode": "V1StGX"
}
```

---

## Endpoint 2 — GET /api/urls

```
GET http://localhost:3000/api/urls
```

Returns a JSON array of all stored URL pairs, newest first.

```js
const result = db.exec("SELECT short_code, long_url, created_at FROM urls ORDER BY id DESC");
```
`db.exec()` runs a query and returns result-sets.  
Each result-set looks like:

```js
{
  columns: ["short_code", "long_url", "created_at"],
  values: [
    ["V1StGX", "https://example.com/...", "2024-01-01 12:00:00"],
    ["Xk9mPq", "https://google.com/...",  "2024-01-01 11:00:00"]
  ]
}
```

We then convert that into a nicer array of objects:

```js
const rows = values.map((row) =>
  Object.fromEntries(columns.map((col, i) => [col, row[i]]))
);
```

Step by step:
- `columns.map((col, i) => [col, row[i]])` → `[["short_code","V1StGX"], ["long_url","https://..."], ...]`
- `Object.fromEntries(...)` → `{ short_code: "V1StGX", long_url: "https://...", ... }`

### Example response

```json
[
  { "short_code": "V1StGX", "long_url": "https://example.com/long", "created_at": "2024-01-01 12:00:00" },
  { "short_code": "Xk9mPq", "long_url": "https://google.com",       "created_at": "2024-01-01 11:00:00" }
]
```

---

## Endpoint 3 — GET /:code  (the redirect)

```
GET http://localhost:3000/V1StGX
```

```js
app.get("/:code", (req, res) => {
  const { code } = req.params;
```
`:code` is an Express **route parameter** — a wildcard.  
Whatever appears after `/` is captured and available as `req.params.code`.  
e.g. `/V1StGX` → `req.params.code === "V1StGX"`

```js
  res.redirect(302, row.long_url);
```
`res.redirect()` sends an HTTP **302 Found** response with a `Location` header.  
The browser sees the `Location` header and immediately navigates to that URL.  
(301 = permanent redirect, 302 = temporary — use 302 here so browsers don't cache it forever)

---

## HTTP status codes cheat-sheet

| Code | Name              | When to use                            |
|------|-------------------|----------------------------------------|
| 200  | OK                | Successful GET                         |
| 201  | Created           | Successful POST that made a resource   |
| 302  | Found (Redirect)  | Redirect to another URL                |
| 400  | Bad Request       | Client sent bad/missing data           |
| 404  | Not Found         | Resource doesn't exist                 |
| 500  | Server Error      | Something crashed on the server side   |
