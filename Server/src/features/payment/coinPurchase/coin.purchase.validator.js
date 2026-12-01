import { z } from "zod";

const amountValue = z.union([
    z.string().trim().regex(/^\d+(?:\.\d{1,2})?$/, "Amount must have no more than two decimal places"),
    z.number().finite(),
]);

const createCoinPurchaseSchema = z.object({
    amountEgp: amountValue,
}).strict();

export default createCoinPurchaseSchema;
