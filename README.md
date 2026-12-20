# backend

Express 5 + MySQL API for the RBTechstudio website (`../frontend`): stores enquiries, logs people
in to the `/admin` dashboard and serves the blog.

## Setup

```bash
npm install
cp .env.example .env      # DB credentials, ADMIN_EMAIL / ADMIN_PASSWORD, REVALIDATE_SECRET
npm run db:migrate        # creates the tables (the server also does this on start)
npm run dev               # http://localhost:4000 (auto-restarts on code changes, not .env changes)
```

On every start the server creates missing tables, then:

- **First admin:** while the `users` table is empty, creates an admin from `ADMIN_EMAIL` and
  `ADMIN_PASSWORD`. After that, add people and reset passwords in the dashboard (Users tab).
- **Starter posts:** once only, copies the six original articles from `src/db/seed/posts.json`
  into `posts`. Deleting them later does not bring them back.

Locked out (no admin can log in)? In phpMyAdmin, delete the rows in `users`, set
`ADMIN_EMAIL` / `ADMIN_PASSWORD`, and restart: a fresh first admin is created.

## Logins

- Passwords are hashed with scrypt; at least 10 characters.
- Logging in returns a random token that the dashboard sends as `Authorization: Bearer <token>`.
  Only its SHA-256 is stored in `sessions`. Tokens last `SESSION_TTL_DAYS` (default 7).
- Changing a password logs that user out on other devices; disabling or deleting a user ends
  all their sessions.
- 10 failed logins per IP in 15 minutes → `429`.

Roles: **admin** (everything) and **editor** (blog only). Admins cannot change their own role,
disable or delete themselves, so at least one admin always remains.

## Blog refresh

The website caches blog pages. After a published post is created, edited, unpublished or
deleted, the API calls `FRONTEND_REVALIDATE_URL` with the `REVALIDATE_SECRET` header, and the
website shows the change on the next visit. Without these settings the website still picks up
changes within an hour.

## Cover images and SEO

- Each post can have a cover image (`cover_image_id` → `media`), alt text, an SEO title,
  a meta description and a `noindex` flag. Empty SEO fields fall back to the title / summary;
  `noindex` posts stay readable but are hidden from Google and left out of the sitemap.
