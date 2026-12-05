import { z } from "zod";

const sendChatMessageSchema = z.object({
    body: z.string().trim().min(1, "Message cannot be empty").max(2000, "Message is too long"),
}).strict();

export default sendChatMessageSchema;
