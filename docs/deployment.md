# Linux deployment and recovery

Use one always-running Linux VM with durable storage. An eligible Oracle Always Free VM or a small paid Linux VPS can host the same Compose service. The README links to the provider's capacity terms. Give the VM enough memory to build the image, or build on a separate Linux machine of the same architecture. Keep the application on one process because SSE notifications are in-process.

1. Install Docker Engine with Compose, then point a public DNS name to the VM. Allow HTTPS and HTTP for certificate issuance.
2. Set JWT_SECRET to a private random value and PUBLIC_MENU_ORIGIN to the final HTTPS origin in a private .env file.
3. Run docker compose up --build -d and inspect docker compose ps. The app binds to loopback port 3000.
4. On a new database run docker compose exec menu node scripts/first-admin.mjs your-email@example.com.
5. Configure a TLS reverse proxy. For Caddy, replace the example host with your DNS name.

```caddyfile
menu.example.com {
    reverse_proxy 127.0.0.1:3000 {
        flush_interval -1
    }
}
```

Verify curl -fsS https://menu.example.com/api/health. Open separate guest and staff browser sessions and check that a kitchen transition appears without a page reload. Print a table card, scan it from a phone using mobile data, and verify the HTTPS hostname. Restart with docker compose restart menu and check the same invoice, menu photo and authenticated session.

## Back up and restore

Schedule backups off-host. For a simple consistent backup, stop the service first and preserve the SQLite file and any SQLite sidecar files together. The database includes uploaded photos.

```sh
docker compose stop menu
docker compose cp menu:/data ./menu-data-backup
docker compose start menu
```

Test restores on an isolated instance first. For recovery, keep a separate copy of the destination data, stop the service, and copy the backup into its named volume with correct ownership for the container node user, UID 1000. Restore into an empty volume so there are no stale SQLite journals. Start Compose and verify migration status, health, login, a known invoice, and an uploaded image. Preserve the original JWT secret if existing sessions should survive recovery.

Docker and public HTTPS validation require a Linux host. This Windows workspace did not expose a Docker executable.
