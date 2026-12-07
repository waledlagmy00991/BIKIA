import prisma from "./src/config/db.js";

const PLATFORM_WALLET = "e323b86c-dcb8-4b61-bf9e-01b0d228a10a";

const auctions = await prisma.auction.findMany({
  where: { id: { in: ["00000003-0000-4000-8000-000000000003", "00000003-0000-4000-8000-000000000006", "00000003-0000-4000-8000-000000000018"] } },
  select: {
    id: true, status: true,
    deposits: { where: { status: { in: ["PAID", "RETAINED"] } }, select: { id: true, amount: true, status: true, companyId: true } },
  },
});

for (const a of auctions) {
  console.log(`auction ${a.id} status=${a.status}`);
  for (const d of a.deposits) {
    const lockTx = await prisma.walletTransaction.findFirst({
      where: { idempotencyKey: `auction-deposit:${d.id}:platform-lock` },
      select: { id: true, walletId: true, lockedBalanceAfter: true },
    });
    const onCurrent = lockTx?.walletId === PLATFORM_WALLET;
    console.log(`  dep ${d.id} amount=${d.amount} status=${d.status} lockTx=${lockTx ? `wallet=${lockTx.walletId === PLATFORM_WALLET ? "CURRENT" : lockTx.walletId} lockedAfter=${lockTx.lockedBalanceAfter}` : "NONE"}`);
  }
}

// also: sum of all ESCROW_LOCK-type transactions on current wallet
const lockTxns = await prisma.walletTransaction.findMany({
  where: { walletId: PLATFORM_WALLET, type: { in: ["ESCROW_LOCK", "DEPOSIT_RELEASE"] } },
  select: { type: true, amount: true, idempotencyKey: true },
});
const byType = {};
for (const t of lockTxns) {
  byType[t.type] = byType[t.type] ?? { count: 0, sum: 0 };
  byType[t.type].count++;
  byType[t.type].sum += Number(t.amount);
}
console.log("current-wallet escrow txns:", JSON.stringify(byType));

await prisma.$disconnect();
