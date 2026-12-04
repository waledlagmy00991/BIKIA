import asyncWrapper from "../../../middlewares/async.wrapper.js";
import { randomUUID } from "node:crypto";
import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generate.error.js";
import { validateRoleCombination } from "../../../utils/role.policy.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OWNER_ASSIGNABLE_ROLES = new Set(["SELLER", "BUYER", "ADMIN"]);
const ADMIN_ASSIGNABLE_ROLES = new Set(["SELLER", "BUYER"]);

const toListingCard = (l) => ({
  id: l.id,
  title: l.title,
  price: l.price?.toString?.() ?? l.price,
  status: l.status,
  createdAt: l.createdAt,
  image: l.media?.[0]?.url ?? null,
});

const serializeMember = (m) => ({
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
  listingsCount: m._count?.createdListings ?? 0,
  listings: (m.createdListings ?? []).map(toListingCard),
});

const listCompanyMembers = asyncWrapper(async (req, res) => {
  const members = await prisma.user.findMany({
    where: {
      companyId: req.userData.companyId,
      status: { not: "INACTIVE" },
    },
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
      members: members.map(serializeMember),
    },
  });
});

const requireValidMemberTarget = async (req) => {
  const { memberId } = req.params;
  if (typeof memberId !== "string" || !UUID_PATTERN.test(memberId)) {
    throw generateError("memberId must be a valid UUID", 400);
  }
  if (memberId === req.userData.userId) {
    throw generateError("You cannot modify your own permissions", 403);
  }

  const targetUser = await prisma.user.findFirst({
    where: {
      id: memberId,
      companyId: req.userData.companyId,
      status: { not: "INACTIVE" },
    },
    include: {
      roles: { select: { id: true, name: true } },
      company: { select: { name: true } },
    },
  });

  if (!targetUser) {
    throw generateError("Company member not found", 404);
  }

  const actorRoles = req.userData.roles ?? [];
  const actorIsOwner = actorRoles.includes("OWNER");
  const targetRoleNames = targetUser.roles.map((r) => r.name);

  if (targetRoleNames.includes("OWNER")) {
    throw generateError("Company owner permissions cannot be modified", 403);
  }
  if (!actorIsOwner && targetRoleNames.includes("ADMIN")) {
    throw generateError("Only the company owner can manage admins", 403);
  }

  return { targetUser, actorIsOwner };
};

const updateCompanyMember = asyncWrapper(async (req, res) => {
  const { targetUser, actorIsOwner } = await requireValidMemberTarget(req);
  const { name, email, role, roleName, roles: rawRoles } = req.body ?? {};
  const requestedRoleInput = rawRoles !== undefined ? rawRoles : (roleName ?? role);

  const updates = {};

  if (name !== undefined) {
    const trimmedName = String(name).trim();
    if (!trimmedName || trimmedName.length > 120) {
      throw generateError("Member name must be between 1 and 120 characters", 400);
    }
    updates.name = trimmedName;
  }

  if (email !== undefined) {
    const normalizedEmail = String(email).trim().toLowerCase();
    if (!EMAIL_PATTERN.test(normalizedEmail)) {
      throw generateError("Please provide a valid email address", 400);
    }
    if (normalizedEmail !== targetUser.email) {
      const existing = await prisma.user.findUnique({
        where: { email: normalizedEmail },
        select: { id: true },
      });
      if (existing && existing.id !== targetUser.id) {
        throw generateError("An account with this email already exists", 409);
      }
      updates.email = normalizedEmail;
    }
  }

  if (requestedRoleInput !== undefined) {
    const expanded = Array.isArray(requestedRoleInput)
      ? requestedRoleInput
      : String(requestedRoleInput).trim().toUpperCase() === "SELLER_BUYER"
        ? ["SELLER", "BUYER"]
        : [requestedRoleInput];
    const validatedRoles = validateRoleCombination(expanded);
    const allowedSet = actorIsOwner ? OWNER_ASSIGNABLE_ROLES : ADMIN_ASSIGNABLE_ROLES;
    for (const roleItem of validatedRoles) {
      if (!allowedSet.has(roleItem)) {
        throw generateError("You are not allowed to assign this role", 403);
      }
    }
    const roleRecords = await Promise.all(
      validatedRoles.map((name) =>
        prisma.role.findUnique({
          where: { name },
          select: { id: true },
        })
      )
    );
    if (roleRecords.some((item) => !item)) {
      throw generateError("Invalid role", 400);
    }
    updates.roles = { set: roleRecords.map((item) => ({ id: item.id })) };
  }

  if (Object.keys(updates).length === 0) {
    throw generateError("No valid member updates were provided", 400);
  }

  const updated = await prisma.user.update({
    where: { id: targetUser.id },
    data: updates,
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
    },
  });

  return res.status(200).json({
    success: true,
    message: "Company member updated successfully",
    data: {
      member: serializeMember(updated),
    },
  });
});

const removeCompanyMember = asyncWrapper(async (req, res) => {
  const { targetUser } = await requireValidMemberTarget(req);
  const freshCompany = await prisma.$transaction(async (tx) => {
    const contactConflict = await tx.company.findFirst({
      where: { OR: [{ email: targetUser.email }, { phone: targetUser.phone }] },
      select: { id: true },
    });
    const fallbackContact = `account-${randomUUID()}`;
    const company = await tx.company.create({
      data: {
        name: targetUser.name,
        email: contactConflict ? `${fallbackContact}@accounts.bikia.invalid` : targetUser.email,
        phone: contactConflict ? fallbackContact : targetUser.phone,
        country: "",
        city: "",
        street: "",
        status: "unverified",
        verificationStatus: "NOT_SUBMITTED",
      },
      select: { id: true },
    });
    const ownerRole = await tx.role.findUnique({ where: { name: "OWNER" }, select: { id: true } });
    if (!ownerRole) throw generateError("Owner role is unavailable", 500);

    await tx.invitation.updateMany({
      where: { companyId: req.userData.companyId, invitedById: targetUser.id, status: "PENDING" },
      data: { status: "REVOKED" },
    });
    await tx.user.update({
      where: { id: targetUser.id },
      data: {
        companyId: company.id,
        roles: { set: [{ id: ownerRole.id }] },
        refreshToken: null,
      },
    });
    return company;
  });

  return res.status(200).json({
    success: true,
    message: "Member detached and reset to a new unverified Owner account",
    data: { id: targetUser.id, companyId: freshCompany.id, roles: ["OWNER"], verificationStatus: "NOT_SUBMITTED" },
  });
});

export { listCompanyMembers, updateCompanyMember, removeCompanyMember };
