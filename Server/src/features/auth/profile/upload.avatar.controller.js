import asyncWrapper from "../../../middlewares/async.wrapper.js";
import generateError from "../../../utils/generate.error.js";
import uploadToCloudinary from "../../../utils/upload.to.cloudinary.js";
import { prisma } from "../../../config/db.js";

const AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"];
const AVATAR_MAX_BYTES = 5 * 1024 * 1024;

const uploadAvatarController = asyncWrapper(async (req, res) => {
  const file = req.files?.avatar?.[0] || req.file;
  if (!file?.buffer) {
    throw generateError("Avatar image is required", 400);
  }
  if (!AVATAR_TYPES.includes(file.mimetype)) {
    throw generateError("Avatar must be a JPG, PNG or WebP image", 400);
  }
  if (file.size > AVATAR_MAX_BYTES) {
    throw generateError("Avatar must be 5 MB or smaller", 400);
  }

  const uploaded = await uploadToCloudinary(file, "Bikia/avatars");

  const user = await prisma.user.update({
    where: { id: req.userData.userId },
    data: { avatarUrl: uploaded.url },
    select: { id: true, avatarUrl: true },
  });

  return res.status(200).json({
    success: true,
    message: "Avatar updated successfully",
    data: { user },
  });
});

export default uploadAvatarController;
