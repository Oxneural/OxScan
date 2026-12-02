# Phase 2 and 3 requirements audit

The audit covers the requirements supplied in the conversation and the current repository.

| Requirement | Status | Evidence |
| --- | --- | --- |
| Preserve existing menus, restaurants and scan analytics | Implemented | Existing routes remain in place. Browser suite checks their layouts. |
| Permanent per-table QR, print card and table management | Verified | Browser suite decodes the PNG and checks rename, deactivation, reactivation and stable token. Physical printing and phone scanning at the public address remain pending. |
| Active seating and authorization | Verified | Reception opens a seating, the guest joins with a new code, and payment closes the session. The suite checks that closed sessions reject orders. |
| Guest and reception orders, kitchen and tracking | Verified | Independent sessions exercise orders, preparation, serving, additional orders and bill requests. |
| Live synchronization | Verified locally | The browser suite observes cross-session updates through SSE. Reverse proxy delivery requires host verification. |
| Consolidated bill, tax, discount and payment | Verified | Suite checks server totals and Cash, UPI and Card recording. |
| Invoice history and printable receipt | Implemented | Reception can open a paid invoice from order history and use the print action. Physical output remains pending. |
| Daily and monthly sales and payment breakdown | Implemented | Reports sum paid invoices by payment method and settlement date in India Standard Time. |
| Scoped staff, restaurant menus and pricing | Verified | Independent roles and tenant checks cover menu writes and order access. The server captures dish prices at order time and deduplicates retries. |
| Menu editing, availability and photos | Verified | Browser suite exercises edit, archive, restore and bounded WebP upload. Images are stored with the database. |
| Olive & Ivory, DM Sans and Lora, responsive layouts | Implemented with refinements | Customer rows and kitchen tickets use simpler separators and larger touch targets. The browser suite checks four widths, including 320px. |
| Migrations and release configuration | Implemented | Versioned SQLite migrations, single-process Docker and Compose configuration, and database health endpoint. |
| Free-tier hosting and recovery | Partially verified | Local production testing covers Node and SQLite. Public HTTPS, Docker restarts and reverse proxy require a Linux host with Docker. |
| Lightweight web scope | Implemented | Three staff roles and account-free guests. Payment is recorded manually. |

## Release verification

The production build and standalone TypeScript check passed. The production browser suite passed with four independent sessions, decoded the table QR, checked the daily and monthly totals and all three payment methods, and captured 40 screenshots at 320, 390, 768 and 1280 pixels. The invoice screenshots use print media. The screenshot review used fixture data, including a small menu and test tickets. Full dialog and populated-dashboard screenshot review remains incomplete.

[Screenshot overview](screenshots/overview.jpg)
