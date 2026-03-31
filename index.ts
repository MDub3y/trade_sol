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

const keyboard = Markup.inlineKeyboard([
  [
    Markup.button.callback('🔑 Generate Wallet', 'generate_wallet'),
    Markup.button.callback('Show public key', 'show_public_key'),
  ],
]);

const onlyGenerateBoard = Markup.inlineKeyboard([
  [
    Markup.button.callback('🔑 Generate Wallet', 'generate_wallet'),
  ],
]);

const postWalletCreationKeyboard = Markup.inlineKeyboard([
  [
    Markup.button.callback('Send SOL', 'send_sol'),
    Markup.button.callback('Show public key', 'show_public_key'),
  ],
]);

bot.start(async (ctx: Context) => {
  const userId = ctx.from?.id;
  if (!userId) return;

  let welcomeMessage = `
    🤖 **Welcome to BonkBot Wallet!**

    Your secure, easy-to-use bonkbot wallet manager.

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
    ...keyboard
  });
});

bot.action("generate_wallet", async (ctx) => {
  const userId = ctx.from?.id.toString();
  if (!userId) return;

  ctx.answerCbQuery('Generating new wallet...');

  const existingUser = await db.user.findUnique({
    where: {
      id: userId
    }
  });
  if (existingUser) {
    return ctx.reply(`You already have a wallet! \nPublic Key: \`${existingUser.publicKey}\``, { parse_mode: 'Markdown' });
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

  ctx.sendMessage(`New wallet created for you with public key ${keypair.publicKey.toBase58()}`, {
    parse_mode: 'Markdown',
    ...postWalletCreationKeyboard
  });
});

bot.action("show_public_key", async (ctx) => {
  const userId = ctx.from?.id.toString();
  const user = await db.user.findUnique({ where: { id: userId } });

  if (!user) {
    return ctx.reply(`You don't have a wallet yet.`, onlyGenerateBoard);
  }

  ctx.answerCbQuery();
  ctx.sendMessage(`Your Public Key: \`${user.publicKey}\``, {
    parse_mode: 'Markdown',
    ...postWalletCreationKeyboard
  });
});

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
  if (!stateRaw) return; // Not in a pending flow

  const state = JSON.parse(stateRaw);

  if (state.type === "SEND_SOL") {
    // --- STEP 1: VALIDATE ADDRESS ---
    if (state.step === "ADDRESS") {
      try {
        const recipientPubKey = new PublicKey(ctx.message.text);
        if (!PublicKey.isOnCurve(recipientPubKey.toBytes())) {
          return ctx.reply("❌ Invalid address (PDA). Use a standard wallet.");
        }

        await redis.set(`pending:${userId}`, JSON.stringify({ 
          ...state, to: recipientPubKey.toBase58(), step: "AMOUNT" 
        }), "EX", 300);

        return ctx.reply("💰 How much SOL?");
      } catch (e) {
        return ctx.reply("❌ Invalid Solana address format.");
      }
    }

    // --- STEP 2: VALIDATE AMOUNT & EXECUTE ---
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

        // LOG TO DB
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
        ctx.reply(`✅ Sent! \n[Explorer](https://explorer.solana.com/tx/${signature}?cluster=custom&customUrl=${encodeURIComponent(connection.rpcEndpoint)})`, { 
          parse_mode: 'Markdown',
          ...postWalletCreationKeyboard 
        });

      } catch (error) {
        console.error(error);
        ctx.reply("❌ Transaction failed.");
      }
    }
  }
});

bot.launch().then(() => console.log("BonkBot is Live!"));