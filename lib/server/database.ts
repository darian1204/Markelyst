import "server-only";

import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

const databasePath = resolve(process.env.SQLITE_DB_PATH ?? ".data/listamercado.sqlite");

declare global {
  var listaMercadoDatabase: Database.Database | undefined;
}

function createDatabase() {
  mkdirSync(dirname(databasePath), { recursive: true });
  const database = new Database(databasePath);
  database.pragma("foreign_keys = ON");
  database.pragma("journal_mode = WAL");
  database.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      display_name TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT
    );

    CREATE TABLE IF NOT EXISTS households (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      access_code TEXT NOT NULL UNIQUE,
      owner_id TEXT NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS household_members (
      household_id TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('owner', 'member')),
      created_at TEXT NOT NULL,
      PRIMARY KEY (household_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS shopping_lists (
      id TEXT PRIMARY KEY,
      household_id TEXT NOT NULL REFERENCES households(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('active', 'completed')),
      note TEXT,
      created_by TEXT NOT NULL REFERENCES users(id),
      completed_by TEXT REFERENCES users(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS shopping_items (
      id TEXT PRIMARY KEY,
      shopping_list_id TEXT NOT NULL REFERENCES shopping_lists(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      quantity TEXT,
      unit TEXT NOT NULL,
      category TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      is_purchased INTEGER NOT NULL DEFAULT 0 CHECK (is_purchased IN (0, 1)),
      added_by TEXT NOT NULL REFERENCES users(id),
      purchased_by TEXT REFERENCES users(id),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      purchased_at TEXT
    );

    CREATE UNIQUE INDEX IF NOT EXISTS one_active_list_per_household
      ON shopping_lists(household_id) WHERE status = 'active';
    CREATE INDEX IF NOT EXISTS shopping_lists_household_status
      ON shopping_lists(household_id, status, completed_at);
    CREATE INDEX IF NOT EXISTS shopping_items_list_created
      ON shopping_items(shopping_list_id, is_purchased, created_at);
    CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
  `);
  migrateSessionsToPermanent(database);
  return database;
}

function migrateSessionsToPermanent(database: Database.Database) {
  const expiresColumn = database.prepare("PRAGMA table_info(sessions)").all().find((column) => (column as { name: string }).name === "expires_at") as { notnull: number } | undefined;
  if (!expiresColumn?.notnull) return;
  const migrate = database.transaction(() => {
    database.exec("DROP INDEX IF EXISTS sessions_expiry");
    database.exec(`
      ALTER TABLE sessions RENAME TO sessions_legacy;
      CREATE TABLE sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at TEXT
      );
      INSERT INTO sessions (token_hash, user_id, expires_at)
        SELECT token_hash, user_id, NULL FROM sessions_legacy;
      DROP TABLE sessions_legacy;
      CREATE INDEX sessions_expiry ON sessions(expires_at);
    `);
  });
  migrate();
}

export function getDatabase() {
  if (!globalThis.listaMercadoDatabase) globalThis.listaMercadoDatabase = createDatabase();
  cleanupExpiredData(globalThis.listaMercadoDatabase);
  return globalThis.listaMercadoDatabase;
}

export function cleanupExpiredData(database = getDatabaseWithoutCleanup()) {
  database.prepare("DELETE FROM sessions WHERE expires_at IS NOT NULL AND expires_at <= ?").run(new Date().toISOString());
  database.prepare(`
    DELETE FROM shopping_lists
    WHERE julianday(COALESCE(completed_at, created_at)) < julianday('now', '-30 days')
  `).run();
}

function getDatabaseWithoutCleanup() {
  if (!globalThis.listaMercadoDatabase) globalThis.listaMercadoDatabase = createDatabase();
  return globalThis.listaMercadoDatabase;
}
