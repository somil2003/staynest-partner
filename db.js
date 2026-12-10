'use strict';
/* Turso / libSQL connection + schema.
   - Production (Render): set TURSO_DATABASE_URL (libsql://...) and TURSO_AUTH_TOKEN.
   - Local development: falls back to a local SQLite file (./data/local.db). */
const fs = require('fs');
const path = require('path');
const { createClient } = require('@libsql/client');

let url = process.env.TURSO_DATABASE_URL;
if (!url) {
  fs.mkdirSync(path.join(__dirname, 'data'), { recursive: true });
  url = 'file:' + path.join(__dirname, 'data', 'local.db');
}
const db = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN || undefined });
const isRemote = !url.startsWith('file:');

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     phone TEXT NOT NULL UNIQUE,
     email TEXT NOT NULL UNIQUE COLLATE NOCASE,
     pass_hash TEXT NOT NULL,
     is_demo INTEGER NOT NULL DEFAULT 0,
     kyc_status TEXT NOT NULL DEFAULT 'draft',
     submitted_at INTEGER,
     created_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS owner_data (
     user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
     json TEXT NOT NULL,
     updated_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS sessions (
     token_hash TEXT PRIMARY KEY,
     user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     expires_at INTEGER NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)`,
  `CREATE TABLE IF NOT EXISTS otps (
     kind TEXT NOT NULL,
     key TEXT NOT NULL,
     payload TEXT,
     otp_hash TEXT NOT NULL,
     expires_at INTEGER NOT NULL,
     tries INTEGER NOT NULL DEFAULT 0,
     created_at INTEGER NOT NULL,
     PRIMARY KEY (kind, key)
   )`,
  `CREATE TABLE IF NOT EXISTS files (
     id TEXT PRIMARY KEY,
     user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     name TEXT NOT NULL,
     mime TEXT NOT NULL,
     size INTEGER NOT NULL,
     data BLOB NOT NULL,
     created_at INTEGER NOT NULL
   )`,
  `CREATE INDEX IF NOT EXISTS idx_files_user ON files(user_id)`,
  `CREATE INDEX IF NOT EXISTS idx_users_status ON users(kyc_status)`,
];

async function init() {
  await db.batch(SCHEMA, 'write');
}
const q = (sql, args = []) => db.execute({ sql, args });
module.exports = { db, q, init, isRemote, url };
