import asyncWrapper from "../../../middlewares/async.wrapper.js";
import { prisma } from "../../../config/db.js";

const updateProfileController = asyncWrapper(async (req, res) => {
  const userId = req.userData.userId;
  const { name, bio, interests } = req.body;

  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(name !== undefined && { name }),
      ...(bio !== undefined && { bio: bio || null }),
      ...(interests !== undefined && { interests: interests || null }),
    },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      avatarUrl: true,
      bio: true,
      interests: true,
    },
  });

  return res.status(200).json({
    success: true,
    message: "Profile updated successfully",
    data: { user },
  });
});

export default updateProfileController;
