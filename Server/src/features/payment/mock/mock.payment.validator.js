import { z } from "zod";

const mockPaymentSchema = z.object({
    outcome: z.enum(["success", "failure"]),
}).strict();

export default mockPaymentSchema;
