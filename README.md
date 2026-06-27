# ⭐ StellarID

> **The Identity & Reputation Protocol for the Stellar Ecosystem**

StellarID is a decentralized identity and on-chain credit scoring protocol built on **Stellar Soroban**. It enables any dApp in the Stellar ecosystem to verify user trustworthiness by querying on-chain reputation scores — no bank account required.

## 🌏 The Problem

**290+ million adults** in Southeast Asia are unbanked or underbanked. They can't access loans, insurance, or financial services because they have **zero credit history** in traditional banking systems. Meanwhile, they DO have real-world proof of trustworthiness: they pay bills, hold jobs, and transact daily through e-wallets.

## 💡 The Solution

StellarID bridges this gap by turning real-world activity into **on-chain verifiable credentials**:

1. **Credential Issuers** (e-wallets, employers, utilities) publish verifiable credentials to a user's StellarID
2. **Soroban Smart Contracts** calculate a composite credit score (0-1000) from collected credentials
3. **Any Stellar dApp** can query a user's score via SDK or direct contract call

```
User collects credentials → Score calculated on-chain → dApps query score
```

## 🏗️ Architecture

```
STELLAR dAPPS (Consumers)          CREDENTIAL ISSUERS
┌──────────┐ ┌──────────┐         ┌──────────┐ ┌──────────┐
│ Lending  │ │ Payment  │         │ E-Wallet │ │ Employer │
│ Protocol │ │ App      │         │ (Mock)   │ │ (Mock)   │
└────┬─────┘ └────┬─────┘         └────┬─────┘ └────┬─────┘
     │             │                    │             │
     └──────┬──────┘                    └──────┬──────┘
            │                                  │
   "Is user trusted?"                  "Issue credential"
            │                                  │
    ┌───────▼──────────────────────────────────▼───────┐
    │            ⭐ StellarID PROTOCOL                  │
    │                                                   │
    │  Frontend    Backend API    Soroban Contracts      │
    │  (Next.js)   (Node.js)     (Rust)                 │
    └───────────────────────────────────────────────────┘
                         │
                  Stellar Testnet
```

## 📁 Project Structure

```
StellarID/
├── frontend/          # Next.js web application
│   ├── app/           # App router pages
│   ├── components/    # Reusable UI components
│   └── lib/           # Utilities & Stellar SDK helpers
│
├── backend/           # Node.js API server
│   ├── routes/        # API endpoints
│   ├── services/      # Business logic
│   └── stellar/       # Soroban contract interaction
│
├── contracts/         # Soroban Smart Contracts (Rust)
│   ├── registry/      # User registration & identity
│   ├── credential/    # Credential issuance & verification
│   └── scoring/       # Credit score calculation
│
├── sdk/               # JavaScript SDK for dApp developers
│   └── src/
│
└── docs/              # Documentation & API reference
```

## 🛠️ Tech Stack

| Layer | Technology | Why |
|---|---|---|
| **Smart Contracts** | Rust + Soroban SDK | Native Stellar smart contract platform |
| **Backend** | Node.js + Express | Fast prototyping, great Stellar SDK support |
| **Frontend** | Next.js 14 (App Router) | SSR, fast, modern React framework |
| **Styling** | Tailwind CSS v4 | Rapid UI development for hackathon |
| **Database** | SQLite (via better-sqlite3) | Zero-config, lightweight for hackathon |
| **Stellar SDK** | @stellar/stellar-sdk | Official JS SDK for Stellar/Soroban |
| **Auth** | Freighter Wallet + Keypair | Standard Stellar wallet connection |
| **Deployment** | Vercel (frontend) + Stellar Testnet | Free, fast deployment |

## 🎯 Hackathon Demo Scope

### Must-Have (MVP)
- [ ] Soroban smart contracts deployed on Testnet
- [ ] User registration with Stellar wallet
- [ ] Mock credential issuers (e-wallet, employer, utility)
- [ ] On-chain credit score calculation
- [ ] User dashboard (credentials + score visualization)
- [ ] Developer docs page with SDK examples

### Nice-to-Have
- [ ] SDK npm package (@stellarid/sdk)
- [ ] Score verification explorer (public page)
- [ ] Social vouching system
- [ ] Multi-language support (EN/ID)

## 🚀 Getting Started

```bash
# Clone and setup
cd StellarID

# Install all dependencies
npm install

# Start development
npm run dev
```

## 📜 License

MIT
