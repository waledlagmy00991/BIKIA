import bcrypt from "bcrypt";
import { prisma } from "../../../config/db.js";
import { generateToken } from "../../../utils/generateToken.js";
import generateError from "../../../utils/generateError.js"


const loginService = async({email , password})=>{

    //find user
    const user = await prisma.user.findUnique({
       where:{
            email: email.trim(),
       },
       include:{
        company:true,
        roles: true,
       }
    })
    
    //Reject an unknown email
    if(!user){
        throw generateError("Invalid email or password" ,401)
    }
    //Verify the password
    const isPasswordValid = await bcrypt.compare(
    password,
    user.password
  );

  if (!isPasswordValid) {
    throw generateError("Invalid email or password" ,401)
  }

  // Check the user's account status
  if (user.status !== "ACTIVE") {
    throw generateError("Your account is not active" ,403)
   
  }


 
  
  //JWT payload 
  const payload = {
    userId: user.id,
    companyId: user.CompanyId,
    roles: user.roles.map((role) => role.name),
  };

  //create JWT
   const token = generateToken(payload);

  //return safe data  ==> without password
  return{
    token,
    user:{
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      status: user.status,
      roles: user.roles.map((role) => role.name),
    },
    company:{
      id: user.company.id,
      name: user.company.name,
      status: user.company.status,
      verificationStatus: user.company.verificationStatus,
    }
  }
}


export { loginService };