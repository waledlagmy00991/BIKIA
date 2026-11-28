import {z} from "zod"

const loginSchema = z.object({

    //email validator 
    email:z
    .string()
    .trim()
    .min(1,"Email is required")
    .email("Please enter a valid email address"),

    //passward validator
    password: z
    .string()
    .min(1,"Password is required")
})

export default loginSchema ;