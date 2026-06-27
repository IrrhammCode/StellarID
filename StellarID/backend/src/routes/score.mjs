import { Router } from 'express';
import { getDb } from '../db/init.mjs';
import { calculateScore, checkEligibility, WEIGHTS, LEVELS } from '../services/scoring.mjs';

export const scoreRoutes = Router();

// ── Get score for an address ─────────────────────────────
scoreRoutes.get('/:address', (req, res) => {
  const db = getDb();
  const identity = db.prepare('SELECT * FROM identities WHERE address = ?').get(req.params.address);

  if (!identity) {
    return res.status(404).json({ error: 'Identity not found' });
  }

  // Get full breakdown
  const credentials = db.prepare(
    'SELECT * FROM credentials WHERE holder_address = ?'
  ).all(req.params.address);

  const issuerTrust = {};
  const issuers = db.prepare('SELECT address, trust_level FROM issuers').all();
  issuers.forEach(i => { issuerTrust[i.address] = i.trust_level; });

  const { score, level, breakdown } = calculateScore(credentials, issuerTrust);

  res.json({
    address: req.params.address,
    score,
    level,
    credential_count: credentials.filter(c => !c.revoked).length,
    breakdown,
    max_score: 1000,
    next_level: getNextLevel(level),
  });
});

// ── Check eligibility ────────────────────────────────────
scoreRoutes.get('/:address/eligible', (req, res) => {
  const { minScore, required } = req.query;
  const db = getDb();

  const identity = db.prepare('SELECT * FROM identities WHERE address = ?').get(req.params.address);

  if (!identity) {
    return res.status(404).json({ error: 'Identity not found' });
  }

  const credentials = db.prepare(
    'SELECT * FROM credentials WHERE holder_address = ?'
  ).all(req.params.address);

  const requiredCredentials = required ? required.split(',') : [];

  const result = checkEligibility(identity.score, credentials, {
    minScore: parseInt(minScore) || 0,
    requiredCredentials,
  });

  res.json(result);
});

// ── Get scoring config (for frontend display) ────────────
scoreRoutes.get('/config/weights', (_req, res) => {
  res.json({ weights: WEIGHTS, levels: LEVELS });
});

function getNextLevel(currentLevel) {
  const order = ['Bronze', 'Silver', 'Gold', 'Diamond'];
  const idx = order.indexOf(currentLevel);
  if (idx >= order.length - 1) return null;
  const nextLevel = order[idx + 1];
  const threshold = LEVELS.find(l => l.name === nextLevel);
  return { name: nextLevel, min_score: threshold?.min };
}
