# ⭐ StellarID — Technical Architecture Document

## 1. System Overview

StellarID operates as a **3-layer protocol**:

```
┌─────────────────────────────────────────────────────────────┐
│  LAYER 3: APPLICATION LAYER                                  │
│  ┌─────────────┐  ┌──────────────┐  ┌───────────────────┐   │
│  │ Web Frontend │  │ Issuer Portal│  │ Developer Docs    │   │
│  │ (Next.js)    │  │ (Next.js)    │  │ (Next.js)         │   │
│  └──────┬───────┘  └──────┬───────┘  └───────────────────┘   │
└─────────┼──────────────────┼─────────────────────────────────┘
          │                  │
┌─────────▼──────────────────▼─────────────────────────────────┐
│  LAYER 2: SERVICE LAYER                                       │
│  ┌────────────────────────────────────────────────────────┐   │
│  │                  Backend API (Node.js)                  │   │
│  │                                                        │   │
│  │  ┌──────────┐  ┌──────────────┐  ┌──────────────────┐ │   │
│  │  │ Auth     │  │ Credential   │  │ Stellar Bridge   │ │   │
│  │  │ Module   │  │ Manager      │  │ (Soroban Client) │ │   │
│  │  └──────────┘  └──────────────┘  └──────────────────┘ │   │
│  │                                                        │   │
│  │  ┌──────────┐  ┌──────────────┐  ┌──────────────────┐ │   │
│  │  │ Score    │  │ Mock Issuer  │  │ SDK Generator    │ │   │
│  │  │ Engine   │  │ Simulator    │  │ & API Docs       │ │   │
│  │  └──────────┘  └──────────────┘  └──────────────────┘ │   │
│  └────────────────────────────────────────────────────────┘   │
└──────────────────────────┬───────────────────────────────────┘
                           │
┌──────────────────────────▼───────────────────────────────────┐
│  LAYER 1: PROTOCOL LAYER (Stellar Blockchain)                 │
│  ┌────────────────────────────────────────────────────────┐   │
│  │              SOROBAN SMART CONTRACTS                    │   │
│  │                                                        │   │
│  │  ┌──────────────┐                                      │   │
│  │  │ Registry     │  Manages user identities              │   │
│  │  │ Contract     │  ├─ register(address, metadata)       │   │
│  │  │              │  ├─ get_identity(address) → Identity  │   │
│  │  │              │  └─ update_metadata(address, data)    │   │
│  │  └──────────────┘                                      │   │
│  │                                                        │   │
│  │  ┌──────────────┐                                      │   │
│  │  │ Credential   │  Issues & verifies credentials        │   │
│  │  │ Contract     │  ├─ issue(user, type, hash, issuer)   │   │
│  │  │              │  ├─ verify(credential_id) → bool      │   │
│  │  │              │  ├─ revoke(credential_id, issuer)     │   │
│  │  │              │  └─ get_all(user) → Vec<Credential>   │   │
│  │  └──────────────┘                                      │   │
│  │                                                        │   │
│  │  ┌──────────────┐                                      │   │
│  │  │ Scoring      │  Calculates reputation scores         │   │
│  │  │ Contract     │  ├─ calculate(user) → u32             │   │
│  │  │              │  ├─ check_eligible(user, min) → bool  │   │
│  │  │              │  └─ get_breakdown(user) → Details     │   │
│  │  └──────────────┘                                      │   │
│  └────────────────────────────────────────────────────────┘   │
│                                                               │
│                    Stellar Testnet                             │
└───────────────────────────────────────────────────────────────┘
```

---

## 2. Smart Contract Design (Soroban / Rust)

### 2.1 Data Structures

```rust
// User Identity
#[contracttype]
pub struct Identity {
    pub address: Address,          // Stellar public key
    pub created_at: u64,           // Timestamp
    pub credential_count: u32,     // Total credentials issued
    pub score: u32,                // Composite score (0-1000)
    pub level: Level,              // Bronze/Silver/Gold/Diamond
    pub metadata_hash: BytesN<32>, // Hash of off-chain metadata
}

// Credential (Soulbound - non-transferable)
#[contracttype]
pub struct Credential {
    pub id: u64,
    pub holder: Address,           // User who owns this
    pub issuer: Address,           // Who issued it
    pub cred_type: CredentialType, // Type of credential
    pub data_hash: BytesN<32>,     // Hash of credential data
    pub issued_at: u64,
    pub expires_at: Option<u64>,   // Optional expiry
    pub revoked: bool,
    pub weight: u32,               // Score weight (points)
}

// Credential Types
#[contracttype]
pub enum CredentialType {
    KycBasic,           // Email + phone verification      (+50)
    PaymentHistory,     // E-wallet transaction history    (+100-200)
    Employment,         // Employment verification         (+150)
    UtilityPayment,     // Utility bill payment history    (+100)
    FinancialActivity,  // Savings/investment activity      (+150)
    Education,          // Education certificates           (+50)
    SocialVouch,        // Vouched by trusted users         (+50)
}

// Reputation Level
#[contracttype]
pub enum Level {
    Bronze,    // 0-249
    Silver,    // 250-499
    Gold,      // 500-749
    Diamond,   // 750-1000
}
```

### 2.2 Score Calculation Algorithm

