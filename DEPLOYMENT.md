# Production Deployment Guide — 7/11 Café Digital ERP 1.0

This guide covers deploying the ERP to an Ubuntu VPS (e.g., Hostinger VPS) with Docker Compose, PostgreSQL 16, Nginx, and HTTPS (Let's Encrypt).

## 1. Environment Variables
Create `.env` on the server (never commit secrets):
```env
NODE_ENV=production
SQL_HOST=postgres
SQL_DB_NAME=cafe_erp
SQL_USER=cafe_admin
SQL_PASSWORD=<strong-random-password>
SQL_ADMIN_USER=cafe_admin
SQL_ADMIN_PASSWORD=<strong-random-password>
APP_URL=https://www.sevenelevencafe.com
```

## 2. Build & Launch Containers
```bash
docker compose up -d --build
```

## 3. Push Database Schema & Run Idempotent Menu Migration
```bash
docker compose exec app npx drizzle-kit push --config=src/db/drizzle.config.ts
docker compose exec app npx tsx -e "import { runIdempotentSeed } from './src/db/seed.ts'; import { pool } from './src/db/index.ts'; runIdempotentSeed().then(r => { console.log(r); return pool.end(); });"
```

## 4. Configure Nginx & SSL
1. Copy `/nginx.conf` to `/etc/nginx/sites-available/sevenelevencafe.conf` and symlink into `/etc/nginx/sites-enabled/`.
2. Verify Nginx syntax (`sudo nginx -t`) and reload (`sudo systemctl reload nginx`).
3. Provision SSL via Certbot: `sudo certbot --nginx -d www.sevenelevencafe.com -d sevenelevencafe.com`.

## 5. Backups & Disaster Recovery
- Daily cron backup: `./scripts/backup-db.sh /var/backups/cafe-erp`
- Restore from archive: `./scripts/restore-db.sh /var/backups/cafe-erp/<file>.sql.gz`
- Verify `uploads_data` volume backup alongside PostgreSQL dumps.
