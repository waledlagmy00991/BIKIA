import { loginService } from "./loginService.js";
import asyncWrapper from "../../../middlewares/asyncWrapper.js"

const loginController =asyncWrapper (async(req , res)=>{
   
        //fetch email , password 
        const {email , password} =  req.body;

        const userData = await loginService({ email, password , res });

        // return res 
        return res.status(200).json({
            success:true,
            message: "Login successful",
            data: userData,
        })

 
})


export { loginController };