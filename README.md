# 🍽️ MenuQR — QR Code Restaurant Menu System

A web-based restaurant menu, table ordering and billing application.

---

## Table service

1. Sign in to the service desk. Super Admin selects a restaurant and creates its Reception, Kitchen, and Waiter accounts. Expand **Staff at [restaurant]** in Restaurant service to review roles and active access, deactivate accounts, or reactivate them. Existing administrators retain the internal role value `admin`.
2. In **Table setup and tax**, create a table. **Print or download QR** produces a restaurant-labelled table card and a downloadable PNG. Print from the customer-accessible origin or set `PUBLIC_MENU_ORIGIN` to the public HTTPS address before printing. A changing hostname or restaurant slug changes the address printed on the card. Dish edits, price changes, availability changes, and table renames preserve the token.
3. Reception opens a seating and gives its four-digit code to guests in person. Waiters can see and share the code for their restaurant’s occupied tables. Codes can be reused after midnight India Standard Time once the earlier table session has closed. The QR selects the table automatically. Entering the seating code grants that browser access to the current session. The generic menu supports browsing. Reception can also choose **New table order** on an occupied table. Waiters use **Take an order** to select an occupied table and send tickets to the kitchen on behalf of guests. Waiter tickets go onto the same table bill.
4. Kitchen advances tickets through Received, Preparing and Ready. Reception marks tickets Served. Guests can track table orders, order again, and request the bill. The service board and customer menu refresh every six seconds and when the connection returns.
5. Reception reviews the consolidated subtotal, discount in rupees, and tax percentage. Tax applies after the discount, rounded to the nearest paise. The restaurant default applies to newly opened sessions. **Record payment and close** records Cash, UPI or Card, freezes the paid invoice and revokes guest ordering in one transaction. **Close empty session** releases a table with no orders.
6. Use **Order history and invoices** to find earlier tickets and print a paid invoice. Older tickets keep their original table labels. Their historical session membership is unknown.
7. **Edit menu** supports create, edit, availability, archive and restore. Upload JPEG, PNG or WebP photos up to 4 MiB and 24 megapixels. The server resizes to at most 1000 pixels per side, encodes WebP, and stores the result in PostgreSQL. Back up the database to preserve both bills and uploaded photos.

## Configuration, migration and hosting

This branch uses Supabase Postgres and Vercel Node.js Functions. Start with .env.example and follow the [deployment and SQLite import guide](docs/deployment.md). The SQLite release remains on development/olive-and-ivory.

## Verification

Set TEST_DATABASE_URL to a disposable PostgreSQL database and run npm run build followed by npm run test:dining with Google Chrome installed. For Edge set BROWSER_CHANNEL=msedge. The test creates and drops its own randomly named schema and runs a local production server. The [Phase 2 audit](docs/phase-2-audit.md) records the earlier SQLite release.

## 🚀 Quick Start

```bash
# 1. Install dependencies
npm ci

# 2. Set DATABASE_URL, DIRECT_URL and JWT_SECRET, then apply the schema
npm run db:migrate

# Optional, for a new empty demo database only
# npm run db:seed

# 3. Start the dev server
npm run dev
```

Then open: **http://localhost:5000**

If you see Prisma error `P2024` after updating a running development server, stop it and start `npm run dev` again. This recreates Prisma's pool. The development server uses at least four connections for a PgBouncer database URL; production uses the configured limit. Use a disposable PostgreSQL database for workflows that create orders, payments or staff accounts.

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
