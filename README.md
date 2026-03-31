# 🤖 SolXTrade Bot (Solana Telegram Wallet)

## 

A production-grade Telegram Bot built with **TypeScript** and **Bun** for managing Solana assets. This bot features a non-custodial feel with enterprise-grade encryption for private key management, real-time transaction simulation, and persistent state handling.

* * *

## 🌟 Key Features

## 

-   **Secure Wallet Generation:** Instant creation of Solana wallets with private keys encrypted at rest.
    
-   **AES-256-GCM Encryption:** Industry-standard encryption using a Master Key and Initialization Vectors (IV) to ensure user funds are never stored in plain text.
    
-   **Airtight Transactions:** \* **Validation:** Strict `isOnCurve` checks to prevent sending SOL to Program Derived Addresses (PDAs).
    
    -   **Simulation:** Every transaction is simulated via the Solana RPC before execution to verify success and estimate fees.
        
-   **Persistent State Management:** Built with **Redis** to handle multi-step user flows (Address -> Amount -> Confirm) without session loss.
    
-   **Database Persistence:** Uses **PostgreSQL** with **Prisma ORM** for reliable user and transaction logging.
    

* * *

## 🛠️ Tech Stack

## 

-   **Runtime:** [Bun](https://bun.sh/) (High-performance TS engine)
    
-   **Bot Framework:** [Telegraf](https://telegraf.js.org/)
    
-   **Blockchain:** [@solana/web3.js](https://www.google.com/search?q=https://solana-labs.github.io/solana-web3.js/)
    
-   **ORM:** [Prisma](https://www.prisma.io/)
    
-   **Database:** PostgreSQL
    
-   **Cache/State:** Redis
    
-   **Infrastructure:** Docker Compose
    

* * *

## 🔒 Security Architecture

## 

The bot follows a "Security-First" approach:

1.  **Key Generation:** When a user clicks `Generate Wallet`, a `Keypair` is created in memory.
    
2.  **Encryption:** The `secretKey` is immediately encrypted using `aes-256-gcm` with a 32-byte `MASTER_ENCRYPTION_KEY`.
    
3.  **Storage:** Only the `encryptedSecret`, `iv`, and `authTag` are stored in the PostgreSQL database.
    
4.  **Decryption:** Keys are only decrypted in-memory during the signing phase of a simulated and validated transaction.
    

* * *

## 🚀 Getting Started

### Prerequisites

## 

-   [Bun](https://bun.sh/) installed.
    
-   [Docker Desktop](https://www.docker.com/products/docker-desktop/) installed.
    
-   A Telegram Bot Token (from [@BotFather](https://t.me/botfather)).
    

### 1\. Clone & Install

## Bash

    git clone https://github.com/yourusername/solxtrade-bot.git
    cd solxtrade-bot
    bun install

### 2\. Infrastructure Setup

## 

Spin up the database and redis containers:

Bash

    docker-compose up -d

### 3\. Environment Variables

## 

Create a `.env` file in the root directory:

Code snippet

    BOT_API_KEY=your_telegram_bot_token
    DATABASE_URL="postgresql://user:password@localhost:5432/solxtrade"
    REDIS_URL="redis://localhost:6379"
    LOCAL_RPC_URL="http://127.0.0.1:8899"
    ENCRYPTION_KEY="32_character_long_master_key_!!!"

### 4\. Database Migration

## Bash

    bunx prisma migrate dev --name init
    bunx prisma generate

### 5\. Run the Bot

## Bash

    # For development with a local validator
    bun index.ts

* * *

## 🧪 Testing on Localhost

## 

1.  Start a local Solana validator: `solana-test-validator`
    
2.  Open the bot in Telegram and click **Generate Wallet**.
    
3.  Airdrop SOL to your bot's public key: `solana airdrop 10 <BOT_PUBKEY> --url localhost`
    
4.  Use the **Send SOL** flow to test the simulation and execution logic.
    

* * *

## 📄 License

## 

MIT