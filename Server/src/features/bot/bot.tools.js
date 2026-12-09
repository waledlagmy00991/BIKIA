import { prisma } from "../../config/db.js";
import uploadToCloudinary from "../../utils/upload.to.cloudinary.js";
import { getMarketplaceListingsService, getListingByIdService, getCompanyListingsService } from "../Listing/read/listing.read.service.js";
import { createListingService } from "../Listing/create/listing.service.js";
import { runListingAiReview } from "../Listing/create/listing.ai.review.service.js";
import { createDemandAlertService } from "../demands/demand.service.js";
import { clearSessionMedia, getSessionMedia } from "./bot.media.store.js";

const PORT = process.env.PORT || 3000;
const SELF_API = `http://127.0.0.1:${PORT}/api`;

export const BOT_TOOL_DEFINITIONS = [
  {
    type: "function",
    function: {
      name: "search_listings",
      description:
        "Search published BIKIA fixed-price listings using AI semantic search. Use whenever the user asks for any material, price, availability, or location.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "Material or search query in Arabic or English" },
          city: { type: "string", description: "Optional city filter" },
          governorate: { type: "string", description: "Optional governorate filter" },
          condition: { type: "string", enum: ["new", "used", "scrap"], description: "Optional condition filter" },
          minPrice: { type: "number", description: "Optional minimum price in EGP" },
          maxPrice: { type: "number", description: "Optional maximum price in EGP" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_listing_details",
      description: "Get full details of a specific listing by its UUID.",
      parameters: {
        type: "object",
        properties: {
          listingId: { type: "string", description: "The listing UUID" },
        },
        required: ["listingId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_auctions",
      description: "List active or scheduled BIKIA auctions with starting/current prices and end times.",
      parameters: {
        type: "object",
        properties: {
          status: { type: "string", enum: ["ACTIVE", "SCHEDULED", "ALL"] },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_demand_alert",
      description:
        "Register a restock notification alert for a material that is currently unavailable AND notify matching supplier companies. Requires signed-in user.",
      parameters: {
        type: "object",
        properties: {
          material: { type: "string", description: "Clean material name only (e.g. 'اسمنت', 'حديد', 'copper')" },
          city: { type: "string" },
          governorate: { type: "string" },
          condition: { type: "string", enum: ["new", "used", "scrap"] },
        },
        required: ["material"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_my_account",
      description:
        "Get the signed-in user's profile, company verification status, roles, and SPX wallet balance.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_my_orders",
      description: "Get the signed-in user's company buyer and seller orders with order & shipping statuses.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_my_listings",
      description: "Get listings created by the signed-in user's company and their statuses.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_my_notifications",
      description: "Get the signed-in user's latest notifications.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "create_purchase_request",
      description:
        "Submit a real purchase request for a fixed-price listing on behalf of the signed-in buyer. Always confirm listingId and quantity first.",
      parameters: {
        type: "object",
        properties: {
          listingId: { type: "string", description: "UUID of the listing to buy" },
          quantity: { type: "number", description: "Quantity to purchase" },
          notes: { type: "string", description: "Optional note to the seller" },
        },
        required: ["listingId", "quantity"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_listing",
      description:
        "Create and AI-verify a new fixed-price listing from chat using the session's attached photos/videos. Runs AI image verification + professional proposal rewrite. Requires signed-in seller/owner with at least 1 attached photo.",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Listing title" },
          description: { type: "string", description: "Listing description" },
          categoryName: { type: "string", description: "Category (Metals, Wood, Plastics, Paper & Cardboard, Glass, Textiles, Others)" },
          condition: { type: "string", enum: ["new", "used", "scrap"] },
          totalQuantity: { type: "number" },
          unit: { type: "string", description: "Unit (ton, kg, piece, m3, etc.)" },
          price: { type: "number", description: "Price per unit in SPX/EGP" },
          city: { type: "string" },
          governorate: { type: "string" },
          fullAddress: { type: "string" },
          shippingResponsibility: { type: "string", enum: ["BUYER", "SELLER", "PLATFORM"] },
        },
        required: ["title", "categoryName", "condition", "totalQuantity", "unit", "price", "city"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "navigate_to",
      description:
        "Provide a direct button to open a BIKIA page (e.g. /listings, /listings/create, /auctions, /dashboard, /dashboard?section=profile, /login).",
      parameters: {
        type: "object",
        properties: {
          path: { type: "string", description: "Internal app path starting with /" },
          label: { type: "string", description: "Short button label in the user's language" },
        },
        required: ["path", "label"],
      },
    },
  },
];

function authRequiredResult(actionButtons) {
  actionButtons.push({ id: "nav-login", label: "تسجيل الدخول / Sign in", href: "/login" });
  return {
    ok: false,
    error: "AUTH_REQUIRED",
    message: "User is not signed in. Politely tell them to sign in first using the Sign in button.",
  };
}

export async function executeBotTool(name, args = {}, { sessionId, account, actionButtons }) {
  try {
    switch (name) {
      case "search_listings": {
        const items = await getMarketplaceListingsService({
          q: args.query ?? "",
          city: args.city ?? "",
          governorate: args.governorate ?? "",
          condition: args.condition ?? "",
          minPrice: args.minPrice,
          maxPrice: args.maxPrice,
        });
        const top = items.slice(0, 6);
        for (const item of top.slice(0, 3)) {
          actionButtons.push({
            id: `listing-${item.id}`,
            label: item.title.slice(0, 32),
            href: `/listings/${item.id}`,
          });
        }
        return {
          ok: true,
          count: items.length,
          listings: top.map((l) => ({
            id: l.id,
            title: l.title,
            category: l.category?.name ?? null,
            price: l.price,
            unit: l.unit,
            availableQuantity: l.availableQuantity,
            minimumOrder: l.minimumOrder,
            condition: l.condition,
            location: l.location,
            company: l.company?.name ?? null,
          })),
        };
      }

      case "get_listing_details": {
        const listing = await getListingByIdService(args.listingId);
        actionButtons.push({
          id: `listing-${listing.id}`,
          label: listing.title.slice(0, 32),
          href: `/listings/${listing.id}`,
        });
        return {
          ok: true,
          listing: {
            id: listing.id,
            title: listing.title,
            description: listing.description,
            category: listing.category?.name ?? null,
            price: listing.price,
            unit: listing.unit,
            availableQuantity: listing.availableQuantity,
            minimumOrder: listing.minimumOrder,
            condition: listing.condition,
            location: listing.location,
            specification: listing.specification,
            company: listing.company?.name ?? null,
          },
        };
      }

      case "list_auctions": {
        const statusFilter =
          args.status === "ACTIVE"
            ? ["ACTIVE"]
            : args.status === "SCHEDULED"
              ? ["SCHEDULED"]
              : ["ACTIVE", "SCHEDULED"];

        const auctions = await prisma.auction.findMany({
          where: { status: { in: statusFilter } },
          orderBy: [{ startsAt: "asc" }],
          take: 6,
          include: {
            listing: {
              select: { title: true, unit: true, availableQuantity: true, city: true, governorate: true },
            },
          },
        });

        for (const a of auctions.slice(0, 3)) {
          actionButtons.push({
            id: `auction-${a.id}`,
            label: (a.listing?.title || "Auction").slice(0, 32),
            href: `/auctions/${a.id}`,
          });
        }
        return {
          ok: true,
          count: auctions.length,
          auctions: auctions.map((a) => ({
            id: a.id,
            title: a.listing?.title ?? "Auction",
            status: a.status,
            startingPrice: Number(a.startingPrice),
            depositAmount: Number(a.depositAmount ?? 0),
            startsAt: a.startsAt,
            endsAt: a.endsAt,
            location: [a.listing?.city, a.listing?.governorate].filter(Boolean).join(", "),
          })),
        };
      }

      case "create_demand_alert": {
        if (!account?.user_id) return authRequiredResult(actionButtons);
        const result = await createDemandAlertService({
          userId: account.user_id,
          companyId: account.company_id ?? null,
          payload: {
            material_label: args.material,
            raw_query: args.material,
            city: args.city ?? null,
            governorate: args.governorate ?? null,
            condition: args.condition ?? null,
          },
        });
        return { ok: true, ...result };
      }

      case "get_my_account": {
        if (!account?.user_id) return authRequiredResult(actionButtons);
        const user = await prisma.user.findUnique({
          where: { id: account.user_id },
          select: {
            name: true,
            email: true,
            roles: { select: { name: true } },
            company: {
              select: {
                name: true,
                verificationStatus: true,
                wallet: { select: { balance: true, lockedBalance: true } },
              },
            },
          },
        });
        actionButtons.push({ id: "nav-profile", label: "Profile / الملف الشخصي", href: "/dashboard?section=profile" });
        return {
          ok: true,
          user: {
            name: user?.name,
            email: user?.email,
            roles: (user?.roles || []).map((r) => r.name),
            companyName: user?.company?.name ?? null,
            verificationStatus: user?.company?.verificationStatus ?? null,
            walletBalance: user?.company?.wallet ? Number(user.company.wallet.balance) : 0,
            lockedBalance: user?.company?.wallet ? Number(user.company.wallet.lockedBalance) : 0,
          },
        };
      }

      case "get_my_orders": {
        if (!account?.company_id) return authRequiredResult(actionButtons);
        const orders = await prisma.order.findMany({
          where: {
            OR: [{ buyerCompanyId: account.company_id }, { sellerCompanyId: account.company_id }],
          },
          orderBy: { createdAt: "desc" },
          take: 6,
          select: {
            id: true,
            status: true,
            shippingStatus: true,
            totalAmount: true,
            buyerCompanyId: true,
            createdAt: true,
            listing: { select: { title: true } },
          },
        });
        actionButtons.push({ id: "nav-dashboard", label: "Dashboard / لوحة التحكم", href: "/dashboard" });
        return {
          ok: true,
          count: orders.length,
          orders: orders.map((o) => ({
            id: o.id,
            role: o.buyerCompanyId === account.company_id ? "buyer" : "seller",
            listingTitle: o.listing?.title ?? null,
            status: o.status,
            shippingStatus: o.shippingStatus,
            totalAmount: Number(o.totalAmount),
            createdAt: o.createdAt,
          })),
        };
      }

      case "get_my_listings": {
        if (!account?.company_id) return authRequiredResult(actionButtons);
        const listings = await getCompanyListingsService(account.company_id);
        actionButtons.push({ id: "nav-create", label: "+ Create Listing", href: "/listings/create" });
        return {
          ok: true,
          count: listings.length,
          listings: listings.slice(0, 8).map((l) => ({
            id: l.id,
            title: l.title,
            status: l.status,
            price: l.price,
            unit: l.unit,
            availableQuantity: l.availableQuantity,
          })),
        };
      }

      case "get_my_notifications": {
        if (!account?.user_id) return authRequiredResult(actionButtons);
        const items = await prisma.userNotification.findMany({
          where: { userId: account.user_id },
          orderBy: { createdAt: "desc" },
          take: 8,
          select: { type: true, message: true, isRead: true, createdAt: true },
        });
        return { ok: true, count: items.length, notifications: items };
      }

      case "create_purchase_request": {
        if (!account?.token) return authRequiredResult(actionButtons);
        const res = await fetch(`${SELF_API}/purchase-requests`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${account.token}`,
          },
          body: JSON.stringify({
            listingId: args.listingId,
            quantity: Number(args.quantity),
            ...(args.notes ? { notes: String(args.notes) } : {}),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: data?.message || data?.error || "Could not create purchase request" };
        }
        actionButtons.push({ id: "nav-orders", label: "Dashboard / طلباتي", href: "/dashboard" });
        return { ok: true, message: "Purchase request submitted successfully", data: data?.data ?? data };
      }

      case "create_listing": {
        if (!account?.user_id || !account?.company_id) return authRequiredResult(actionButtons);

        const { images, videos } = getSessionMedia(sessionId);
        if (images.length === 0) {
          return {
            ok: false,
            error: "MEDIA_REQUIRED",
            message: "No photos attached yet. Ask the user to attach at least 1 photo (and optional video) using the paperclip 📎 button in the chat box.",
          };
        }

        // Resolve category by name or Arabic hint
        const activeCategories = await prisma.materialCategory.findMany({
          where: { isActive: true, eligibility: "ALLOWED" },
          select: { id: true, name: true },
        });
        const catHint = `${args.categoryName ?? ""} ${args.title ?? ""}`.toLowerCase();
        const hintMap = [
          ["metals", /metal|iron|steel|copper|alumin|حديد|نحاس|الومنيوم|معادن|صلب/i],
          ["wood", /wood|timber|pallet|خشب|بالتات/i],
          ["plastics", /plastic|pet|hdpe|pp|بلاستيك|بلاستك/i],
          ["paper & cardboard", /paper|cardboard|kraft|ورق|كرتون/i],
          ["glass", /glass|زجاج|ازاز/i],
          ["textiles", /textile|fabric|cotton|قماش|نسيج/i],
        ];
        let matchedCat = activeCategories.find((c) => c.name.toLowerCase() === String(args.categoryName ?? "").trim().toLowerCase());
        if (!matchedCat) {
          for (const [target, re] of hintMap) {
            if (re.test(catHint)) {
              matchedCat = activeCategories.find((c) => c.name.toLowerCase() === target);
              if (matchedCat) break;
            }
          }
        }
        if (!matchedCat) matchedCat = activeCategories.find((c) => c.name.toLowerCase() === "others") || activeCategories[0];
        if (!matchedCat) return { ok: false, error: "No active material categories available" };

        const uploadedImages = await Promise.all(images.map((img) => uploadToCloudinary(img)));
        const uploadedVideos = await Promise.all(videos.map((vid) => uploadToCloudinary(vid)));

        const listingData = {
          title: String(args.title || "").trim(),
          description: String(args.description || args.title || "").trim(),
          categoryId: matchedCat.id,
          condition: String(args.condition || "used").toLowerCase(),
          type: "FIXED",
          salesMethod: "FIXED_PRICE",
          totalQuantity: Number(args.totalQuantity),
          unit: String(args.unit || "ton").trim(),
          price: Number(args.price),
          city: String(args.city || "Cairo").trim(),
          governorate: String(args.governorate || args.city || "Cairo").trim(),
          fullAddress: String(args.fullAddress || `${args.city || "Cairo"}, Egypt`).trim(),
          shippingResponsibility: ["BUYER", "SELLER", "PLATFORM"].includes(String(args.shippingResponsibility).toUpperCase())
            ? String(args.shippingResponsibility).toUpperCase()
            : "BUYER",
        };

        const aiReview = await runListingAiReview({
          data: listingData,
          categoryName: matchedCat.name,
          rawImages: images,
          rawVideos: videos,
        });

        const created = await createListingService({
          data: listingData,
          userId: account.user_id,
          companyId: account.company_id,
          media: { images: uploadedImages, videos: uploadedVideos },
          aiReview,
        });

        clearSessionMedia(sessionId);

        if (created.status === "PUBLISHED") {
          actionButtons.push({
            id: `listing-${created.id}`,
            label: created.title.slice(0, 32),
            href: `/listings/${created.id}`,
          });
        } else {
          actionButtons.push({
            id: "nav-my-listings",
            label: "إعلاناتي / My Listings",
            href: "/dashboard?section=listings",
          });
        }

        return {
          ok: true,
          id: created.id,
          status: created.status,
          title: created.title,
          description: created.description,
          price: Number(created.price),
          unit: created.unit,
          totalQuantity: Number(created.totalQuantity),
          aiReason: created.aiReview?.reason ?? null,
        };
      }

      case "navigate_to": {
        const safePath = String(args.path ?? "/listings").startsWith("/") ? String(args.path) : "/listings";
        const label = String(args.label ?? "Open").slice(0, 40);
        actionButtons.push({ id: `nav-${Date.now()}`, label, href: safePath });
        return { ok: true, path: safePath, label };
      }

      default:
        return { ok: false, error: `Unknown tool: ${name}` };
    }
  } catch (err) {
    return { ok: false, error: err?.message || "Tool execution failed" };
  }
}
