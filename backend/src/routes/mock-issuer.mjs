import { Router } from 'express';
import { getDb } from '../db/init.mjs';
import { calculateScore, getLevel } from '../services/scoring.mjs';
import crypto from 'crypto';

export const mockIssuerRoutes = Router();

// ══════════════════════════════════════════════════════════
// Mock Credential Issuers
// These simulate real-world issuers for hackathon demo
// ══════════════════════════════════════════════════════════

const MOCK_ISSUERS = {
  ewallet: {
    address: 'GDMOCK_EWALLET_ISSUER_000000000000000000000000000000',
    name: 'MockPay E-Wallet',
    type: 'ewallet',
    trust_level: 0.9,
  },
  employer: {
    address: 'GDMOCK_EMPLOYER_ISSUER_000000000000000000000000000000',
    name: 'MockCorp Employer',
    type: 'employer',
    trust_level: 0.85,
  },
  utility: {
    address: 'GDMOCK_UTILITY_ISSUER_0000000000000000000000000000000',
    name: 'MockPower Utilities',
    type: 'utility',
    trust_level: 0.8,
  },
};

// Ensure mock issuers exist in DB
function ensureMockIssuers() {
  const db = getDb();
  for (const [key, issuer] of Object.entries(MOCK_ISSUERS)) {
    const existing = db.prepare('SELECT * FROM issuers WHERE address = ?').get(issuer.address);
    if (!existing) {
      db.prepare(`
        INSERT INTO issuers (address, name, issuer_type, description, verified, trust_level)
        VALUES (?, ?, ?, ?, TRUE, ?)
      `).run(issuer.address, issuer.name, issuer.type, `Mock ${key} issuer for demo`, issuer.trust_level);
    }
  }
}

// ── Simulate E-Wallet credential ─────────────────────────
mockIssuerRoutes.post('/ewallet', (req, res) => {
  ensureMockIssuers();
  const { holder_address, months_active, avg_monthly_transactions } = req.body;

  if (!holder_address) {
    return res.status(400).json({ error: 'holder_address is required' });
  }

  const metadata = {
    provider: 'MockPay',
    months_active: months_active || 12,
    avg_monthly_transactions: avg_monthly_transactions || 45,
    last_activity: new Date().toISOString(),
    verification_method: 'api_integration',
  };

  issueCredentialInternal(res, {
    holder_address,
    issuer: MOCK_ISSUERS.ewallet,
    cred_type: 'payment_history',
    title: `${metadata.months_active} months active on MockPay`,
    description: `Verified ${metadata.avg_monthly_transactions} avg monthly transactions over ${metadata.months_active} months`,
    metadata,
  });
});

// ── Simulate Employment credential ───────────────────────
mockIssuerRoutes.post('/employer', (req, res) => {
  ensureMockIssuers();
  const { holder_address, company_name, position, months_employed } = req.body;

  if (!holder_address) {
    return res.status(400).json({ error: 'holder_address is required' });
  }

  const metadata = {
    company: company_name || 'MockCorp Technologies',
    position: position || 'Software Developer',
    months_employed: months_employed || 18,
    employment_type: 'full_time',
    verification_method: 'employer_api',
  };

  issueCredentialInternal(res, {
    holder_address,
    issuer: MOCK_ISSUERS.employer,
    cred_type: 'employment',
    title: `${metadata.position} at ${metadata.company}`,
    description: `Verified employment for ${metadata.months_employed} months`,
    metadata,
  });
});

// ── Simulate Utility Payment credential ──────────────────
mockIssuerRoutes.post('/utility', (req, res) => {
  ensureMockIssuers();
  const { holder_address, utility_type, months_paid, on_time_percentage } = req.body;

  if (!holder_address) {
    return res.status(400).json({ error: 'holder_address is required' });
  }

  const metadata = {
    provider: 'MockPower',
    utility_type: utility_type || 'electricity',
    months_paid: months_paid || 24,
    on_time_percentage: on_time_percentage || 95,
    verification_method: 'billing_api',
  };

  issueCredentialInternal(res, {
    holder_address,
    issuer: MOCK_ISSUERS.utility,
    cred_type: 'utility_payment',
    title: `${metadata.months_paid} months ${metadata.utility_type} payments`,
    description: `${metadata.on_time_percentage}% on-time payment rate`,
    metadata,
  });
});

// ── Get available mock issuers ───────────────────────────
mockIssuerRoutes.get('/issuers', (_req, res) => {
  res.json({
    issuers: Object.entries(MOCK_ISSUERS).map(([key, val]) => ({
      key,
      ...val,
    })),
  });
});

// ── Internal helper to issue credential ──────────────────
function issueCredentialInternal(res, { holder_address, issuer, cred_type, title, description, metadata }) {
  const db = getDb();

  // Verify holder exists
  const holder = db.prepare('SELECT * FROM identities WHERE address = ?').get(holder_address);
  if (!holder) {
    return res.status(404).json({ error: 'Holder not found. Register StellarID first.' });
  }

  const dataHash = crypto
    .createHash('sha256')
    .update(JSON.stringify({ holder_address, issuer: issuer.address, cred_type, metadata, ts: Date.now() }))
    .digest('hex');

  const result = db.prepare(`
    INSERT INTO credentials (holder_address, issuer_address, cred_type, title, description, data_hash, metadata, weight)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0)
  `).run(holder_address, issuer.address, cred_type, title, description, dataHash, JSON.stringify(metadata));

  // Recalculate score
  const credentials = db.prepare('SELECT * FROM credentials WHERE holder_address = ?').all(holder_address);
  const issuerTrust = {};
  db.prepare('SELECT address, trust_level FROM issuers').all().forEach(i => {
    issuerTrust[i.address] = i.trust_level;
  });

  const { score, level } = calculateScore(credentials, issuerTrust);

  db.prepare(
    'UPDATE identities SET score = ?, level = ?, credential_count = ?, updated_at = CURRENT_TIMESTAMP WHERE address = ?'
  ).run(score, level, credentials.filter(c => !c.revoked).length, holder_address);

  db.prepare(
    'INSERT INTO score_history (address, score, level, reason) VALUES (?, ?, ?, ?)'
  ).run(holder_address, score, level, `Mock credential: ${title}`);

  const credential = db.prepare('SELECT * FROM credentials WHERE id = ?').get(result.lastInsertRowid);

  res.status(201).json({
    message: `Mock ${cred_type} credential issued`,
    credential,
    updated_score: { score, level },
  });
}
