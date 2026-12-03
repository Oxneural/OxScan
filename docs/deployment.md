# Vercel and Supabase deployment

This branch runs MenuQR on Vercel's Node.js runtime with Supabase PostgreSQL. Keep the SQLite deployment on development/olive-and-ivory during the cutover.

## Database and accounts

1. Create an isolated Supabase project for the first deployment. Use the same private menuqr schema in both URLs. Use the Supabase transaction pooler on port 6543 for DATABASE_URL and the session pooler on port 5432 for DIRECT_URL. Follow the placeholders in .env.example. Use a database role that owns the MenuQR tables and schema. Migrations enable row-level security without public policies because the app reads and writes through the server-side database role.
2. Set both database URLs in your local environment. Run npm ci and npm run db:migrate. Run migrations once through the session connection before deploying code.
3. For an existing site, take a consistent SQLite backup from the original branch. With Node 22.16 or later, run npm run db:import-sqlite -- path/to/backup.db against the **empty** PostgreSQL schema. The importer preserves IDs, table QR tokens, orders, invoices and stored photos, and refreshes active seating codes. Add --include-staff to transfer existing Reception and Kitchen accounts with their password hashes. Create a fresh Super Admin for the hosted database. Add --copy-photos to copy and optimize referenced local photos and reachable Unsplash photos into PostgreSQL. Unreachable or unsupported photo URLs are preserved. Print cards with the new public hostname.
4. Create a production administrator with node --env-file-if-exists=.env scripts/first-admin.mjs your-email@example.com. Store the generated password securely. Create Reception and Kitchen accounts from the dashboard. The demo seed is meant for disposable data only.

## Vercel

1. Connect the branch through a private Git remote, or deploy from an authenticated Vercel CLI. On Vercel, use the Next.js preset and Node.js 22.x. CLI uploads face plan-specific source-size limits, so a Git remote is preferable for the included menu images.
2. Set DATABASE_URL and DIRECT_URL as server-only environment variables. Generate a new JWT_SECRET with node -e "console.log(require('crypto').randomBytes(32).toString('hex'))". Set PUBLIC_MENU_ORIGIN to the final HTTPS hostname for table cards and restaurant QR links. Use separate database targets for preview and production. Keep migration execution separate from the Vercel build.
3. Deploy, verify /api/health, and run a complete QR-to-invoice flow using separate customer and kitchen browsers. Check the domain and HTTPS from a phone before printing table cards.

Visible guest and staff pages refresh every six seconds, on reconnect, and when brought back into view. Image uploads are limited to 4 MiB. The app optimizes and stores uploaded images in PostgreSQL, so they count against the database quota. Keep a database backup that includes the image table. Use an eligible commercial Vercel plan for live restaurant service.

[Supabase Prisma connections](https://supabase.com/docs/guides/database/prisma) · [Vercel function limits](https://vercel.com/docs/functions/limitations) · [Vercel Hobby usage](https://vercel.com/docs/plans/hobby)
