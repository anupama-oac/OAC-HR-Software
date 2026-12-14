const cron = require('node-cron');
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const BACKUP_DIR = path.resolve(process.env.BACKUP_DIR || path.join(__dirname, '..', 'backups'));
const BACKUP_TIMEZONE = process.env.BACKUP_TIMEZONE || 'Asia/Kolkata';
const RETENTION_MONTHS = Math.max(1, Number.parseInt(process.env.BACKUP_RETENTION_MONTHS || '12', 10));
const SERVICES = [
  { name: 'auth-service', database: process.env.AUTH_DB_NAME || 'oac_auth_db' },
  { name: 'leave-service', database: process.env.LEAVE_DB_NAME || 'oac_leave_db' },
  { name: 'expense-service', database: process.env.EXPENSE_DB_NAME || 'oac_expense_db' },
  { name: 'payroll-service', database: process.env.PAYROLL_DB_NAME || 'oac_payroll_db' }
];

let backupInProgress = false;

function currentMonth(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: BACKUP_TIMEZONE,
    year: 'numeric',
    month: '2-digit'
  }).formatToParts(date);
  const year = parts.find(part => part.type === 'year').value;
  const month = parts.find(part => part.type === 'month').value;
  return `${year}-${month}`;
}

function dumpDatabase(database, destination) {
  return new Promise((resolve, reject) => {
    const args = [
      '--host', process.env.DB_HOST || 'localhost',
      '--port', process.env.DB_PORT || '5432',
      '--username', process.env.DB_USER || '',
      '--dbname', database,
      '--format', 'custom',
      '--compress', '6',
      '--no-password',
      '--file', destination
    ];
    const child = spawn('pg_dump', args, {
      env: { ...process.env, PGPASSWORD: process.env.DB_PASSWORD || '' },
      stdio: ['ignore', 'ignore', 'pipe']
    });
    let stderr = '';
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.on('error', reject);
    child.on('close', code => {
      if (code === 0) resolve();
      else reject(new Error(`pg_dump failed for ${database} (exit ${code}): ${stderr.trim()}`));
    });
  });
}

function getFileIntegrity(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('data', chunk => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve({
      sizeBytes: fs.statSync(filePath).size,
      sha256: hash.digest('hex')
    }));
  });
}

async function performBackup() {
  if (backupInProgress) {
    console.warn('Monthly backup skipped because another backup is still running.');
    return false;
  }

  backupInProgress = true;
  const month = currentMonth();
  const finalDir = path.join(BACKUP_DIR, month);
  const stagingDir = path.join(BACKUP_DIR, `.${month}.${process.pid}.${Date.now()}.partial`);

  try {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    if (fs.existsSync(finalDir)) {
      console.warn(`Backup for ${month} already exists; leaving it unchanged.`);
      return false;
    }
    fs.mkdirSync(stagingDir, { recursive: false });
    console.log(`[${new Date().toISOString()}] Starting monthly database backup for ${month}.`);

    const manifest = {
      application: 'AeroHR',
      backupMonth: month,
      createdAt: new Date().toISOString(),
      format: 'PostgreSQL custom archive (pg_dump -Fc)',
      databases: []
    };

    for (const service of SERVICES) {
      const fileName = `${service.name}_${service.database}.dump`;
      const filePath = path.join(stagingDir, fileName);
      console.log(`Backing up ${service.name} (${service.database}).`);
      await dumpDatabase(service.database, filePath);
      const integrity = await getFileIntegrity(filePath);
      manifest.databases.push({
        service: service.name,
        database: service.database,
        file: fileName,
        ...integrity
      });
    }

    fs.writeFileSync(path.join(stagingDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, { flag: 'wx' });
    fs.renameSync(stagingDir, finalDir);
    try {
      pruneOldBackups(month);
    } catch (cleanupError) {
      console.error('Backup completed, but expired backup cleanup failed:', cleanupError);
    }
    console.log(`Monthly backup completed: ${finalDir}`);
    return true;
  } catch (error) {
    fs.rmSync(stagingDir, { recursive: true, force: true });
    console.error(`Monthly backup failed for ${month}:`, error);
    throw error;
  } finally {
    backupInProgress = false;
  }
}

function pruneOldBackups(current) {
  const cutoff = new Date(`${current}-01T00:00:00Z`);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - RETENTION_MONTHS + 1);
  const cutoffMonth = `${cutoff.getUTCFullYear()}-${String(cutoff.getUTCMonth() + 1).padStart(2, '0')}`;

  for (const entry of fs.readdirSync(BACKUP_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/^\d{4}-\d{2}$/.test(entry.name) || entry.name >= cutoffMonth) continue;
    fs.rmSync(path.join(BACKUP_DIR, entry.name), { recursive: true, force: true });
    console.log(`Removed expired monthly backup ${entry.name}.`);
  }
}

function initScheduler() {
  const expression = process.env.BACKUP_CRON || '0 2 1 * *';
  if (!cron.validate(expression)) throw new Error(`Invalid BACKUP_CRON expression: ${expression}`);
  console.log(`Monthly backup scheduler enabled (${expression}, ${BACKUP_TIMEZONE}); retaining ${RETENTION_MONTHS} months.`);
  return cron.schedule(expression, () => {
    performBackup().catch(() => {});
  }, { timezone: BACKUP_TIMEZONE });
}

module.exports = { initScheduler, performBackup };
