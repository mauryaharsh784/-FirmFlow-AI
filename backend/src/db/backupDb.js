const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const config = require('../config/env');

const mysqldumpPath = 'C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\mysqldump.exe';
const backupDir = path.resolve(__dirname, '../../../backups');
fs.mkdirSync(backupDir, { recursive: true });

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const outPath = path.join(backupDir, `firmflow_ai_backup_${stamp}.sql`);

const args = [
  `-h${config.db.host}`,
  `-P${config.db.port}`,
  `-u${config.db.user}`,
  '--no-tablespaces',
  '--routines',
  '--triggers',
  '--single-transaction',
  config.db.database,
];

const dumpBuffer = execFileSync(mysqldumpPath, args, {
  env: { ...process.env, MYSQL_PWD: config.db.password },
  maxBuffer: 50 * 1024 * 1024,
});

fs.writeFileSync(outPath, dumpBuffer);
const stats = fs.statSync(outPath);
console.log(`BACKUP_CREATED: ${outPath}`);
console.log(`BACKUP_SIZE_BYTES: ${stats.size}`);
