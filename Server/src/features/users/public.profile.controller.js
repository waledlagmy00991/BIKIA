import asyncWrapper from "../../middlewares/async.wrapper.js";
import generateError from "../../utils/generate.error.js";
import { prisma } from "../../config/db.js";
import { loadUserProfileSummary } from "./profile.summary.helper.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const publicProfileController = asyncWrapper(async (req, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) {
    throw generateError("Profile not found", 404);
  }

  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      companyId: true,
      name: true,
      avatarUrl: true,
      bio: true,
      interests: true,
      createdAt: true,
      status: true,
      roles: { select: { name: true } },
      company: {
        select: {
          name: true,
          city: true,
          country: true,
          verificationStatus: true,
        },
      },
    },
  });

  if (!user || user.status !== "ACTIVE") {
    throw generateError("Profile not found", 404);
  }

  if (user.companyId !== req.userData?.companyId) {
    throw generateError("You can only view profiles of members in your own company", 403);
  }

  const roles = user.roles.map((r) => r.name);
  const summary = await loadUserProfileSummary({
    userId: user.id,
    companyId: user.companyId,
    roles,
    includeCompanySales: roles.includes("OWNER") || roles.includes("ADMIN") || roles.includes("SELLER"),
    includeTeam: true,
    includeEmailInTeam: false,
    publishedOnly: true,
  });

  return res.status(200).json({
    success: true,
    message: "Profile retrieved successfully",
    data: {
      profile: {
        id: user.id,
        name: user.name,
        avatarUrl: user.avatarUrl,
        bio: user.bio,
        interests: user.interests,
        createdAt: user.createdAt,
        roles,
        companyId: user.companyId,
        companyName: user.company?.name ?? null,
        companyVerified: String(user.company?.verificationStatus ?? "").toUpperCase() === "VERIFIED",
        companyLocation: [user.company?.city, user.company?.country].filter(Boolean).join(", ") || null,
        listingsCount: summary.stats.listingsCount,
        stats: summary.stats,
        listings: summary.listings,
        auctions: summary.auctions,
        recentPurchases: summary.recentPurchases,
        teamMembers: summary.teamMembers,
        activityHeatmap: summary.activityHeatmap,
      },
    },
  });
});

export default publicProfileController;
