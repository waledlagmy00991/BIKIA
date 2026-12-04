import asyncWrapper from "../../middlewares/async.wrapper.js";
import generateError from "../../utils/generate.error.js";
import { prisma } from "../../config/db.js";
import { loadUserProfileSummary } from "./profile.summary.helper.js";

const myProfileSummaryController = asyncWrapper(async (req, res) => {
  const userId = req.userData?.userId;
  if (!userId) {
    throw generateError("Authentication required", 401);
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      companyId: true,
      roles: { select: { name: true } },
    },
  });

  if (!user) {
    throw generateError("User not found", 404);
  }

  const roles = user.roles.map((r) => r.name);
  const summary = await loadUserProfileSummary({
    userId: user.id,
    companyId: user.companyId,
    roles,
    includeCompanySales: true,
    includeTeam: true,
    includeEmailInTeam: true,
    publishedOnly: false,
  });

  return res.status(200).json({
    success: true,
    message: "Profile summary retrieved successfully",
    data: summary,
  });
});

export default myProfileSummaryController;
