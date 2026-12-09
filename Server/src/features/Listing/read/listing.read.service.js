import prisma from "../../../config/db.js";
import generateError from "../../../utils/generate.error.js";
import { getAllCategoriesService } from "../../admin/category/material.category.service.js";
import { aiImageSearchListings, aiTextSearchListings } from "./ai.search.client.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEFAULT_CONDITIONS = ["new", "used", "scrap"];
const DEFAULT_PRICE_MAX = 500000;

const LISTING_INCLUDE = {
  category: {
    select: {
      id: true,
      name: true,
      eligibility: true,
      isActive: true,
      parentCategoryId: true,
    },
  },
  company: {
    select: {
      id: true,
      name: true,
      verificationStatus: true,
    },
  },
  media: {
    orderBy: { displayOrder: "asc" },
    select: {
      id: true,
      url: true,
      type: true,
      displayOrder: true,
    },
  },
};

function sanitizeSpecifications(specs) {
  if (!specs || typeof specs !== "object" || Array.isArray(specs)) return specs ?? null;
  const { negotiable, ...rest } = specs;
  return rest;
}

function formatSpecifications(specs) {
  const clean = sanitizeSpecifications(specs);
  if (!clean) return "";
  if (typeof clean === "string") return clean.trim();
  if (typeof clean === "object" && !Array.isArray(clean)) {
    if (typeof clean.text === "string" && clean.text.trim()) return clean.text.trim();
    return Object.entries(clean)
      .filter(([, value]) => value != null && String(value).trim() !== "")
      .map(([key, value]) => `${key}: ${value}`)
      .join(" · ");
  }
  return "";
}

function serializeListing(listing) {
  const media = Array.isArray(listing.media) ? listing.media : [];
  const availableQuantity = Number(listing.availableQuantity ?? 0);
  const totalQuantity = Number(listing.totalQuantity ?? availableQuantity);
  const minimumOrder =
    listing.minimumOrderQuantity != null ? Number(listing.minimumOrderQuantity) : null;

  return {
    id: listing.id,
    title: listing.title,
    description: listing.description,
    type: String(listing.type ?? "").toLowerCase(),
    status: listing.status,
    salesMethod: listing.salesMethod,
    price: Number(listing.price),
    quantity: availableQuantity,
    totalQuantity,
    availableQuantity,
    minimumOrder,
    minimumOrderQuantity: minimumOrder,
    unit: listing.unit,
    condition: String(listing.condition ?? "").toLowerCase(),
    storageRequirements: listing.storageRequirements ?? null,
    defects: listing.defects ?? null,
    specifications: sanitizeSpecifications(listing.specifications),
    specification: formatSpecifications(listing.specifications),
    governorate: listing.governorate,
    country: listing.governorate,
    city: listing.city,
    fullAddress: listing.fullAddress,
    location: [listing.city, listing.governorate].filter(Boolean).join(", "),
    shippingResponsibility: String(listing.shippingResponsibility ?? "").toLowerCase(),
    categoryId: listing.categoryId,
    category: listing.category,
    companyId: listing.companyId,
    company: listing.company ?? null,
    sellerId: listing.createdById,
    ownerId: listing.createdById,
    createdById: listing.createdById,
    media,
    images: media.filter((item) => item.type === "IMAGE").map((item) => item.url),
    videos: media.filter((item) => item.type === "VIDEO").map((item) => item.url),
    rating: 0,
    ratingCount: 0,
    createdAt: listing.createdAt,
    updatedAt: listing.updatedAt,
    publishedAt: listing.publishedAt,
  };
}

