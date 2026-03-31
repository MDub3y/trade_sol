import { Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, sendAndConfirmTransaction, SystemProgram, Transaction } from '@solana/web3.js';
import Redis from 'ioredis';
import { Telegraf, Markup, Context } from 'telegraf';
import { message } from 'telegraf/filters';
import { encrypt, decrypt } from './security';
import { PrismaClient } from './generated/prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const connectionString = `${process.env.DATABASE_URL}`;
const adapter = new PrismaPg({ connectionString });
const db = new PrismaClient({ adapter });

const redis = new Redis(process.env.REDIS_URL || "redis://localhost:6379");
const connection = new Connection(process.env.LOCAL_RPC_URL!, "confirmed");
const bot = new Telegraf(process.env.BOT_API_KEY!);

// --- KEYBOARDS (Matched to Image Layout) ---

const initialKeyboard = Markup.inlineKeyboard([
  [Markup.button.callback('🔑 Generate Wallet', 'generate_wallet')],
  [Markup.button.callback('🔍 View Address', 'show_public_key'), Markup.button.callback('🔐 Export Private Key', 'export_private_key')],
  [Markup.button.callback('💰 Check Balance', 'check_balance'), Markup.button.callback('📜 Transaction History', 'transaction_history')],
  [Markup.button.callback('💸 Send SOL', 'send_sol'), Markup.button.callback('🪙 Send Token', 'send_token')],
]);

const mainWalletKeyboard = Markup.inlineKeyboard([
  [Markup.button.callback('🔍 View Address', 'show_public_key'), Markup.button.callback('🔐 Export Private Key', 'export_private_key')],
  [Markup.button.callback('💰 Check Balance', 'check_balance'), Markup.button.callback('📜 Transaction History', 'transaction_history')],
  [Markup.button.callback('💸 Send SOL', 'send_sol'), Markup.button.callback('🪙 Send Token', 'send_token')],
]);

// --- BOT START ---

bot.start(async (ctx: Context) => {
  const userId = ctx.from?.id;
  if (!userId) return;

  let welcomeMessage = `
    🤖 **Welcome to Solana Wallet Bot!**

    Your secure, easy-to-use Solana wallet manager.

    **Features:**
    • 🔑 Generate new wallets
    • 📋 Import existing wallets
    • 💰 Check balances
    • 💸 Send SOL and SPL tokens
    • 📊 View transaction history
    • 🔒 Secure private key storage

    **Security:**
    • All private keys are encrypted
    • Never share your private keys
    • Use at your own risk (testnet recommended)

    Choose an option below to get started:`;

  return ctx.reply(welcomeMessage, {
    parse_mode: 'Markdown',
    ...initialKeyboard
  });
});

// --- WALLET ACTIONS ---

bot.action("generate_wallet", async (ctx) => {
  const userId = ctx.from?.id.toString();
  if (!userId) return;

  ctx.answerCbQuery('Generating new wallet...');

  const existingUser = await db.user.findUnique({ where: { id: userId } });
  if (existingUser) {
    return ctx.reply(`You already have a wallet! \nPublic Key: \`${existingUser.publicKey}\``, { 
      parse_mode: 'Markdown',
      ...mainWalletKeyboard
    });
  }

  const keypair = Keypair.generate();
  const secretHex = Buffer.from(keypair.secretKey).toString('hex');
  const encrypted = encrypt(secretHex);

  await db.user.create({
    data: {
      id: userId,
      publicKey: keypair.publicKey.toBase58(),
      encryptedSecret: encrypted.content,
      iv: encrypted.iv,
      tag: encrypted.tag
    }
  });

  ctx.sendMessage(`✅ Wallet created with publicKey: \`${keypair.publicKey.toBase58()}\``, {
    parse_mode: 'Markdown',
    ...mainWalletKeyboard
  });
});

bot.action("show_public_key", async (ctx) => {
  const userId = ctx.from?.id.toString();
  const user = await db.user.findUnique({ where: { id: userId } });

  if (!user) {
    return ctx.reply(`You don't have a wallet. Please generate one first.`, initialKeyboard);
  }

  ctx.answerCbQuery();
  ctx.sendMessage(`Your public key is:\n\`${user.publicKey}\``, {
    parse_mode: 'Markdown',
    ...mainWalletKeyboard
  });
});

bot.action("export_private_key", async (ctx) => {
  const userId = ctx.from?.id.toString();
  const user = await db.user.findUnique({ where: { id: userId } });

  if (!user) return ctx.answerCbQuery("No wallet found.");

  ctx.answerCbQuery();
  
  const secretHex = decrypt({ 
    content: user.encryptedSecret, iv: user.iv, tag: user.tag 
  });
  
  ctx.reply(`🔐 **Your Private Key (DO NOT SHARE):**\n\n\`${secretHex}\`\n\n_This message contains sensitive info. Please delete it after copying._`, {
    parse_mode: 'Markdown'
  });
});

