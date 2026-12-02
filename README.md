# 🍽️ MenuQR — QR Code Restaurant Menu System

A web-based restaurant menu, table ordering and billing application.

---

## Table service

1. Sign in to the service desk. Super Admin selects a restaurant and creates its Reception and Kitchen accounts. Existing administrators retain the internal role value `admin`.
2. In **Table setup and tax**, create a table. **Print or download QR** produces a restaurant-labelled table card and a downloadable PNG. Print from the customer-accessible origin or set `PUBLIC_MENU_ORIGIN` to the public HTTPS address before printing. A changing hostname or restaurant slug changes the address printed on the card. Dish edits, price changes, availability changes, and table renames preserve the token.
3. Reception opens a seating and gives its code to guests in person. The QR selects the table automatically. Entering the seating code grants that browser access to the current session. The generic menu supports browsing. Reception can also choose **New table order** on an occupied table.
4. Kitchen advances tickets through Received, Preparing and Ready. Reception marks tickets Served. Guests can track table orders, order again, and request the bill. The service board and customer menu subscribe to server-sent events. Reconnection reloads current data.
5. Reception reviews the consolidated subtotal, discount in rupees, and tax percentage. Tax applies after the discount, rounded to the nearest paise. The restaurant default applies to newly opened sessions. **Record payment and close** records Cash, UPI or Card, freezes the paid invoice and revokes guest ordering in one transaction. **Close empty session** releases a table with no orders.
6. Use **Order history and invoices** to find earlier tickets and print a paid invoice. Older tickets keep their original table labels. Their historical session membership is unknown.
7. **Edit menu** supports create, edit, availability, archive and restore. Upload JPEG, PNG or WebP photos up to 5 MB and 24 megapixels. The server resizes to at most 1000 pixels per side, encodes WebP, and stores the result with the SQLite data. Back up the database to preserve both bills and uploaded photos.

## Configuration, migration and hosting

Set `DATABASE_URL="file:./dev.db"` and a private random `JWT_SECRET` in the local environment. Generate a signing secret with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Use HTTPS for production cookies. The local database in this workspace has both migrations applied.

For a database at commit `57557f2` managed by `db push`, back it up, run `npx prisma migrate resolve --applied 0001_baseline` once, then `npm run db:migrate`. On a new database, run `npm run db:migrate` directly. The Phase 2 migration adds tables and columns and preserves existing ticket lines and prices.

The supplied Compose configuration runs **one Node process** on loopback port 3000 with a named volume mounted at `/data`. Set `JWT_SECRET` and optionally `PUBLIC_MENU_ORIGIN`, then use `docker compose up --build -d`. On an empty installation, run `docker compose exec menu node scripts/first-admin.mjs your-email@example.com` once and save the generated password. Create restaurants in the admin dashboard. Put an HTTPS reverse proxy in front of port 3000, disable buffering for `/api/events`, and keep the volume across container replacements. Seed credentials are for disposable local demos.

