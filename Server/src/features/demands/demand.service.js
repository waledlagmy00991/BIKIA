import { randomUUID } from "node:crypto";
import { prisma } from "../../config/db.js";
import generateError from "../../utils/generate.error.js";
import { createInterestRequest } from "../interests/interest.service.js";
import { writeNotifications } from "../notifications/user.notification.service.js";
import { extractDemandEntities } from "./demand.extract.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CATEGORY_HINTS = [
  {
    category: "Metals",
    patterns: [
      /iron|steel|metal|copper|alumin|brass|zinc|lead|stainless|rebar|scrap metal/i,
      /حديد|صلب|نحاس|الومنيوم|المونيوم|ألومنيوم|معادن|معدن|صاج|ستانلس|زنك|رصاص|خردة حديد/,
    ],
  },
  {
    category: "Wood",
    patterns: [/wood|timber|pine|beech|pallet|plywood|mdf|lumber/i, /خشب|اخشاب|أخشاب|بالتات|طبالي|نشارة/],
  },
  {
    category: "Plastics",
    patterns: [/plastic|pet|hdpe|ldpe|pvc|pp|polymer|regrind|resin/i, /بلاستيك|بلاستك|بوليمر|تخريز/],
  },
  {
    category: "Paper & Cardboard",
    patterns: [/paper|cardboard|kraft|carton|pulp/i, /ورق|كرتون|دشت|كرافت/],
  },
  {
    category: "Glass",
    patterns: [/glass|cullet|tempered/i, /زجاج|ازاز|قزاز/],
  },
  {
    category: "Textiles",
    patterns: [/textile|fabric|cotton|yarn|cloth|garment/i, /قماش|اقمشة|أقمشة|نسيج|قطن|خيوط|ملابس/],
  },
  {
    category: "Others",
    patterns: [/rubber|tire|tyre|belt|cable|electronic|e-waste/i, /مطاط|كاوتش|كابلات|الكترونيات/],
  },
];

async function resolveCategory(tx, { categoryId, materialKey, materialLabel, rawQuery }) {
  if (categoryId && UUID_PATTERN.test(categoryId)) {
    const byId = await tx.materialCategory.findFirst({
      where: { id: categoryId, isActive: true },
      select: { id: true, name: true, parentCategoryId: true },
    });
    if (byId) return byId;
  }

  const activeCategories = await tx.materialCategory.findMany({
    where: { isActive: true, eligibility: "ALLOWED" },
    select: { id: true, name: true, parentCategoryId: true },
  });

  const searchText = [materialKey, materialLabel, rawQuery].filter(Boolean).join(" ").trim();
  if (!searchText) return null;

  // 1. Direct name match against active categories
  const lower = searchText.toLowerCase();
  const direct = activeCategories.find((cat) => lower.includes(cat.name.toLowerCase()));
  if (direct) return direct;

  // 2. Semantic / Arabic-English hint match
  for (const hint of CATEGORY_HINTS) {
    if (hint.patterns.some((re) => re.test(searchText))) {
      const matched = activeCategories.find(
        (cat) => cat.name.toLowerCase() === hint.category.toLowerCase()
      );
      if (matched) return matched;
    }
  }

  return null;
}