bot.action("check_balance", async (ctx) => {
  const userId = ctx.from?.id.toString();
  const user = await db.user.findUnique({ where: { id: userId } });

  if (!user) return ctx.answerCbQuery("No wallet found.");

  ctx.answerCbQuery('Fetching balance...');
  const balance = await connection.getBalance(new PublicKey(user.publicKey));
  
  ctx.reply(`💰 **Current Balance:**\n${balance / LAMPORTS_PER_SOL} SOL`, {
    parse_mode: 'Markdown',
    ...mainWalletKeyboard
  });
});

bot.action("transaction_history", async (ctx) => {
  const userId = ctx.from?.id.toString();
  const txs = await db.transaction.findMany({
    where: { userId },
    take: 5,
    orderBy: { id: 'desc' } // Assuming ID or adding a createdAt field
  });

  if (txs.length === 0) return ctx.reply("📭 No transaction history found.", mainWalletKeyboard);

  let historyMsg = `📜 **Last 5 Transactions:**\n\n`;
  txs.forEach((tx, i) => {
    historyMsg += `${i+1}. **${tx.amount} SOL** to \`${tx.to.slice(0,4)}...${tx.to.slice(-4)}\`\nStatus: ${tx.status}\n[View](https://explorer.solana.com/tx/${tx.signature}?cluster=devnet)\n\n`;
  });

  ctx.reply(historyMsg, { parse_mode: 'Markdown', ...mainWalletKeyboard });
});

bot.action("send_token", (ctx) => {
  ctx.answerCbQuery();
  ctx.reply("🪙 SPL Token transfers are coming soon in the next update!");
});

// --- EXISTING TRANSACTION LOGIC (UNALTERED) ---

bot.action("send_sol", async (ctx) => {
  const userId = ctx.from?.id.toString();
  if (!userId) return;

  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user) return ctx.reply("❌ You need to generate a wallet first!");

  try {
    const balance = await connection.getBalance(new PublicKey(user.publicKey));
    const solBalance = balance / LAMPORTS_PER_SOL;

    ctx.answerCbQuery();
    
    await ctx.reply(
      `💰 **Current Balance:** ${solBalance.toFixed(4)} SOL\n\n` +
      `Please paste the **recipient's Solana address** below:`
    );

    await redis.set(
      `pending:${userId}`, 
      JSON.stringify({ type: "SEND_SOL", step: "ADDRESS" }), 
      "EX", 300 
    );

  } catch (error) {
    console.error(error);
    ctx.reply("❌ Error fetching balance. Is your local validator running?");
  }
});

bot.on(message("text"), async (ctx) => {
  const userId = ctx.from?.id.toString();
  if (!userId) return;

  const stateRaw = await redis.get(`pending:${userId}`);
  if (!stateRaw) return;

  const state = JSON.parse(stateRaw);

  if (state.type === "SEND_SOL") {
    if (state.step === "ADDRESS") {
      try {
        const recipientPubKey = new PublicKey(ctx.message.text);
        if (!PublicKey.isOnCurve(recipientPubKey.toBytes())) {
          return ctx.reply("❌ Invalid address (PDA). Use a standard wallet.");
        }

        await redis.set(`pending:${userId}`, JSON.stringify({ 
          ...state, to: recipientPubKey.toBase58(), step: "AMOUNT" 
        }), "EX", 300);

        return ctx.reply("💰 How much SOL do you want to send?");
      } catch (e) {
        return ctx.reply("❌ Invalid Solana address format.");
      }
    }

    if (state.step === "AMOUNT") {
      const amount = parseFloat(ctx.message.text);
      if (isNaN(amount) || amount <= 0) return ctx.reply("❌ Invalid number.");

      try {
        const user = await db.user.findUnique({ where: { id: userId } });
        if (!user) return;

        const secretHex = decrypt({ 
          content: user.encryptedSecret, iv: user.iv, tag: user.tag 
        });
        const keypair = Keypair.fromSecretKey(Buffer.from(secretHex, 'hex'));

        const lamports = amount * LAMPORTS_PER_SOL;
        const balance = await connection.getBalance(keypair.publicKey);
        
        if (balance < lamports + 5000) {
          return ctx.reply(`❌ Insufficient balance. Fee + Amount > ${balance / LAMPORTS_PER_SOL} SOL.`);
        }

        const tx = new Transaction().add(
          SystemProgram.transfer({ fromPubkey: keypair.publicKey, toPubkey: new PublicKey(state.to), lamports })
        );

        ctx.reply("🔍 Simulating...");
        const { value: sim } = await connection.simulateTransaction(tx, [keypair]);
        if (sim.err) return ctx.reply(`❌ Simulation failed: ${JSON.stringify(sim.err)}`);

        ctx.reply(`⚡ Sending ${amount} SOL...`);
        const signature = await sendAndConfirmTransaction(connection, tx, [keypair]);

        await db.transaction.create({
          data: {
            userId: user.id,
            signature,
            amount,
            to: state.to,
            status: "SUCCESS"
          }
        });

        await redis.del(`pending:${userId}`);
        ctx.reply(`✅ Sent! \n[Explorer](https://explorer.solana.com/tx/${signature}?cluster=devnet)`, { 
          parse_mode: 'Markdown',
          ...mainWalletKeyboard 
        });

      } catch (error) {
        console.error(error);
        ctx.reply("❌ Transaction failed.");
      }
    }
  }
});

bot.launch().then(() => console.log("BonkBot is Live!"));