function parseNumber(value) {
  if (value === undefined || value === null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function getMarketplaceListingsService(query = {}) {
  const q = String(query.q ?? "").trim();
  const image = String(query.image ?? "").trim();
  const categoryId = String(query.categoryId ?? "").trim();
  const typeRaw = String(query.type ?? "").trim().toUpperCase();
  const minPrice = parseNumber(query.minPrice);
  const maxPrice = parseNumber(query.maxPrice);
  const governorate = String(query.governorate ?? "").trim();
  const city = String(query.city ?? "").trim();
  const condition = String(query.condition ?? "").trim();
  const sort = String(query.sort ?? "newest").trim();

  const where = {
    status: "PUBLISHED",
    salesMethod: "FIXED_PRICE",
  };

  const andClauses = [];

  if (categoryId) {
    if (UUID_PATTERN.test(categoryId)) {
      andClauses.push({
        OR: [
          { categoryId },
          { category: { parentCategoryId: categoryId } },
        ],
      });
    } else {
      andClauses.push({
        category: {
          name: { equals: categoryId, mode: "insensitive" },
        },
      });
    }
  }

  if (andClauses.length) {
    where.AND = andClauses;
  }

  if (typeRaw === "FIXED" || typeRaw === "DYNAMIC") {
    where.type = typeRaw;
  }

  if (minPrice !== null || maxPrice !== null) {
    where.price = {};
    if (minPrice !== null) where.price.gte = minPrice;
    if (maxPrice !== null) where.price.lte = maxPrice;
  }

  if (governorate) {
    where.governorate = { contains: governorate, mode: "insensitive" };
  }

  if (city) {
    where.city = { contains: city, mode: "insensitive" };
  }

  if (condition) {
    where.condition = { equals: condition, mode: "insensitive" };
  }

  let orderBy = [{ publishedAt: "desc" }, { createdAt: "desc" }];
  if (sort === "price-asc") orderBy = [{ price: "asc" }];
  if (sort === "price-desc") orderBy = [{ price: "desc" }];

  const rows = await prisma.listing.findMany({
    where,
    include: LISTING_INCLUDE,
    orderBy,
  });

  const serialized = rows.map(serializeListing);

  if (image) {
    const aiImageResults = await aiImageSearchListings(
      image,
      { city, governorate, condition, minPrice, maxPrice },
      serialized
    );
    if (Array.isArray(aiImageResults)) {
      return aiImageResults;
    }
  }

  if (q) {
    const aiTextResults = await aiTextSearchListings(q, serialized);
    if (Array.isArray(aiTextResults)) {
      return aiTextResults;
    }
    const lowerQ = q.toLowerCase();
    return serialized.filter(
      (item) =>
        String(item.title ?? "").toLowerCase().includes(lowerQ) ||
        String(item.description ?? "").toLowerCase().includes(lowerQ)
    );
  }

  return serialized;
}

export async function getMarketplaceFiltersService() {
  const [categories, aggregates, conditionRows] = await Promise.all([
    getAllCategoriesService({ eligibility: "ALLOWED", isActive: "true" }),
    prisma.listing.aggregate({
      where: { status: "PUBLISHED", salesMethod: "FIXED_PRICE" },
      _max: { price: true },
    }),
    prisma.listing.findMany({
      where: { status: "PUBLISHED", salesMethod: "FIXED_PRICE" },
      distinct: ["condition"],
      select: { condition: true },
    }),
  ]);

  const seenConditions = new Set(DEFAULT_CONDITIONS);
  for (const row of conditionRows) {
    const normalized = String(row.condition ?? "").trim().toLowerCase();
    if (normalized) seenConditions.add(normalized);
  }

  const maxPrice = Number(aggregates?._max?.price ?? 0);
  return {
    categories,
    conditions: Array.from(seenConditions),
    priceMax: maxPrice > 0 ? Math.ceil(maxPrice) : 0,
  };
}

export async function getListingByIdService(listingId) {
  if (!UUID_PATTERN.test(String(listingId ?? ""))) {
    throw generateError("Listing not found", 404);
  }

  const listing = await prisma.listing.findFirst({
    where: {
      id: listingId,
      status: { in: ["PUBLISHED", "SOLD"] },
    },
    include: LISTING_INCLUDE,
  });

  if (!listing) {
    throw generateError("Listing not found", 404);
  }

  return serializeListing(listing);
}

export async function getCompanyListingsService(companyId) {
  if (!companyId) return [];
  const rows = await prisma.listing.findMany({
    where: {
      companyId,
      salesMethod: "FIXED_PRICE",
      status: { not: "ARCHIVED" },
    },
    include: LISTING_INCLUDE,
    orderBy: [{ createdAt: "desc" }],
  });

  return rows.map(serializeListing);
}

export async function getArchivedCompanyListingsService(companyId) {
  if (!companyId) return [];
  const rows = await prisma.listing.findMany({
    where: {
      companyId,
      salesMethod: "FIXED_PRICE",
      status: "ARCHIVED",
    },
    include: LISTING_INCLUDE,
    orderBy: [{ updatedAt: "desc" }],
  });

  return rows.map(serializeListing);
}

export async function getCompanyListingByIdService(listingId, companyId, userId, roles = []) {
  if (!UUID_PATTERN.test(String(listingId ?? ""))) {
    throw generateError("Listing not found", 404);
  }

  const listing = await prisma.listing.findFirst({
    where: {
      id: listingId,
      companyId,
      salesMethod: "FIXED_PRICE",
      status: { not: "ARCHIVED" },
    },
    include: LISTING_INCLUDE,
  });

  if (!listing) {
    throw generateError("Listing not found", 404);
  }

  const roleList = Array.isArray(roles) ? roles : [roles];
  const isOwnerOrAdmin = roleList.some((r) => ["OWNER", "ADMIN"].includes(String(r ?? "").toUpperCase()));
  if (!isOwnerOrAdmin && listing.createdById !== userId) {
    throw generateError("You are not allowed to manage this listing", 403);
  }

  return serializeListing(listing);
}