export async function createDemandAlertService({ userId, companyId = null, payload = {} }) {
  const rawInput = String(payload.material_label ?? payload.raw_query ?? "").trim().slice(0, 300);
  if (rawInput.length < 2) {
    throw generateError("material_label or raw_query is required (at least 2 characters)", 400);
  }

  // Always extract clean material name (and optional location/condition) if the input is a phrase
  const extracted =
    rawInput.split(/\s+/).length > 1 || !payload.material_label
      ? await extractDemandEntities(rawInput)
      : { material: rawInput, city: null, governorate: null, condition: null };

  const materialLabel = (extracted.material || rawInput).slice(0, 120);
  const materialKey = payload.material_key ? String(payload.material_key).trim().slice(0, 80) : null;
  const categoryId = payload.category_id ? String(payload.category_id).trim() : null;
  const condition = (payload.condition ? String(payload.condition).trim() : extracted.condition || null)?.slice(0, 40) ?? null;
  const governorate = (payload.governorate ? String(payload.governorate).trim() : extracted.governorate || null)?.slice(0, 80) ?? null;
  const city = (payload.city ? String(payload.city).trim() : extracted.city || null)?.slice(0, 80) ?? null;
  const rawQuery = payload.raw_query ? String(payload.raw_query).trim().slice(0, 300) : rawInput;
  const minPrice = payload.min_price != null && Number.isFinite(Number(payload.min_price)) ? Number(payload.min_price) : null;
  const maxPrice = payload.max_price != null && Number.isFinite(Number(payload.max_price)) ? Number(payload.max_price) : null;

  return prisma.$transaction(async (tx) => {
    const category = await resolveCategory(tx, {
      categoryId,
      materialKey,
      materialLabel,
      rawQuery,
    });

    let subscribedToCategory = false;
    let interestRequest = null;

    // 1. Subscribe the buyer so notifyInterestedUsers notifies them when a matching listing is published
    if (category) {
      await tx.userInterest.upsert({
        where: { userId_categoryId: { userId, categoryId: category.id } },
        create: { userId, categoryId: category.id },
        update: {},
      });
      subscribedToCategory = true;
    } else {
      interestRequest = await createInterestRequest(tx, {
        userId,
        name: materialLabel,
        notify: true,
      });
    }

    // 2. Find seller companies that deal in this category (or have listings matching the material)
    let matchingCompanies = [];
    if (category) {
      const subCategories = await tx.materialCategory.findMany({
        where: { OR: [{ id: category.id }, { parentCategoryId: category.id }] },
        select: { id: true },
      });
      const catIds = subCategories.map((c) => c.id);

      const listings = await tx.listing.findMany({
        where: {
          categoryId: { in: catIds },
          status: { in: ["PUBLISHED", "SOLD", "PAUSED"] },
          ...(companyId ? { companyId: { not: companyId } } : {}),
        },
        select: { companyId: true },
        distinct: ["companyId"],
      });
      matchingCompanies = listings.map((row) => row.companyId).filter(Boolean);
    } else {
      const listings = await tx.listing.findMany({
        where: {
          status: { in: ["PUBLISHED", "SOLD", "PAUSED"] },
          ...(companyId ? { companyId: { not: companyId } } : {}),
          OR: [
            { title: { contains: materialLabel, mode: "insensitive" } },
            { description: { contains: materialLabel, mode: "insensitive" } },
          ],
        },
        select: { companyId: true },
        distinct: ["companyId"],
      });
      matchingCompanies = listings.map((row) => row.companyId).filter(Boolean);
    }

    // 3. Notify seller/admin/owner members of those matching companies
    let notifiedSellersCount = 0;
    if (matchingCompanies.length > 0) {
      const sellerUsers = await tx.user.findMany({
        where: {
          companyId: { in: matchingCompanies },
          id: { not: userId },
          status: "ACTIVE",
          roles: { some: { name: { in: ["SELLER", "ADMIN", "OWNER"] } } },
        },
        select: { id: true },
      });

      const locationParts = [city, governorate].filter(Boolean).join("، ");
      const details = [
        condition ? `الحالة: ${condition}` : null,
        locationParts ? `الموقع: ${locationParts}` : null,
        maxPrice ? `حتى ${maxPrice} جنيه` : null,
      ]
        .filter(Boolean)
        .join(" • ");

      const message = details
        ? `مشتري يبحث الآن عن "${materialLabel}" (${details}) — أضف إعلانك ليصله إشعار فوري.`
        : `مشتري يبحث الآن عن "${materialLabel}" — أضف إعلانك ليصله إشعار فوري.`;

      notifiedSellersCount = await writeNotifications(
        tx,
        sellerUsers.map((u) => u.id),
        {
          eventKey: `demand-alert:${randomUUID()}`,
          type: "DEMAND_ALERT_SELLER",
          message,
          resourceType: "DemandAlert",
          resourceId: category?.id ?? interestRequest?.id ?? materialLabel,
          payload: {
            materialLabel,
            materialKey,
            categoryId: category?.id ?? null,
            categoryName: category?.name ?? null,
            condition,
            governorate,
            city,
            minPrice,
            maxPrice,
            rawQuery,
          },
        }
      );
    }

    return {
      materialLabel,
      category: category ? { id: category.id, name: category.name } : null,
      subscribedToCategory,
      interestRequestId: interestRequest?.id ?? null,
      notifiedCompaniesCount: matchingCompanies.length,
      notifiedSellersCount,
    };
  });
}
