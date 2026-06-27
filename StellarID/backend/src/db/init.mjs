import Database from 'better-sqlite3';
import { mkdirSync } from 'fs';
import { dirname } from 'path';

const DB_PATH = process.env.DATABASE_PATH || './data/stellarid.db';

let db;

export function getDb() {
  if (!db) {
    mkdirSync(dirname(DB_PATH), { recursive: true });
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
  }
  return db;
}

export function initDatabase() {
  const database = getDb();

  database.exec(`
    -- ════════════════════════════════════════════
    -- User Identities
    -- ════════════════════════════════════════════
    CREATE TABLE IF NOT EXISTS identities (
      address TEXT PRIMARY KEY,
      display_name TEXT,
      score INTEGER DEFAULT 0,
      level TEXT DEFAULT 'Bronze',
      credential_count INTEGER DEFAULT 0,
      on_chain_registered BOOLEAN DEFAULT FALSE,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- ════════════════════════════════════════════
    -- Credentials (Soulbound Tokens)
    -- ════════════════════════════════════════════
    CREATE TABLE IF NOT EXISTS credentials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      on_chain_id INTEGER,
      holder_address TEXT NOT NULL,
      issuer_address TEXT NOT NULL,
      cred_type TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      data_hash TEXT NOT NULL,
      metadata TEXT, -- JSON string
      weight INTEGER DEFAULT 0,
      issued_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      expires_at DATETIME,
      revoked BOOLEAN DEFAULT FALSE,
      tx_hash TEXT, -- Stellar transaction hash
      FOREIGN KEY (holder_address) REFERENCES identities(address)
    );

    -- ════════════════════════════════════════════
    -- Registered Credential Issuers
    -- ════════════════════════════════════════════
    CREATE TABLE IF NOT EXISTS issuers (
      address TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      issuer_type TEXT NOT NULL,
      description TEXT,
      logo_url TEXT,
      verified BOOLEAN DEFAULT FALSE,
      trust_level REAL DEFAULT 0.5,
      credentials_issued INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- ════════════════════════════════════════════
    -- API Keys for dApp developers
    -- ════════════════════════════════════════════
    CREATE TABLE IF NOT EXISTS api_keys (
      key TEXT PRIMARY KEY,
      dapp_name TEXT NOT NULL,
      owner_address TEXT NOT NULL,
      description TEXT,
      active BOOLEAN DEFAULT TRUE,
      requests_today INTEGER DEFAULT 0,
      total_requests INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    -- ════════════════════════════════════════════
    -- Score History (for timeline visualization)
    -- ════════════════════════════════════════════
    CREATE TABLE IF NOT EXISTS score_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      address TEXT NOT NULL,
      score INTEGER NOT NULL,
      level TEXT NOT NULL,
      reason TEXT,
      recorded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (address) REFERENCES identities(address)
    );

    -- Indexes for performance
    CREATE INDEX IF NOT EXISTS idx_credentials_holder ON credentials(holder_address);
    CREATE INDEX IF NOT EXISTS idx_credentials_issuer ON credentials(issuer_address);
    CREATE INDEX IF NOT EXISTS idx_credentials_type ON credentials(cred_type);
    CREATE INDEX IF NOT EXISTS idx_score_history_address ON score_history(address);
  `);

  console.log('  ✅ Database initialized');
  return database;
}
