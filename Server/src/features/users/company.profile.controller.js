import asyncWrapper from "../../middlewares/async.wrapper.js";
import generateError from "../../utils/generate.error.js";
import { prisma } from "../../config/db.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const publicCompanyProfileController = asyncWrapper(async (req, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) {
    throw generateError("Company not found", 404);
  }

  const company = await prisma.company.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      description: true,
      country: true,
      city: true,
      street: true,
      verificationStatus: true,
      status: true,
      createdAt: true,
      listings: {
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
          users: { where: { status: "ACTIVE" } },
          listings: { where: { status: "PUBLISHED" } },
        },
      },
    },
  });

  if (!company) {
    throw generateError("Company not found", 404);
  }

  return res.status(200).json({
    success: true,
    message: "Company profile retrieved successfully",
    data: {
      company: {
        id: company.id,
        name: company.name,
        description: company.description,
        country: company.country,
        city: company.city,
        street: company.street,
        verificationStatus: company.verificationStatus,
        createdAt: company.createdAt,
        membersCount: company._count.users,
        listingsCount: company._count.listings,
        listings: company.listings.map((l) => ({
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

export default publicCompanyProfileController;
