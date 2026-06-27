import { Router } from 'express';
import { getDb } from '../db/init.mjs';
import { calculateScore, getLevel } from '../services/scoring.mjs';
import { v4 as uuidv4 } from 'uuid';

export const identityRoutes = Router();

// ── Register new StellarID ───────────────────────────────
identityRoutes.post('/register', (req, res) => {
  const { address, display_name } = req.body;

  if (!address) {
    return res.status(400).json({ error: 'Stellar address is required' });
  }

  const db = getDb();
  const existing = db.prepare('SELECT * FROM identities WHERE address = ?').get(address);

  if (existing) {
    return res.status(409).json({ error: 'Identity already registered', identity: existing });
  }

  db.prepare(`
    INSERT INTO identities (address, display_name, score, level)
    VALUES (?, ?, 0, 'Bronze')
  `).run(address, display_name || null);

  // Record initial score
  db.prepare(`
    INSERT INTO score_history (address, score, level, reason)
    VALUES (?, 0, 'Bronze', 'Identity registered')
  `).run(address);

  const identity = db.prepare('SELECT * FROM identities WHERE address = ?').get(address);

  res.status(201).json({
    message: 'StellarID created successfully',
    identity,
  });
});

// ── Get identity by address ──────────────────────────────
identityRoutes.get('/:address', (req, res) => {
  const db = getDb();
  const identity = db.prepare('SELECT * FROM identities WHERE address = ?').get(req.params.address);

  if (!identity) {
    return res.status(404).json({ error: 'Identity not found' });
  }

  // Get credentials
  const credentials = db.prepare(
    'SELECT * FROM credentials WHERE holder_address = ? ORDER BY issued_at DESC'
  ).all(req.params.address);

  // Get score history
  const history = db.prepare(
    'SELECT * FROM score_history WHERE address = ? ORDER BY recorded_at DESC LIMIT 20'
  ).all(req.params.address);

  res.json({
    identity,
    credentials,
    score_history: history,
  });
});

// ── Update display name ──────────────────────────────────
identityRoutes.patch('/:address', (req, res) => {
  const { display_name } = req.body;
  const db = getDb();

  const result = db.prepare(
    'UPDATE identities SET display_name = ?, updated_at = CURRENT_TIMESTAMP WHERE address = ?'
  ).run(display_name, req.params.address);

  if (result.changes === 0) {
    return res.status(404).json({ error: 'Identity not found' });
  }

  const identity = db.prepare('SELECT * FROM identities WHERE address = ?').get(req.params.address);
  res.json({ identity });
});
