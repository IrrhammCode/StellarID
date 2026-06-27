import { Router } from 'express';
import { getDb } from '../db/init.mjs';
import { calculateScore, getLevel } from '../services/scoring.mjs';
import crypto from 'crypto';

export const credentialRoutes = Router();

// ── Issue a new credential ───────────────────────────────
credentialRoutes.post('/issue', (req, res) => {
  const { holder_address, issuer_address, cred_type, title, description, metadata } = req.body;

  if (!holder_address || !issuer_address || !cred_type || !title) {
    return res.status(400).json({
      error: 'Missing required fields: holder_address, issuer_address, cred_type, title',
    });
  }

  const db = getDb();

  // Verify holder exists
  const holder = db.prepare('SELECT * FROM identities WHERE address = ?').get(holder_address);
  if (!holder) {
    return res.status(404).json({ error: 'Holder identity not found. Register first.' });
  }

  // Create data hash from credential content
  const dataHash = crypto
    .createHash('sha256')
    .update(JSON.stringify({ holder_address, issuer_address, cred_type, title, metadata, timestamp: Date.now() }))
    .digest('hex');

  // Insert credential
  const result = db.prepare(`
    INSERT INTO credentials (holder_address, issuer_address, cred_type, title, description, data_hash, metadata, weight)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    holder_address,
    issuer_address,
    cred_type,
    title,
    description || null,
    dataHash,
    metadata ? JSON.stringify(metadata) : null,
    0 // Weight will be calculated by scoring engine
  );

  // Recalculate score
  const credentials = db.prepare(
    'SELECT * FROM credentials WHERE holder_address = ?'
  ).all(holder_address);

  const issuerTrust = {};
  const issuers = db.prepare('SELECT address, trust_level FROM issuers').all();
  issuers.forEach(i => { issuerTrust[i.address] = i.trust_level; });

  const { score, level } = calculateScore(credentials, issuerTrust);

  // Update identity score
  db.prepare(
    'UPDATE identities SET score = ?, level = ?, credential_count = ?, updated_at = CURRENT_TIMESTAMP WHERE address = ?'
  ).run(score, level, credentials.filter(c => !c.revoked).length, holder_address);

  // Record score change
  db.prepare(
    'INSERT INTO score_history (address, score, level, reason) VALUES (?, ?, ?, ?)'
  ).run(holder_address, score, level, `Credential issued: ${title}`);

  // Update issuer stats
  db.prepare(
    'UPDATE issuers SET credentials_issued = credentials_issued + 1 WHERE address = ?'
  ).run(issuer_address);

  const credential = db.prepare('SELECT * FROM credentials WHERE id = ?').get(result.lastInsertRowid);

  res.status(201).json({
    message: 'Credential issued successfully',
    credential,
    updated_score: { score, level },
  });
});

// ── Get all credentials for a user ───────────────────────
credentialRoutes.get('/:address', (req, res) => {
  const db = getDb();
  const credentials = db.prepare(
    'SELECT * FROM credentials WHERE holder_address = ? ORDER BY issued_at DESC'
  ).all(req.params.address);

  res.json({ address: req.params.address, count: credentials.length, credentials });
});

// ── Verify a specific credential ─────────────────────────
credentialRoutes.get('/verify/:id', (req, res) => {
  const db = getDb();
  const credential = db.prepare('SELECT * FROM credentials WHERE id = ?').get(req.params.id);

  if (!credential) {
    return res.status(404).json({ error: 'Credential not found' });
  }

  const isExpired = credential.expires_at && new Date(credential.expires_at) < new Date();

  res.json({
    valid: !credential.revoked && !isExpired,
    credential,
    status: credential.revoked ? 'revoked' : isExpired ? 'expired' : 'active',
  });
});

// ── Revoke a credential ──────────────────────────────────
credentialRoutes.post('/revoke/:id', (req, res) => {
  const { issuer_address } = req.body;
  const db = getDb();

  const credential = db.prepare('SELECT * FROM credentials WHERE id = ?').get(req.params.id);

  if (!credential) {
    return res.status(404).json({ error: 'Credential not found' });
  }

  if (credential.issuer_address !== issuer_address) {
    return res.status(403).json({ error: 'Only the issuer can revoke this credential' });
  }

  db.prepare('UPDATE credentials SET revoked = TRUE WHERE id = ?').run(req.params.id);

  // Recalculate score
  const credentials = db.prepare(
    'SELECT * FROM credentials WHERE holder_address = ?'
  ).all(credential.holder_address);

  const issuerTrust = {};
  const issuers = db.prepare('SELECT address, trust_level FROM issuers').all();
  issuers.forEach(i => { issuerTrust[i.address] = i.trust_level; });

  const { score, level } = calculateScore(credentials, issuerTrust);

  db.prepare(
    'UPDATE identities SET score = ?, level = ?, credential_count = ?, updated_at = CURRENT_TIMESTAMP WHERE address = ?'
  ).run(score, level, credentials.filter(c => !c.revoked).length, credential.holder_address);

  db.prepare(
    'INSERT INTO score_history (address, score, level, reason) VALUES (?, ?, ?, ?)'
  ).run(credential.holder_address, score, level, `Credential revoked: ${credential.title}`);

  res.json({ message: 'Credential revoked', updated_score: { score, level } });
});