```
Score = Σ (credential_weight × freshness_multiplier × issuer_trust_level)

Where:
- credential_weight: base points per credential type (see table above)
- freshness_multiplier: 1.0 if < 6 months, 0.8 if < 12 months, 0.5 if older
- issuer_trust_level: 1.0 for verified issuers, 0.5 for unverified

Max Score = 1000 (capped)
```

---

## 3. Backend API Design

### 3.1 REST API Endpoints

```
Authentication:
  POST   /api/auth/connect          # Connect Stellar wallet
  GET    /api/auth/me               # Get current user

Identity:
  POST   /api/identity/register     # Register new StellarID
  GET    /api/identity/:address     # Get identity by address
  GET    /api/identity/:address/score   # Get credit score

Credentials:
  POST   /api/credentials/issue     # Issue credential (issuer only)
  GET    /api/credentials/:address  # Get all credentials for user
  GET    /api/credentials/verify/:id # Verify a specific credential
  POST   /api/credentials/revoke/:id # Revoke credential (issuer only)

Mock Issuers (Demo):
  POST   /api/mock/ewallet         # Simulate e-wallet credential
  POST   /api/mock/employer        # Simulate employment credential
  POST   /api/mock/utility         # Simulate utility payment credential

Public API (for dApp developers):
  GET    /api/v1/score/:address              # Get score (public)
  GET    /api/v1/eligible/:address?min=500   # Check eligibility (public)
  GET    /api/v1/credentials/:address        # Get credentials (public)
```

### 3.2 SDK Interface

```javascript
// @stellarid/sdk - npm package for Stellar dApp developers

class StellarID {
  constructor({ network, apiUrl })

  // Core methods
  async getScore(address)           // → { score, level, credentialCount }
  async getIdentity(address)        // → { address, score, level, credentials }
  async checkEligibility(address, { minScore, requiredCredentials })
  async getCredentials(address)     // → Credential[]
  async verifyCredential(id)        // → { valid, credential }
}
```

---

## 4. Frontend Pages

### 4.1 Landing Page (`/`)
- Hero section: "Build Your On-Chain Reputation"
- Problem → Solution visual flow
- How it works (3 steps)
- Live stats from Testnet (total users, credentials issued, avg score)
- CTA: "Create Your StellarID" / "I'm a Developer"

### 4.2 User Dashboard (`/dashboard`)
- Wallet connection (Freighter)
- Identity card with score gauge (0-1000)
- Level badge (Bronze → Diamond) with progress bar
- Credential list with status (verified / pending / expired)
- "Add Credential" flow (mock issuer simulation)
- Score breakdown chart

### 4.3 Issuer Portal (`/issuer`)
- Issue credential form
- Select user (by Stellar address)
- Select credential type
- Upload proof (hashed, not stored on-chain)
- Transaction confirmation

### 4.4 Developer Docs (`/developers`)
- Quick start guide
- API reference with live examples
- SDK installation & usage
- Code snippets (copy-paste ready)
- Testnet contract addresses

### 4.5 Explorer (`/explorer`)
- Search by Stellar address
- View public identity profile
- Credential verification
- Score history timeline

---

## 5. Database Schema (SQLite - off-chain cache)

```sql
-- Cache of on-chain identities for fast queries
CREATE TABLE identities (
  address TEXT PRIMARY KEY,
  score INTEGER DEFAULT 0,
  level TEXT DEFAULT 'Bronze',
  credential_count INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Cache of credentials with off-chain metadata
CREATE TABLE credentials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  on_chain_id INTEGER,
  holder_address TEXT NOT NULL,
  issuer_address TEXT NOT NULL,
  cred_type TEXT NOT NULL,
  data_hash TEXT NOT NULL,
  metadata JSON,  -- Off-chain details (not on blockchain)
  issued_at DATETIME,
  expires_at DATETIME,
  revoked BOOLEAN DEFAULT FALSE,
  FOREIGN KEY (holder_address) REFERENCES identities(address)
);

-- Registered issuers
CREATE TABLE issuers (
  address TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL, -- 'ewallet', 'employer', 'utility', 'government'
  verified BOOLEAN DEFAULT FALSE,
  trust_level REAL DEFAULT 0.5
);

-- API keys for dApp developers
CREATE TABLE api_keys (
  key TEXT PRIMARY KEY,
  dapp_name TEXT NOT NULL,
  owner_address TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  requests_today INTEGER DEFAULT 0
);
```

---

## 6. Development Phases

### Phase 1: Smart Contracts (Day 1)
1. Setup Soroban development environment
2. Write Registry, Credential, and Scoring contracts
3. Unit test all contracts
4. Deploy to Stellar Testnet

### Phase 2: Backend API (Day 1-2)
1. Setup Express server with SQLite
2. Implement Stellar Bridge (connect to deployed contracts)
3. Build all API endpoints
4. Create mock issuer simulators
5. Test API with Postman/Thunder Client

### Phase 3: Frontend (Day 2-3)
1. Setup Next.js with design system
2. Build Landing Page
3. Build User Dashboard with wallet connection
4. Build Issuer Portal
5. Build Developer Docs page
6. Build Explorer page

### Phase 4: Polish & Demo (Day 3)
1. End-to-end testing
2. UI/UX polish & animations
3. Record demo video
4. Prepare pitch deck
5. Deploy to Vercel + Testnet
