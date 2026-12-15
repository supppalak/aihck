# Praman

An intelligent supplier due diligence and risk assessment workspace for an automotive procurement team.

## Run the demo

```bash
npm start
```

Open `http://localhost:4173`. The compiled frontend and API are served by one Node process. Node 22.5+ is required for the built-in SQLite module.

Demo accounts:

| Role | Email | Password |
| --- | --- | --- |
| Procurement manager | `manager@praman.in` | `Manager@2026` |
| Administrator | `admin@praman.in` | `Admin@2026` |

The login page has one-click buttons for both accounts.

## What is implemented

| Requirement | Where it lives |
| --- | --- |
| Secure login with separate roles | `server/index.mjs`, `src/pages/LoginPage.jsx` |
| Supplier registration | Supplier form modal, `POST /api/suppliers` |
| Document verification | GST, business licence and certification status fields |
| Supplier assessment | Delivery, on-time rate, quality rating, complaints, financial stability, compliance |
| Automated Low/Medium/High classification | `shared/risk.mjs`, recalculated on every create and update |
| Explainable risk | Score, weighted factors, summary and recommended next steps on every supplier detail page |
| Approval workflow | Approve, reject and request documents with attributable notes and decision history |
| Dashboard | Total, approved, pending and high-risk suppliers plus a live decision queue |
| Search and filtering | Search by name, registration, contact, location or GST, plus category/risk/status filters |
| Admin-only governance | Team account management and audit trail |

## Risk scoring

The score starts at 15 points and adds evidence-based points. Verified documentation and strong performance reduce the score; missing certificates, repeated complaints, weak delivery, financial instability and compliance gaps increase it. A missing mandatory certification forces a High Risk classification even if the numeric score is lower.

Bands: `0-29` Low Risk, `30-59` Medium Risk, `60-100` High Risk.

The same risk module is used by the server and the live preview in the registration/assessment form.

## Suggested 90-second demo

1. Sign in as the procurement manager.
2. Point to the dashboard counts and the "Needs a decision" queue.
3. Open "Pinnacle Sealing Technologies". Show the 100 score, the missing IATF 16949 evidence and the weighted explanation.
4. Record a rejection or document request with a note. Show the decision history update.
5. Add a supplier with verified documents and strong performance. Show the live Low Risk preview before saving.
6. Sign out, sign in as the administrator, and show team accounts plus the audit trail entry for the decision.

## Development

```bash
npm run build
npm test
```

`npm test` covers risk rules and API flows including authentication, role enforcement, validation, supplier creation, risk classification, decisions and audit history.

For a quick visual check without the API, open `dist/index.html?demo=1` in a browser. It uses the same risk engine with local demo data. The real authenticated app is the `npm start` path.

## Notes

The API uses password hashing with scrypt, hashed session tokens in HttpOnly/SameSite cookies, origin checks for mutations, parameterised SQL, input validation, security headers and role checks on protected routes. The seeded supplier portfolio is demonstration data.

## Deploy full stack

The repository includes a Render blueprint and a production `Dockerfile`. The app builds the React frontend, then runs the Node API and serves the compiled frontend from the same process. SQLite is stored at `/data/praman.sqlite`, which is mounted as a persistent disk.

On Render:

1. Create a new Blueprint instance and select `https://github.com/supppalak/aihck`.
2. Render detects `render.yaml`, installs dependencies with `npm ci`, builds the frontend, starts the API, and provisions a 1 GB disk.
3. Wait for `/api/health` to become healthy.
4. Sign in with one of the demo accounts.

For Railway, Fly.io or a VPS:

```bash
docker build -t praman .
docker run -p 4173:4173 -v praman-data:/data praman
```

Set `PORT` if the platform injects its own port. The server binds `0.0.0.0` by default and respects `PORT`, `HOST` and `DB_PATH`.

Do not deploy this as a static-only site. Vercel's static hosting cannot run the Node API or persist SQLite. Use a container or Node host with a writable persistent disk.
