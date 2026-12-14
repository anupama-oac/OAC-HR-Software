# AeroHR monthly database backups

The API gateway runs the monthly backup scheduler. At 02:00 on the first day of each month in `BACKUP_TIMEZONE` (default `Asia/Kolkata`), it creates a PostgreSQL custom-format archive for each application database:

- `auth-service`
- `leave-service`
- `expense-service`
- `payroll-service`

The scheduler stores a completed month under `/app/backups/YYYY-MM` inside the gateway container. Docker Compose mounts this path to the persistent `aerohr_backups` named volume, so the files survive gateway container replacement. Each month folder contains one `.dump` archive per database and `manifest.json` with archive sizes and SHA-256 checksums. A month folder becomes visible only after all four dumps and the manifest are complete. The scheduler keeps the latest 12 monthly folders by default.

## Configuration

Set these in the Compose `.env` file before starting the application:

- `BACKUP_CRON`: cron expression; default `0 2 1 * *`.
- `BACKUP_TIMEZONE`: IANA timezone; default `Asia/Kolkata`.
- `BACKUP_RETENTION_MONTHS`: completed monthly copies to retain; default `12`.

Rebuild and restart the API gateway after changing the Docker image or scheduler code:

```sh
docker compose up -d --build api-gateway
```

Check scheduler and backup logs:

```sh
docker compose logs api-gateway
docker compose exec api-gateway ls -lah /app/backups
```

Run the current month’s backup manually when needed:

```sh
docker compose exec api-gateway npm run backup:monthly
```

The command skips a month that already has a completed backup, so it does not overwrite that archive.

## Restore procedure

Restore only with approval from the database owner. Stop application writes or restore into a separate recovery database first. Copy the desired `.dump` archive from the month folder, then use PostgreSQL 16 `pg_restore` with the correct target database and credentials. For example:

```sh
pg_restore --host HOST --port 5432 --username USER --dbname TARGET_DATABASE --clean --if-exists DATABASE_ARCHIVE.dump
```

Validate the manifest checksum before restore. Confirm the recovered data and application behavior before directing users to the recovered database. A restore overwrites objects in its target database when `--clean` is used.

## Storage note

The named volume protects against accidental loss of a container, but it resides on the same Docker host as AeroHR. For protection against host or disk loss, copy completed month folders to an approved off-host or object-storage location and test recovery regularly.
