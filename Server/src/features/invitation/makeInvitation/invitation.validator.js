import { z } from "zod";

const invitationSchema =z.object({
    email:z
    .string()
    .trim()
    .email("Please provide a valid email address"),

    roleName:z
    .string()
    .min(1, "Role name is required").trim()
})

export default invitationSchema;