# SolXTrade Bot (Solana Telegram Wallet)

# 

https://github.com/user-attachments/assets/b5a303af-c743-4926-8ae7-b38e251b7361



A Telegram bot built with **TypeScript** and **Bun** for managing Solana wallets and transactions. The bot encrypts private keys, simulates transactions, and persists user state safely.

* * *

## Features

# 

-   **Wallet Management:** Generate Solana wallets with encrypted private keys.
-   **AES-256-GCM Encryption:** Private keys are encrypted with a 32-byte master key and IV before storage.
-   **Transaction Simulation:** Transactions are simulated on Solana RPC before execution to ensure success and estimate fees.
-   **State Management:** Redis handles multi-step flows without losing session data.
-   **Database Persistence:** PostgreSQL with Prisma ORM logs users and transactions securely.

* * *

## Tech Stack

# 

-   **Runtime:** [Bun](https://bun.sh/)
-   **Bot Framework:** [Telegraf](https://telegraf.js.org/)
-   **Blockchain SDK:** [@solana/web3.js](https://solana-labs.github.io/solana-web3.js/)
-   **ORM:** Prisma
-   **Database:** PostgreSQL
-   **Cache/State:** Redis
-   **Infrastructure:** Docker Compose

* * *

## Security Overview

# 

1.  **Key Generation:** `Keypair` is created in memory.
2.  **Encryption:** Secret keys are encrypted using `aes-256-gcm` with a 32-byte master key.
3.  **Storage:** Only `encryptedSecret`, `iv`, and `authTag` are stored in PostgreSQL.
4.  **Decryption:** Keys are decrypted in memory only during transaction signing.

* * *

## Getting Started

### Prerequisites

# 

-   [Bun](https://bun.sh/)
-   [Docker Desktop](https://www.docker.com/products/docker-desktop/)
-   Telegram Bot Token (from [@BotFather](https://t.me/botfather))

### Setup

# 

1.  Clone and install dependencies:

git clone https://github.com/yourusername/solxtrade-bot.git  
cd solxtrade-bot  
bun install

2.  Start database and Redis containers:

docker-compose up \-d

3.  Create a `.env` file:

BOT\_API\_KEY=your\_telegram\_bot\_token  
DATABASE\_URL="postgresql://user:password@localhost:5432/solxtrade"  
REDIS\_URL="redis://localhost:6379"  
LOCAL\_RPC\_URL="http://127.0.0.1:8899"  
ENCRYPTION\_KEY="32\_character\_long\_master\_key"

4.  Run database migrations:

bunx prisma migrate dev \--name init  
bunx prisma generate

5.  Run the bot:

bun index.ts

* * *

## Testing Locally

# 

1.  Start a local Solana validator:

solana-test-validator

2.  Open the bot in Telegram and generate a wallet.
3.  Airdrop SOL for testing:

solana airdrop 10 <BOT\_PUBKEY> \--url localhost

4.  Test sending SOL with the simulation and execution flow.

* * *

## License

# 

MIT
