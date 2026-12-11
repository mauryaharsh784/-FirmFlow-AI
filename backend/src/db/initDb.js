const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const config = require('../config/env');

async function initDb() {
  const sqlPath = path.resolve(__dirname, '../../../database/Create_Tables.sql');
  const rawSql = fs.readFileSync(sqlPath, 'utf8');

  // Connect without specifying database first so CREATE DATABASE IF NOT EXISTS works
  const connection = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    multipleStatements: true,
    allowPublicKeyRetrieval: true,
  });

  try {
    console.log(`[DB Init] Executing schema DDL from ${sqlPath}...`);
    await connection.query(rawSql);
    console.log(`[DB Init] Database "${config.db.database}" schema initialized successfully.`);
  } finally {
    await connection.end();
  }
}

if (require.main === module) {
  initDb()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[DB Init Error]:', err.message);
      process.exit(1);
    });
}

module.exports = { initDb };
