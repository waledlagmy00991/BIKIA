import asyncWrapper from "../../../middlewares/async.wrapper.js";
import { prisma } from "../../../config/db.js";

const toListingCard = (l) => ({
  id: l.id,
  title: l.title,
  price: l.price?.toString?.() ?? l.price,
  status: l.status,
  createdAt: l.createdAt,
  image: l.media?.[0]?.url ?? null,
});

const listCompanyMembers = asyncWrapper(async (req, res) => {
  const members = await prisma.user.findMany({
    where: { companyId: req.userData.companyId },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      status: true,
      avatarUrl: true,
      bio: true,
      interests: true,
      createdAt: true,
      roles: { select: { name: true } },
      company: { select: { name: true } },
      _count: { select: { createdListings: true } },
      createdListings: {
        orderBy: { createdAt: "desc" },
        take: 6,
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
    },
    orderBy: { createdAt: "asc" },
  });

  return res.status(200).json({
    success: true,
    message: "Company members retrieved successfully",
    data: {
      members: members.map((m) => ({
        id: m.id,
        name: m.name,
        email: m.email,
        phone: m.phone,
        status: m.status,
        avatarUrl: m.avatarUrl,
        bio: m.bio,
        interests: m.interests,
        createdAt: m.createdAt,
        roles: m.roles.map((r) => r.name),
        companyName: m.company?.name ?? null,
        listingsCount: m._count.createdListings,
        listings: m.createdListings.map(toListingCard),
      })),
    },
  });
});

export { listCompanyMembers };