- More SEO per post: a focus keyword (only for the dashboard's checklist), other keywords
  (meta keywords, with the tags), social share title / description, a canonical URL (posts
  first published elsewhere; also left out of the sitemap), `nofollow`, and an FAQ list
  (shown under the article and sent to Google as FAQPage data). `seo_keywords` and `faq` hold
  JSON text.
- The website refreshes the blog right after a save: the backend calls it when
  `REVALIDATE_SECRET` is set, and the dashboard also calls `/api/revalidate` with its login token.
- Images are stored **in MySQL** (`media.data`), not on disk, because Hostinger replaces the app
  folder on every deploy. The dashboard shrinks them in the browser first (max 1600 px wide,
  JPEG, under 900 KB); the API accepts JPEG, PNG or WebP up to 1 MB and checks the file bytes.
- `/api/media/:id` is cached for a year (an image never changes; replacing a cover makes a new id).
- Images no post or page uses and older than a day are deleted when the server starts.

## Page SEO

- The dashboard's **Page SEO** tab edits the search and sharing settings of the website's fixed
  pages (home, services, pricing…): SEO title, meta description, focus keyword, other keywords,
  social title / description / image, canonical URL, `noindex`, `nofollow`, and an FAQ list
  (replaces the page's built-in questions in its FAQ section and FAQPage data; `faq` holds JSON text).
- One row per page path in `page_seo`. A page without a row, or an empty field, uses the copy in
  the website's `data/seo.ts`; "Reset to built-in text" deletes the row.
- The website reads every row at once from `GET /api/page-seo` (cached, refreshed after each save
  like the blog). `noindex` pages and pages with a canonical URL are left out of the sitemap.

Adding a column to a table that already exists: put it in `schema.sql` **and** in
`ADDED_COLUMNS` in `src/db/migrate.js` (CREATE TABLE IF NOT EXISTS skips existing tables).

## Endpoints

| Method | Path                         | Who            | Description |
| ------ | ---------------------------- | -------------- | ----------- |
| GET    | `/health`                    | public         | API + database status |
| POST   | `/api/enquiries`             | public         | Save an enquiry (`source`: `hero`, `contact`, `popup`) |
| GET    | `/api/posts`                 | public         | Published posts, newest first |
| GET    | `/api/posts/:slug`           | public         | One published post |
| GET    | `/api/media/:id`             | public         | An uploaded image |
| GET    | `/api/page-seo`              | public         | Saved SEO settings of every page |
| POST   | `/api/auth/login`            | public         | `{ email, password }` → `{ token, user }` |
| POST   | `/api/auth/logout`           | logged in      | End this session |
| GET    | `/api/auth/me`               | logged in      | Current user |
| PATCH  | `/api/auth/me`               | logged in      | Change own name |
| POST   | `/api/auth/password`         | logged in      | `{ currentPassword, newPassword }` |
| GET    | `/api/admin/posts`           | admin, editor  | All posts incl. drafts (`?q=`, `?status=`) |
| GET    | `/api/admin/posts/:id`       | admin, editor  | One post with its body |
| POST   | `/api/admin/posts`           | admin, editor  | Create a post |
| PUT    | `/api/admin/posts/:id`       | admin, editor  | Replace a post |
| DELETE | `/api/admin/posts/:id`       | admin, editor  | Delete a post |
| GET    | `/api/admin/page-seo`        | admin, editor  | Saved page SEO settings, with who saved them |
| PUT    | `/api/admin/page-seo`        | admin, editor  | Save one page's settings (`path` in the body) |
| DELETE | `/api/admin/page-seo?path=`  | admin, editor  | Back to the page's built-in text |
| POST   | `/api/admin/media`           | admin, editor  | Upload an image: raw bytes, `Content-Type`, `X-Image-Width` / `X-Image-Height` → `{ image }` |
| GET    | `/api/admin/users`           | admin          | Dashboard users |
| POST   | `/api/admin/users`           | admin          | `{ name, email, password, role }` |
| PATCH  | `/api/admin/users/:id`       | admin          | Any of `name, email, role, isActive, password` |
| DELETE | `/api/admin/users/:id`       | admin          | Delete a user (their posts stay) |
| GET    | `/api/admin/enquiries`       | admin          | Filtered, sorted, paginated list |
| GET    | `/api/admin/enquiries/export`| admin          | CSV of every matching enquiry |
| PATCH  | `/api/admin/enquiries/:id`   | admin          | Change status |
| DELETE | `/api/admin/enquiries/:id`   | admin          | Delete an enquiry |

Errors: `401` not logged in, `403` wrong role, `404` not found, `409` email or slug already
used, `413` upload too large, `415` not a JPEG/PNG/WebP, `422 { ok: false, error, fields }` validation errors.

## Deploying (Hostinger)

1. Add the new environment variables to the **backend** site: `ADMIN_EMAIL`, `ADMIN_PASSWORD`,
   `REVALIDATE_SECRET` (a long random value), `FRONTEND_REVALIDATE_URL=https://rbtechstudio.com/api/revalidate`.
   `ADMIN_TOKEN` is no longer used and can be removed.
2. Add `REVALIDATE_SECRET` (same value) to the **frontend** site.
3. Deploy the **backend first** and check that `/api/posts` returns the posts. The website build
   reads the blog from the live API, so the frontend build fails if the backend is not updated yet.
4. Then rebuild and deploy the frontend.

## Structure

```
src/
├── server.js               Starts HTTP server, runs migration + seed, graceful shutdown
├── app.js                  Express app: helmet, CORS, JSON, routes, errors
├── config.js               Environment settings
├── revalidate.js           Tells the website to refresh the blog
├── auth/password.js        scrypt hashing
├── auth/sessions.js        Create / look up / end login sessions
├── middleware/auth.js      authenticate + requireRole
├── db/pool.js              Shared MySQL connection pool
├── db/schema.sql           Table definitions
├── db/migrate.js           Runs schema.sql, adds new columns to old tables
├── db/seed.js              First admin, starter posts, unused image cleanup
├── db/seed/posts.json      The starter articles
├── routes/enquiries.js     POST /api/enquiries
├── routes/admin.js         /api/admin/enquiries
├── routes/auth.js          /api/auth
├── routes/users.js         /api/admin/users
├── routes/posts.js         /api/posts and /api/admin/posts
├── routes/media.js         /api/media and /api/admin/media (image upload)
├── routes/page-seo.js      /api/page-seo and /api/admin/page-seo
└── validation/             Zod rules (enquiry, user, post, page SEO; keep option lists in sync with the frontend)
```
