import { z } from "zod";

const invitationSchema =z.object({
    email:z
    .string()
    .trim()
    .email("Please provide a valid email address"),

    roleId:z
    .string()
    .uuid("Role ID must be a valid UUID"),
})

export { invitationSchema };