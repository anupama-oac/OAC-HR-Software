const { Pool } = require('pg');

let pool;

function quoteIdentifier(value, name) {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(value || '')) {
    throw new Error(`Invalid LeedsWebapp ${name} configuration.`);
  }
  return `"${value}"`;
}

function getPool() {
  const required = ['LEEDS_DB_HOST', 'LEEDS_DB_NAME', 'LEEDS_DB_USER', 'LEEDS_DB_PASSWORD'];
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length) {
    throw new Error(`LeedsWebapp sync is not configured (${missing.join(', ')}).`);
  }

  if (!pool) {
    pool = new Pool({
      host: process.env.LEEDS_DB_HOST,
      port: Number(process.env.LEEDS_DB_PORT || 5432),
      database: process.env.LEEDS_DB_NAME,
      user: process.env.LEEDS_DB_USER,
      password: process.env.LEEDS_DB_PASSWORD,
      max: 2,
      connectionTimeoutMillis: 5000,
      ssl: process.env.LEEDS_DB_SSL === 'true'
        ? { rejectUnauthorized: process.env.LEEDS_DB_SSL_REJECT_UNAUTHORIZED !== 'false' }
        : undefined
    });
  }
  return pool;
}

/** Adds an employee to Leedswebapp once. New accounts retain Leeds' approval defaults. */
async function addEmployeeToLeedsWebapp(employee) {
  const email = String(employee.officialMailId || employee.email || '').trim();
  const personalEmail = String(employee.email || '').trim();
  const employeeNumber = String(employee.empNo || '').trim();

  if (!email || !employee.name || !employee.password) {
    throw new Error('Employee name, official email, and password are required for LeedsWebapp sync.');
  }

  const schema = quoteIdentifier(process.env.LEEDS_DB_SCHEMA || 'public', 'schema');
  // Sequelize pluralizes model name "user" to "users" unless tableName is overridden.
  const table = quoteIdentifier(process.env.LEEDS_DB_TABLE || 'users', 'table');
  const tableName = `${schema}.${table}`;
  const client = await getPool().connect();

  try {
    await client.query('BEGIN');
    // Serialize checks for the same employee to avoid duplicate rows when requests race.
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [employeeNumber || email.toLowerCase()]);

    const existing = await client.query(
      `SELECT "id", "email", "empNo" FROM ${tableName}
       WHERE ($1 <> '' AND "empNo" = $1) OR LOWER("email") = LOWER($2)
       ORDER BY "id" FOR UPDATE`,
      [employeeNumber, email]
    );

    if (existing.rows.length > 1) {
      throw new Error('LeedsWebapp has multiple accounts matching this employee. Resolve the duplicate before syncing.');
    }
    const designationName = String(employee.designationName || '').trim();
    const roleResult = designationName
      ? await client.query(
        `SELECT "id" FROM ${schema}."roles"
         WHERE LOWER(REGEXP_REPLACE("roleName", '[^a-zA-Z0-9]', '', 'g')) = LOWER(REGEXP_REPLACE($1, '[^a-zA-Z0-9]', '', 'g'))
         ORDER BY "id" LIMIT 1`,
        [designationName]
      )
      : await client.query(`SELECT "id" FROM ${schema}."roles" WHERE "power" = $1 ORDER BY "id" LIMIT 1`, ['SalesExecutive']);
    if (!roleResult.rows.length) {
      throw new Error(designationName
        ? `LeedsWebapp role for designation "${designationName}" was not found.`
        : 'LeedsWebapp SalesExecutive role was not found.');
    }
    const roleId = roleResult.rows[0].id;

    if (existing.rows.length === 1) {
      const match = existing.rows[0];
      const employeeNumberMatches = !employeeNumber || match.empNo === employeeNumber;
      const emailMatches = String(match.email || '').toLowerCase() === email.toLowerCase();
      if (!employeeNumberMatches || !emailMatches) {
        throw new Error('LeedsWebapp has an employee number or email conflict. Resolve it before syncing.');
      }
      const updated = await client.query(
        `UPDATE ${tableName}
         SET "roleId" = $1, "isActive" = TRUE, "status" = 'approved', "updatedAt" = NOW()
         WHERE "id" = $2 AND ("roleId" IS DISTINCT FROM $1 OR "isActive" IS DISTINCT FROM TRUE OR "status" IS DISTINCT FROM 'approved')`,
        [roleId, match.id]
      );
      await client.query('COMMIT');
      return { status: updated.rowCount ? 'updated' : 'already_exists' };
    }

    await client.query(
      `INSERT INTO ${tableName}
        ("email", "personalEmail", "password", "name", "empNo", "roleId", "isActive", "status", "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, $5, $6, TRUE, 'approved', NOW(), NOW())`,
      [email, personalEmail || null, employee.password, employee.name, employeeNumber || null, roleId]
    );
    await client.query('COMMIT');
    return { status: 'synced' };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

async function removeEmployeeFromLeedsWebapp(employee) {
  const email = String(employee.officialMailId || employee.email || '').trim();
  const employeeNumber = String(employee.empNo || '').trim();
  if (!email && !employeeNumber) {
    throw new Error('Employee email or employee number is required to remove the LeedsWebapp account.');
  }

  const schema = quoteIdentifier(process.env.LEEDS_DB_SCHEMA || 'public', 'schema');
  const table = quoteIdentifier(process.env.LEEDS_DB_TABLE || 'users', 'table');
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [employeeNumber || email.toLowerCase()]);
    const result = await client.query(
      `DELETE FROM ${schema}.${table}
       WHERE ($1 <> '' AND "empNo" = $1) OR ($2 <> '' AND LOWER("email") = LOWER($2))`,
      [employeeNumber, email]
    );
    await client.query('COMMIT');
    return { status: result.rowCount ? 'deleted' : 'not_found' };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

async function isEmployeeSyncedToLeedsWebapp(employee) {
  const email = String(employee.officialMailId || employee.email || '').trim();
  const employeeNumber = String(employee.empNo || '').trim();
  if (!email && !employeeNumber) return false;
  const schema = quoteIdentifier(process.env.LEEDS_DB_SCHEMA || 'public', 'schema');
  const table = quoteIdentifier(process.env.LEEDS_DB_TABLE || 'users', 'table');
  const result = await getPool().query(
    `SELECT 1 FROM ${schema}.${table}
     WHERE ($1 <> '' AND "empNo" = $1) OR ($2 <> '' AND LOWER("email") = LOWER($2)
       AND ($1 = '' OR "empNo" = $1))
     LIMIT 1`,
    [employeeNumber, email]
  );
  return result.rowCount > 0;
}

module.exports = { addEmployeeToLeedsWebapp, removeEmployeeFromLeedsWebapp, isEmployeeSyncedToLeedsWebapp };
