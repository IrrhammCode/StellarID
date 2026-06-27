// ══════════════════════════════════════════════════
// StellarID — Score Calculation Engine
// ══════════════════════════════════════════════════

// Credential type weights
const WEIGHTS = {
  kyc_basic:           50,   // Email + phone verification
  payment_history:     150,  // E-wallet transaction history
  employment:          150,  // Employment verification
  utility_payment:     100,  // Utility bill payment record
  financial_activity:  150,  // Savings/investment activity
  education:           50,   // Education certificates
  social_vouch:        50,   // Vouched by trusted users
};

// Level thresholds
const LEVELS = [
  { name: 'Diamond', min: 750 },
  { name: 'Gold',    min: 500 },
  { name: 'Silver',  min: 250 },
  { name: 'Bronze',  min: 0 },
];

/**
 * Calculate freshness multiplier based on credential age
 * - < 6 months: 1.0 (full value)
 * - < 12 months: 0.8
 * - > 12 months: 0.5
 */
function getFreshnessMultiplier(issuedAt) {
  const now = Date.now();
  const issued = new Date(issuedAt).getTime();
  const monthsOld = (now - issued) / (1000 * 60 * 60 * 24 * 30);

  if (monthsOld < 6) return 1.0;
  if (monthsOld < 12) return 0.8;
  return 0.5;
}

/**
 * Determine level from score
 */
export function getLevel(score) {
  for (const level of LEVELS) {
    if (score >= level.min) return level.name;
  }
  return 'Bronze';
}

/**
 * Calculate composite credit score for a user
 * @param {Array} credentials - Array of credential objects
 * @param {Object} issuerTrustLevels - Map of issuer address → trust level (0-1)
 * @returns {{ score, level, breakdown }}
 */
export function calculateScore(credentials, issuerTrustLevels = {}) {
  if (!credentials || credentials.length === 0) {
    return { score: 0, level: 'Bronze', breakdown: [] };
  }

  const breakdown = [];
  let totalScore = 0;

  for (const cred of credentials) {
    // Skip revoked or expired credentials
    if (cred.revoked) continue;
    if (cred.expires_at && new Date(cred.expires_at) < new Date()) continue;

    const baseWeight = WEIGHTS[cred.cred_type] || 50;
    const freshness = getFreshnessMultiplier(cred.issued_at);
    const trustLevel = issuerTrustLevels[cred.issuer_address] || 0.5;

    const points = Math.round(baseWeight * freshness * trustLevel);
    totalScore += points;

    breakdown.push({
      credential_id: cred.id,
      type: cred.cred_type,
      title: cred.title,
      base_weight: baseWeight,
      freshness_multiplier: freshness,
      issuer_trust: trustLevel,
      final_points: points,
    });
  }

  // Cap at 1000
  const score = Math.min(totalScore, 1000);
  const level = getLevel(score);

  return { score, level, breakdown };
}

/**
 * Check if a user is eligible based on minimum score and required credentials
 */
export function checkEligibility(score, credentials, { minScore = 0, requiredCredentials = [] } = {}) {
  const eligible = score >= minScore;
  const credTypes = credentials
    .filter(c => !c.revoked)
    .map(c => c.cred_type);

  const missingCredentials = requiredCredentials.filter(
    req => !credTypes.includes(req)
  );

  return {
    eligible: eligible && missingCredentials.length === 0,
    score,
    minScore,
    missingCredentials,
  };
}

export { WEIGHTS, LEVELS };
