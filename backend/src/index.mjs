import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { initDatabase } from './db/init.mjs';
import { identityRoutes } from './routes/identity.mjs';
import { credentialRoutes } from './routes/credentials.mjs';
import { scoreRoutes } from './routes/score.mjs';
import { mockIssuerRoutes } from './routes/mock-issuer.mjs';
import { publicApiRoutes } from './routes/public-api.mjs';

const app = express();
const PORT = process.env.PORT || 3001;

// ── Middleware ────────────────────────────────────────────
app.use(cors({ origin: process.env.CORS_ORIGIN || 'http://localhost:3000' }));
app.use(express.json());

// ── Request logging ──────────────────────────────────────
app.use((req, _res, next) => {
  console.log(`  ${req.method} ${req.path}`);
  next();
});

// ── Health check ─────────────────────────────────────────
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'StellarID API',
    version: '0.1.0',
    network: process.env.STELLAR_NETWORK || 'testnet',
    timestamp: new Date().toISOString(),
  });
});

// ── API Routes ───────────────────────────────────────────
app.use('/api/identity', identityRoutes);
app.use('/api/credentials', credentialRoutes);
app.use('/api/score', scoreRoutes);
app.use('/api/mock', mockIssuerRoutes);
app.use('/api/v1', publicApiRoutes);

// ── 404 handler ──────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// ── Error handler ────────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error('❌ Server error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// ── Start server ─────────────────────────────────────────
async function start() {
  // Initialize database
  initDatabase();

  app.listen(PORT, () => {
    console.log(`\n⭐ ═══════════════════════════════════════════`);
    console.log(`   StellarID API Server`);
    console.log(`   ═══════════════════════════════════════════`);
    console.log(`   🌐 http://localhost:${PORT}`);
    console.log(`   📡 Network: ${process.env.STELLAR_NETWORK || 'testnet'}`);
    console.log(`   📋 Health:  http://localhost:${PORT}/api/health`);
    console.log(`   ═══════════════════════════════════════════\n`);
  });
}

start().catch(console.error);
