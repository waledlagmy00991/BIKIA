import asyncWrapper from "../middlewares/asyncWrapper.js";
import prisma from "../prismaClient.js";
import generateError from "../utils/generateError.js";
import { compareRefreshToken } from "../utils/hashing.js";
import JWT from "jsonwebtoken";

const logout = asyncWrapper(async (req, res, next) => {
    const refreshToken = req.cookies?.refreshToken;
    console.log("refreshToken from logout =>", refreshToken);
    if (!refreshToken)
        throw generateError("Refresh token is required", 400);
    let idFromToken = JWT.verify(refreshToken, process.env.REFRESH_TOKEN_SECRET_KEY).id;
    const user = await prisma.user.findUnique({
        where: {
            id: idFromToken
        }
    }); 
    if (!user)
        throw generateError("User not found", 404);
    let isValid = await compareRefreshToken(refreshToken, user.refreshToken);
    if (!isValid)
        throw generateError("Invalid refresh token", 401);
    await prisma.user.update({
        where: {
            id: idFromToken
        },
        data: {
            refreshToken: null,
        }
    });
    res.clearCookie("refreshToken", {
        httpOnly: true,
        secure: true,
        sameSite: "lax",
        path: "/",
    });
    return res.status(200).json({
        success: true,
        message: "User logged out successfully"
    });
});

export default logout;





/**
 1. طريقة إتمام الشراء
بموافقة البائع: المشتري يرسل طلب شراء، والبائع يوافق أو يرفض قبل الانتقال للدفع.
عشان لازم نتأكد انه متابع معانا علي المنصة عشان مثلا ممكن ينزل الطلب ويقل الموقع وميفتحش يجي حد يشتري فا اقوله خلاص تم الشراء والبايع اصلا مش موجود معانا فعشان كده البايع المفروض يأكد انه موافق 




البايع يقدر وهو بينزل المنتج بتاعه بسعر ثابت يوضح انه قابل للتجزئة او غير قابل للتجزئة والمشتري يقدر يقدم طلب شراء للباضعة كلها اول لجزء 
- للبضاعة كلها : هيبعت طلب والبايع يوافق او يرفض في الوقت ده هيكون المنتج قيد النقاش مثلا ولو البايع رفض المنتج يرجع متاح تاني ولو وافق يروح رسالة للمشتري عشان يدفع ولو دفع المنتج في الحالة دي يصبح مباع 

لجزء من البضاعة : المشتري هيبعت طلب للبايع بالكمية اللي هو عايزها ثم البايع برضو يقبل او يرفض وفي الوقت ده هيظهر ان مثلا لو الكمية كلها 100 والمشتري عايز 50 فهيظهر ان متاح 50 وفي 50 قيد النقاش ف اذا رفض البايع يرجع المنتج 100 كامل متاح للبيع واذا وافق نبعت للمشتري عشان يدفع ولو دفع المنتج يصبح 50 متاح للبيع 

والبايع من البداية يقدر يحدد ايه اقل قدر متاح للتجزئة 
 */