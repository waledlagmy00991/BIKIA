import "dotenv/config";
import JWT from "jsonwebtoken";
import { prisma } from "./src/config/db.js";
const u = await prisma.user.findUnique({ where: { email: process.argv[2] || "support@bikia.test" } });
console.log(JWT.sign({ userId: u.id }, process.env.ACCESS_TOKEN_SECRET_KEY, { expiresIn: "15m" }));
const a = await prisma.auction.findMany({ orderBy: { createdAt: "desc" }, take: 5, select: { id: true, status: true, startsAt: true, endsAt: true, listingId: true } });
console.log(JSON.stringify(a, null, 1));
await prisma.$disconnect();
