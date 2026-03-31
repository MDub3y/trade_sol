import { Connection, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";

const connection = new Connection(process.env.LOCAL_RPC_URL!, "confirmed");

async function requestAirdrop(pubKey: PublicKey, amount: number = 1) {
  try {
    console.log(`🪂 Requesting airdrop of ${amount} SOL for ${pubKey.toBase58()}...`);
    
    const signature = await connection.requestAirdrop(
      pubKey, 
      amount * LAMPORTS_PER_SOL
    );

    const latestBlockHash = await connection.getLatestBlockhash();
    await connection.confirmTransaction({
      blockhash: latestBlockHash.blockhash,
      lastValidBlockHeight: latestBlockHash.lastValidBlockHeight,
      signature: signature,
    });

    console.log(`✅ Airdrop successful! Signature: ${signature}`);
    return signature;
  } catch (error) {
    console.error("❌ Airdrop failed:", error);
    throw error;
  }
}

const alicePubkey = new PublicKey("HwmM2PXhgPNoiCJbV1YsZcNGyUUhkZT1rKgse4qvPv7u");

const amt = 2;

await requestAirdrop(alicePubkey, amt);
