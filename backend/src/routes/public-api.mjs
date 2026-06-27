import { Router } from 'express';
import { getDb } from '../db/init.mjs';
import { checkEligibility } from '../services/scoring.mjs';

export const publicApiRoutes = Router();

// ══════════════════════════════════════════════════════════
// PUBLIC API — For dApp developers to integrate StellarID
// These endpoints are what makes StellarID a PROTOCOL
// ══════════════════════════════════════════════════════════

// ── Get credit score (the main endpoint dApps will call) ──
publicApiRoutes.get('/score/:address', (req, res) => {
  const db = getDb();
  const identity = db.prepare(
    'SELECT address, score, level, credential_count, created_at FROM identities WHERE address = ?'
  ).get(req.params.address);

  if (!identity) {
    return res.status(404).json({
      error: 'Identity not found',
      address: req.params.address,
      hint: 'This address has not registered a StellarID yet',
    });
  }

  res.json({
    address: identity.address,
    score: identity.score,
    level: identity.level,
    credential_count: identity.credential_count,
    registered_at: identity.created_at,
    max_score: 1000,
    protocol: 'StellarID',
    network: process.env.STELLAR_NETWORK || 'testnet',
  });
});

// ── Check eligibility (dApps use this before granting access) ──
publicApiRoutes.get('/eligible/:address', (req, res) => {
  const { min, required } = req.query;
  const db = getDb();

  const identity = db.prepare('SELECT * FROM identities WHERE address = ?').get(req.params.address);

  if (!identity) {
    return res.json({
      eligible: false,
      reason: 'Identity not found',
      address: req.params.address,
    });
  }

  const credentials = db.prepare(
    'SELECT * FROM credentials WHERE holder_address = ? AND revoked = FALSE'
  ).all(req.params.address);

  const requiredCredentials = required ? required.split(',') : [];

  const result = checkEligibility(identity.score, credentials, {
    minScore: parseInt(min) || 0,
    requiredCredentials,
  });

  res.json({
    ...result,
    address: req.params.address,
    level: identity.level,
    protocol: 'StellarID',
  });
});

// ── Get credentials for an address (public view) ─────────
publicApiRoutes.get('/credentials/:address', (req, res) => {
  const db = getDb();
  const credentials = db.prepare(`
    SELECT 
      c.id, c.cred_type, c.title, c.data_hash, c.issued_at, c.expires_at, c.revoked,
      i.name as issuer_name, i.issuer_type, i.verified as issuer_verified
    FROM credentials c
    LEFT JOIN issuers i ON c.issuer_address = i.address
    WHERE c.holder_address = ? AND c.revoked = FALSE
    ORDER BY c.issued_at DESC
  `).all(req.params.address);

  res.json({
    address: req.params.address,
    count: credentials.length,
    credentials,
    protocol: 'StellarID',
  });
});

// ── Verify a specific credential by data hash ────────────
publicApiRoutes.get('/verify/:hash', (req, res) => {
  const db = getDb();
  const credential = db.prepare(`
    SELECT 
      c.*, i.name as issuer_name, i.verified as issuer_verified
    FROM credentials c
    LEFT JOIN issuers i ON c.issuer_address = i.address
    WHERE c.data_hash = ?
  `).get(req.params.hash);

  if (!credential) {
    return res.status(404).json({ valid: false, error: 'Credential not found' });
  }

  const isExpired = credential.expires_at && new Date(credential.expires_at) < new Date();

  res.json({
    valid: !credential.revoked && !isExpired,
    status: credential.revoked ? 'revoked' : isExpired ? 'expired' : 'active',
    credential: {
      type: credential.cred_type,
      title: credential.title,
      issuer: credential.issuer_name,
      issuer_verified: credential.issuer_verified,
      issued_at: credential.issued_at,
      data_hash: credential.data_hash,
    },
    protocol: 'StellarID',
  });
});

// ── Protocol stats (for landing page) ────────────────────
publicApiRoutes.get('/stats', (_req, res) => {
  const db = getDb();

  const totalUsers = db.prepare('SELECT COUNT(*) as count FROM identities').get().count;
  const totalCredentials = db.prepare('SELECT COUNT(*) as count FROM credentials WHERE revoked = FALSE').get().count;
  const totalIssuers = db.prepare('SELECT COUNT(*) as count FROM issuers').get().count;
  const avgScore = db.prepare('SELECT AVG(score) as avg FROM identities').get().avg || 0;

  const levelDistribution = db.prepare(`
    SELECT level, COUNT(*) as count FROM identities GROUP BY level
  `).all();

  res.json({
    total_users: totalUsers,
    total_credentials: totalCredentials,
    total_issuers: totalIssuers,
    average_score: Math.round(avgScore),
    level_distribution: levelDistribution,
    protocol: 'StellarID',
    network: process.env.STELLAR_NETWORK || 'testnet',
  });
});
