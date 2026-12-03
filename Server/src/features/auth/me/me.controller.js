import asyncWrapper from "../../../middlewares/async.wrapper.js";
import {prisma} from "../../../config/db.js";

const meController = asyncWrapper(async (req , res )=>{
   
        const userId = req.userData.userId;

        const user = await prisma.user.findUnique({
            where:{
                id:userId,
            },
            include:{
                company:true,   
                roles:true
            }
        })      

        if(!user){
            return res.status(404).json({
                success:false,
                message:"User not Found"
            })
        }


        res.status(200).json({
            success:true, 
            message:"User data retrieved successfully",
            data:{
                user:{
                    id: user.id,
                    name: user.name,
                    email: user.email,
                    phone: user.phone,
                    status: user.status,
                    avatarUrl: user.avatarUrl,
                    bio: user.bio,
                    interests: user.interests,
                    createdAt: user.createdAt,
                    roles: user.roles.map((role) => role.name),
                }, 
                company:{
                    id: user.company.id,
                    name: user.company.name,
                    description: user.company.description,
                    country: user.company.country,
                    city: user.company.city,
                    street: user.company.street,
                    phone: user.company.phone,
                    status: user.company.status,
                    verificationStatus: user.company.verificationStatus,
                    isPlatformAccount: user.company.isPlatformAccount,
                }
            }
        })
   
});


export default meController ;