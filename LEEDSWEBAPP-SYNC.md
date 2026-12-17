# LeedsWebapp employee sync setup

The employee onboarding form has an **Include this employee in LeedsWebapp** checkbox. When selected, AeroHR creates the employee normally, then attempts an idempotent insert into the configured LeedsWebapp PostgreSQL user table. If the user row already matches by employee number or email, no duplicate is inserted. The API response and UI report whether the sync succeeded; if it failed, edit the employee and select the checkbox again to retry.

New LeedsWebapp accounts use a role matched by AeroHR's `designationName` against Leeds `roles.roleName` (ignoring spaces and punctuation); if no designation name is available, they use the role whose `power` is `SalesExecutive`. Synced accounts are created active and approved. When AeroHR's position or promotion endpoints change a designation, the sync updates an existing Leeds account's `roleId`, activates it, and sets its status to `approved`; it does not recreate accounts removed through the edit checkbox. In the edit form, the checkbox reflects whether a matching Leeds account exists. Clearing it deletes that account from the Leeds `users` table. Sync fails if the selected role is missing. AeroHR maps its official email (`UserPosition.officialMailId`) to Leeds `email`, AeroHR's personal email to Leeds `personalEmail`, and carries over the bcrypt password hash, name, and employee number. The hash is never sent as plaintext by the sync code.

## Configure AeroHR

Set these in the deployment `.env` used by the root Docker Compose project. Never commit the actual credentials.

```dotenv
LEEDS_DB_HOST=postgres-auth
LEEDS_DB_PORT=5432
LEEDS_DB_NAME=leeds_payment_auth_db
LEEDS_DB_USER=your_leeds_database_user
LEEDS_DB_PASSWORD=your_leeds_database_password
LEEDS_DB_SCHEMA=public
LEEDS_DB_TABLE=users
LEEDS_DB_SSL=false
OAC_DOCKER_NETWORK=oac-network
```

For SSO, set `LEEDS_SSO_REDEEM_SECRET` to the same randomly generated value (at least 32 characters) in `OAC-HR-Software/Backend/auth-service/.env` and `Leeds_Webapp/Backend/auth-service/.env`. The Leeds auth service also needs `AEROHR_SSO_REDEEM_URL` pointing to AeroHR's reachable `/api/auth/sso/redeem` endpoint, and `FRONT_END` must be the Leeds frontend URL. The local Compose default targets the development API; set `AEROHR_SSO_REDEEM_URL` in `Leeds_Webapp/.env` to AeroHR's production API endpoint when deploying. Keep the shared secret private.

Clicking the AeroHR LeedsWebapp menu item creates a 60-second, one-use code. Leeds redeems it directly with AeroHR, matches both employee number and official email, and signs the user in only if their Leeds account is active and approved. Leeds stores its own access and refresh tokens. The code is stored hashed in AeroHR's `sso_tickets` table and cannot be redeemed twice.

`users` is the default table name Sequelize derives from `sequelize.define('user', ...)`. Set `LEEDS_DB_TABLE` if the Leeds model overrides `tableName`. The integration expects the model's standard PostgreSQL column names: `email`, `personalEmail`, `password`, `name`, `empNo`, `roleId`, `isActive`, `status`, `createdAt`, and `updatedAt`. The `roles` table must include the `id` and `power` columns.

## Connect the Compose projects

The provided Leedswebapp Compose snippet does not publish the Postgres port and does not show a shared network. The hostname `postgres-auth` only resolves from containers attached to the same Docker network. AeroHR names its network using `OAC_DOCKER_NETWORK` (default `oac-network`). Attach the Leeds `postgres-auth` service to that existing network in its Compose file:

```yaml
services:
  postgres-auth:
    networks:
      - leeds-internal
      - aerohr-shared

networks:
  leeds-internal:
  aerohr-shared:
    external: true
    name: ${OAC_DOCKER_NETWORK:-oac-network}
```

Keep the Leeds service's existing network entries and add the shared one. Ensure AeroHR is started first so its named network exists, or create the network before starting either Compose project. The Leeds application may remain on its private network; only its Postgres service needs the shared network for this integration.

## Operational behavior

- Leaving the checkbox clear does not attempt a Leeds connection.
- A Leeds connection/configuration error does not roll back the AeroHR employee; the UI reports the sync failure.
- If a matching Leeds account already exists, the integration leaves it unchanged and reports that result.
- New accounts remain pending approval and inactive; this sync does not approve or enable them.
- Database connectivity has not been verified from this development workspace. Complete the environment and shared-network configuration in the deployment before using the checkbox.
