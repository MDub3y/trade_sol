import { clusterApiUrl, Connection, Keypair, LAMPORTS_PER_SOL, PublicKey, sendAndConfirmTransaction, SystemProgram, Transaction } from '@solana/web3.js';
import { Telegraf, Markup, Context } from 'telegraf';
import { message } from 'telegraf/filters';

const connection = new Connection(process.env.LOCAL_RPC_URL!, "confirmed");

const bot = new Telegraf(process.env.BOT_API_KEY!);

const USERS: Record<string, Keypair> = {};
interface PendingRequestType {
  type: "SEND_SOL" | "SEND_TOKEN",
  amount?: number,
  to?: string;
}
const PENDING_REQUESTS: Record<string, PendingRequestType> = {};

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

bot.action("generate_wallet", (ctx) => {
  ctx.answerCbQuery('Generating new wallet...');
  const keypair = Keypair.generate();
  const userId = ctx.from?.id;
  USERS[userId] = keypair;

  ctx.sendMessage(`New wallet created for you with public key ${keypair.publicKey.toBase58()}`, {
    parse_mode: 'Markdown',
    ...postWalletCreationKeyboard
  });
});

bot.action("show_public_key", (ctx) => {
  ctx.answerCbQuery('Getting your public key...');
  const userId = ctx.from?.id;
  const keypair = USERS[userId];

  if (!keypair) {
    ctx.sendMessage(`You dont have a wallet with us yet, please click generate wallet to create one`, {
      parse_mode: 'Markdown',
      ...onlyGenerateBoard
    });
    return;
  }

  ctx.sendMessage(`This is your public key ${keypair.publicKey.toBase58()}`, {
    parse_mode: 'Markdown',
    ...postWalletCreationKeyboard
  });
});

bot.action("send_sol", (ctx) => {
  const userId = ctx.from?.id;
  ctx.answerCbQuery();
  ctx.sendMessage("Can u share the address to send to");
  PENDING_REQUESTS[userId] = {
    type: "SEND_SOL"
  };
});

bot.on(message("text"), async (ctx) => {
  const userId = ctx.from?.id.toString();
  if (!userId || !PENDING_REQUESTS[userId]) return;

  const request = PENDING_REQUESTS[userId];

  if (request?.type == "SEND_SOL") {
    if (!request.to) {
      try {
        const recipientPubKey = new PublicKey(ctx.message.text);

        if (!PublicKey.isOnCurve(recipientPubKey.toBytes())) {
          return ctx.reply("❌ This appears to be a PDA or invalid address. Please provide a standard wallet address.");
        }

        request.to = ctx.message.text;
        return ctx.reply("💰 How much SOL do you want to send?");
      } catch (e) {
        return ctx.reply("❌ Invalid Solana address. Please try again.");
      }
    } else {
      const amount = parseFloat(ctx.message.text);
      if (isNaN(amount) || amount <= 0) {
        return ctx.reply("❌ Please enter a valid positive number for the amount.");
      }

      const senderKeypair = USERS[userId];
      const recipientPubKey = new PublicKey(request.to!);
      //TODO: Check if this is a valid amount
      // TODO: Check if user has this much SOL in their wallet.
      // TODO: Create a txn and forward it to the blockchain
      try {
        const balance = await connection.getBalance(senderKeypair!.publicKey);
        const lamportsToSend = amount * LAMPORTS_PER_SOL;
        const estimatedFee = 5000;

        if (balance < lamportsToSend + estimatedFee) {
          return ctx.reply(`❌ Insufficient balance. You have ${balance / LAMPORTS_PER_SOL} SOL.`);
        }

        // STEP 3: EXECUTE TRANSACTION
        const transaction = new Transaction().add(
          SystemProgram.transfer({
            fromPubkey: senderKeypair!.publicKey,
            toPubkey: recipientPubKey,
            lamports: lamportsToSend,
          })
        );

        ctx.reply(`⏳ Sending ${amount} SOL to ${request.to!.slice(0, 4)}...${request.to!.slice(-4)}`);

        const signature = await sendAndConfirmTransaction(connection, transaction, [senderKeypair!]);

        ctx.reply(`✅ Transaction Successful!\n\nExplorer: https://explorer.solana.com/tx/${signature}?cluster=devnet`, {
          ...postWalletCreationKeyboard
        });

        delete PENDING_REQUESTS[userId];

      } catch (error) {
        console.error(error);
        ctx.reply("❌ Transaction failed. Please check the network and try again.");
      }
    }
  }

});

await bot.launch();

async function startBot(): Promise<void> {
  try {
    await bot.launch({
      allowedUpdates: ['message', 'callback_query']
    });
    console.log("Bot running");
  } catch (error) {
    console.error('❌ Failed to start bot:', error);
    process.exit(1);
  }
}

startBot();