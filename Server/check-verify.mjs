import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./src/generated/prisma/client.ts";
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const p = new PrismaClient({ adapter });
const companies = await p.company.findMany({
  where: { verificationStatus: { in: ["VERIFIED", "PENDING", "REJECTED"] } },
  select: {
    id: true, name: true, verificationStatus: true, status: true,
    documents: { select: { documentType: true, status: true, reviewedAt: true, reviewNotes: true } },
  },
});
for (const c of companies) {
  console.log(c.name, "|", c.verificationStatus, "| status:", c.status);
  for (const d of c.documents) console.log("   ", d.documentType, d.status, "reviewedAt:", d.reviewedAt, "notes:", d.reviewNotes);
}
await p.$disconnect();
