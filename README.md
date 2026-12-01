# backend

Express 5 + MySQL API that stores enquiries from the RBTechstudio website (`../frontend`).

## Setup

```bash
npm install
cp .env.example .env      # edit DB credentials if needed
npm run db:migrate        # creates the `enquiries` table
npm run dev               # http://localhost:4000 (auto-restarts on change)
```

Production: `npm start` with `NODE_ENV=production` and `CORS_ORIGINS=https://rbtechstudio.com`.

## Endpoints

| Method | Path              | Description                         |
| ------ | ----------------- | ----------------------------------- |
| GET    | `/health`         | API + database status               |
| POST   | `/api/enquiries`  | Save an enquiry (`source: "hero"` or `"contact"`) |

Responses: `201 { ok: true, id }`, `422 { ok: false, error, fields }` on validation errors,
`429` when an IP sends more than 5 enquiries in 10 minutes.

## Structure

```
src/
├── server.js               Starts HTTP server, graceful shutdown
├── app.js                  Express app: helmet, CORS, JSON, routes, errors
├── config.js               Environment settings
├── db/pool.js              Shared MySQL connection pool
├── db/schema.sql           Table definitions
├── db/migrate.js           Runs schema.sql
├── routes/enquiries.js     POST /api/enquiries
└── validation/enquiry.js   Zod rules (keep option lists in sync with frontend/data/contact.ts)
```