A single VM with durable disk fits the current SQLite, native image processing and in-process event delivery design. Oracle documents an Always Free VM and volume allowance, subject to regional capacity. Cloudflare Workers has request-scoped temporary files, and Supabase Free supplies Postgres. Either managed architecture would require a storage or runtime adaptation. Local production-mode tests cover the Node/SQLite configuration. Docker and public-cloud execution require separate validation. [Oracle Always Free resources](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) · [Cloudflare filesystem behavior](https://developers.cloudflare.com/changelog/post/2025-08-15-nodejs-fs/) · [Supabase Free limits](https://supabase.com/pricing)

## Verification

Run `npm ci`, `npm run build`, then `npm run test:dining` with Google Chrome installed. For Edge set `BROWSER_CHANNEL=msedge`. The suite starts its own loopback production server, deploys migrations to a disposable database, creates separate browser contexts and removes its test data after execution. See [Phase 2 audit](docs/phase-2-audit.md) for coverage.

## 🚀 Quick Start

```bash
# 1. Install dependencies
npm ci

# 2. Apply the schema to the existing local database
npm run db:migrate

# Optional, for a new empty demo database only
# npm run db:seed

# 3. Start the dev server
npm run dev
```

Then open: **http://localhost:5000**

---

## 🔑 Demo Credentials

| Role  | Email                | Password  |
|-------|----------------------|-----------|
| Admin | admin@menuqr.com     | admin123  |

---

## 🌐 Key URLs

| Page              | URL                           |
|-------------------|-------------------------------|
| Dashboard         | http://localhost:5000/dashboard |
| Login             | http://localhost:5000/login     |
| Demo Menu         | http://localhost:5000/menu/spice-garden |
| Analytics         | http://localhost:5000/dashboard/analytics |
| Scan Logs         | http://localhost:5000/dashboard/scans |

---

## 📁 Project Structure

```
qr-menu-system/
├── app/
│   ├── api/
│   │   ├── auth/          # Login, logout, session
│   │   ├── dashboard/     # Analytics stats
│   │   ├── menu/          # Menu CRUD + public API
│   │   ├── restaurants/   # Restaurant + QR + categories
│   │   └── scan/          # Scan tracking + logs
│   ├── dashboard/
│   │   ├── page.tsx       # Overview + charts
│   │   ├── analytics/     # Deep analytics
│   │   ├── restaurants/   # Manage restaurants
│   │   │   └── [id]/menu/ # Manage menu items
│   │   └── scans/         # Scan log table
│   ├── login/             # Auth page
│   ├── menu/[slug]/       # Public customer menu
│   ├── globals.css
│   └── layout.tsx
├── components/
│   └── dashboard/
│       ├── Sidebar.tsx
│       └── Header.tsx
├── lib/
│   ├── auth.ts            # JWT utilities
│   ├── prisma.ts          # DB client
│   ├── qrcode.ts          # QR generation
│   ├── scan-tracker.ts    # UA parsing
│   └── utils.ts           # Helpers
├── prisma/
│   ├── schema.prisma      # Database models
│   └── seed.ts            # Sample data (100 items)
├── middleware.ts           # Auth protection
└── .env                   # Environment variables
```

---

## 🗃️ Database Schema

- **User** — Admin accounts with JWT auth
- **Restaurant** — Restaurant profiles with slug-based routing
- **Category** — Menu categories (Starters, Mains, Biryani, etc.)
- **MenuItem** — Food items with veg/non-veg badges, images, prices
- **QRCode** — Generated QR per restaurant with scan count
- **ScanLog** — Every scan: device, browser, OS, IP, location, visitor ID

---

## ✨ Features

### Customer Menu (Public)
- No login required — scan QR → view menu instantly
- Search bar across all items
- Category filters with item counts
- Veg-only filter
- Chef's Pick featured items
- Mobile-first responsive design
- Scan tracked silently on page load

### Admin Dashboard
- **Overview**: Live stats — total scans, daily/weekly/monthly
- **Analytics**: 30-day trend chart, device/browser/country breakdown
- **Restaurants**: Create, edit, delete, view QR code, manage menu
- **Scan Logs**: Paginated table with search and device filter

### QR System
- Auto-generated QR on restaurant creation
- Downloadable as PNG
- Each scan logs: time, device, browser, OS, IP, location, visitor ID

---

## 🛠️ Tech Stack

| Layer     | Tech                        |
|-----------|-----------------------------|
| Framework | Next.js 15 (App Router)     |
| Language  | TypeScript                  |
| Styling   | Tailwind CSS                |
| Database  | SQLite (via Prisma ORM)     |
| Auth      | JWT (jose) + bcryptjs       |
| Charts    | Recharts                    |
| QR Code   | qrcode                      |
| UA Parse  | ua-parser-js                |

---

## 🔐 Security

- JWT tokens in httpOnly cookies
- Bcrypt password hashing (10 rounds)
- Zod input validation on all API routes
- Middleware-level route protection
- Auth check on every protected API route

---

## 📝 Individual Commands

```bash
npm run db:generate   # Generate Prisma client
npm run db:push       # Push schema to SQLite
npm run db:seed       # Seed with 100 food items + sample scans
npm run db:studio     # Open Prisma Studio (DB browser)
npm run dev           # Start dev server
npm run build         # Production build
npm run start         # Start production server
```

See the [Linux deployment and recovery guide](docs/deployment.md) for HTTPS, health checks, backups and restore. Open **Sales report** from Restaurant service for daily and monthly paid invoice totals by Cash, UPI and Card in India Standard Time.
