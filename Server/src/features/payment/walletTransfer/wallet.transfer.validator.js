import { z } from "zod";

const amountValue = z.union([
    z.string().trim().regex(/^\d+(?:\.\d{1,2})?$/, "Amount must have no more than two decimal places"),
    z.number().finite(),
]);

const createWalletTransferSchema = z.object({
    email: z.string().trim().email().max(200),
    amount: amountValue,
    idempotencyKey: z.string().trim().min(8).max(128).optional(),
}).strict();

export default createWalletTransferSchema;
