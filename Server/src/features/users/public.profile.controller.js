import asyncWrapper from "../../middlewares/async.wrapper.js";
import generateError from "../../utils/generate.error.js";
import { prisma } from "../../config/db.js";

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
      company: { select: { name: true, city: true, country: true } },
      createdListings: {
        where: { status: "PUBLISHED" },
        orderBy: { createdAt: "desc" },
        take: 12,
        select: {
          id: true,
          title: true,
          price: true,
          status: true,
          createdAt: true,
          media: {
            where: { type: "IMAGE" },
            orderBy: { displayOrder: "asc" },
            take: 1,
            select: { url: true },
          },
        },
      },
      _count: {
        select: {
          createdListings: { where: { status: "PUBLISHED" } },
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
        roles: user.roles.map((r) => r.name),
        companyId: user.companyId,
        companyName: user.company?.name ?? null,
        companyLocation: [user.company?.city, user.company?.country].filter(Boolean).join(", ") || null,
        listingsCount: user._count.createdListings,
        listings: user.createdListings.map((l) => ({
          id: l.id,
          title: l.title,
          price: l.price?.toString?.() ?? l.price,
          status: l.status,
          createdAt: l.createdAt,
          image: l.media?.[0]?.url ?? null,
        })),
      },
    },
  });
});

export default publicProfileController;
