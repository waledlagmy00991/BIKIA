import  loginService  from "./login.service.js";
import asyncWrapper from "../../../middlewares/async.wrapper.js"

const loginController =asyncWrapper (async(req , res)=>{
   
        //fetch email , password 
        const {email , password} =  req.body;

        const { refreshToken, ...userData } = await loginService({ email, password , res });


        res.cookie("refreshToken", refreshToken, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            path: "/",
            maxAge: 1000 * 60 * 60 * 24 * 15, // 15 days
          })
        // return res 
        return res.status(200).json({
            success:true,
            message: "Login successful",
            data: userData,
        })

 
})


export default loginController ;