# البدر السريع — complete Node.js website

Existing Arabic/English transport site with an Express API, MySQL persistence and a private admin dashboard. Existing branding and photos are retained. The frontend and backend run on **the same origin**. This ZIP is source code, not a running hosted service.

## Requirements & local setup

Use Node.js 24, npm, and MySQL 8+ or MariaDB 10.6+. Extract the entire archive first.

Create a UTF-8 database and a dedicated local user in your database administrator tool. Replace the password placeholder before running:

```sql
CREATE DATABASE al_badr CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'al_badr_app'@'localhost' IDENTIFIED BY 'REPLACE_WITH_YOUR_OWN_STRONG_DATABASE_PASSWORD';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, REFERENCES ON al_badr.* TO 'al_badr_app'@'localhost';
```

For managed hosting, use the database/user created by the provider and its permitted connection host instead of this local SQL. Do not expose a database port publicly just to make the app work.

Copy `.env.example` to `.env`; enter database credentials. For local use keep `APP_ORIGIN=http://localhost:3000` and use that exact address in the browser (127.0.0.1 is a different origin).

```sh
npm ci
npm run setup
npm start
```

Setup creates the four tables, seeds current website content only if absent, and prompts for an admin username and a hidden password (12–200 characters). It does not erase existing bookings, content, or admin credentials on later runs. There are no default production credentials. Never send your password in chat.

Open `http://localhost:3000/` and `http://localhost:3000/admin/`. Keep the server terminal running. Opening `public/index.html` directly can display the static design, but cannot run the backend.

Forgotten password: run `npm run admin:reset` in the server's interactive terminal. It resets the existing admin and revokes sessions. There is no email recovery service.

## Included features

- Customer name, telephone, route, vehicle and message saved to MySQL; a request reference displayed after the insert succeeds. A retry with the same submission key does not create a duplicate.
- Admin-only booking list with search, status filter and 50-record pagination. Statuses: new, contacted, confirmed, completed, cancelled.
- Delete customer requests with confirmation; CSV export of the most recent 10,000 records, with spreadsheet-formula escaping.
- Business name and both Saudi phone numbers, bilingual page text, banner, service and route image slots, and gallery photos/captions/order editable.
- Photo uploads: authenticated, 10 MB/25 megapixel limit, JPEG/PNG/WebP input, decoded and re-encoded to JPEG, maximum 2000×2000. Uploaded files are public media; never upload private identity documents.
- Original 18 photos and transport video included. Video remains a static file (`public/assets/transport.mp4`); the photo panel does not upload videos.
- MySQL-backed opaque sessions, salted scrypt password hashes, HttpOnly/SameSite cookies, production Secure cookies, CSRF token checks and exact Origin checks on writes, parameterized SQL, request limits and content sanitization.
- No customer accounts, payment gateway, automatic WhatsApp/SMS/email notifications, or new-route page builder. Existing route descriptions and photos can be edited. A submitted request is not a confirmed booking.

## Admin editing

Open `/admin/`. Business settings update names and links throughout the site. Use international phone format `9665XXXXXXXX` without plus, spaces or the local starting zero. The default numbers are 0539330427 (call) and 0596829944 (WhatsApp/transport).

Text tab: choose the page then edit Arabic/English fields. Repeated navigation/footer text is stored per page. Only `<br>`, `<strong>`, `<em>` and `<b>` tags survive saving. Gallery captions are edited in Photos. Page URLs stay fixed.

Photos tab: upload replacements, edit descriptions, add/remove/reorder gallery entries, then Save photos. Removing a gallery entry hides it; files remain on disk for reuse/backup. The gallery preview photos on the homepage have independent image slots.

All website Save buttons save all pending website changes across tabs. Bookings have separate immediate controls. If another browser/tab saves first, the server rejects your stale save instead of overwriting it; copy pending edits before reloading. Existing open visitor pages need refresh to see new content. Static HTML remains the fallback if the content API is unreachable; edited text is hydrated from the API rather than written into HTML source.

## Hosting

Deploy the **whole project** on Node.js hosting with a persistent MySQL database and a permanent writable disk for uploads. The original static Netlify site is not changed by this ZIP. Netlify Drop cannot execute this standalone Express server. The simplest arrangement is to host the entire site and API on one Node hosting domain; do not split the origins with this version.

Server commands:

```sh
npm ci --omit=dev
npm run setup
npm start
```

Run setup once through an interactive host console. Set these environment variables in the provider's secret settings (do not commit `.env`):

- `NODE_ENV=production`
- `APP_ORIGIN=https://your-real-domain.example` — exact public origin, no trailing slash; change when attaching a domain.
- `PORT` as assigned by the host.
- `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` from the database provider.
- `DB_SSL=true` for remote databases requiring TLS; optionally `DB_SSL_CA` to the CA certificate file. Certificate verification is never disabled.
- `UPLOAD_DIR` set to the mounted permanent disk directory, e.g. `/data/badr-uploads`.
- `TRUST_PROXY=1` only if there is exactly one trusted reverse proxy between visitors and Express. Otherwise keep 0 or have the provider configure the appropriate trust boundary in code.

Serve HTTPS and use a process supervisor/provider auto-restart. The app refuses production with a non-HTTPS APP_ORIGIN. The health endpoint is `/api/health`. Sessions last eight hours. This starter is intended for one application instance: upload storage and in-memory rate limiting are instance-local. Multiple replicas require shared media storage and a shared rate-limit store before scaling.

Back up both the MySQL database and the entire upload directory. A website-source ZIP is not a database backup. Restore both together. Retain an offline copy of the original public assets too. Booking deletion is permanent in the live database; recover only from your own backup.

Before taking real enquiries, verify a test booking appears in admin, update its status, upload a test photo, sign out, and restart the server to confirm content and uploads persist. Delete the test request afterward. Set your own contact/privacy text for your actual business processes.

## Validation

```sh
npm ci
npm test
npm audit --omit=dev
```

API tests use an in-memory SQL boundary double; they check auth, CSRF, validation, idempotency, upload decoding, session revocation, content sanitization and concurrency. DOM tests load all 12 pages, toggle language, apply CMS changes, render the gallery and submit a booking. They do **not** prove connectivity or schema compatibility on your chosen database host. A real MySQL integration/deployment check is still required. Homepage was visually checked in a browser; the production database/admin workflow has not been tested against a hosted MySQL server.

Security references: https://expressjs.com/en/advanced/best-practice-security/ and https://sidorares.github.io/node-mysql2/docs/examples/queries/prepared-statements

## Layout

- `public/`: existing pages, CSS, browser scripts and assets; only this folder is exposed as website source.
- `admin/`: dashboard HTML/CSS/JS. Dashboard shell is public; every private data endpoint enforces authentication.
- `server/`: API, validation, database schema and defaults.
- `scripts/setup.js`: database initialization and admin creation/reset.
- `test/`: automated tests with no real customer data.
- `uploads/`: created at runtime; never replace it when updating code.

Only the frontend and uploaded images are served. Environment secrets, database records, setup scripts and backend source are not web-downloadable. Keep application and dependency updates current.
