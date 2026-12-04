
import { createHash, randomUUID } from "node:crypto";
import bcryptjs from "bcryptjs";
import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generate.error.js";
import { generateAccessToken, generateRefreshToken } from "../../../utils/generate.jwt.js";
import { hashRefreshToken } from "../../../utils/hashing.js";
import { resolveInvitationRoleTransition } from "../../../utils/role.policy.js";
import { cancelAuctionInTransaction } from "../../auction/auction.lifecycle.service.js";
import { notifyUser } from "../../notifications/user.notification.service.js";

const createFreshOwnerCompany = async (tx, member) => {
    const contactConflict = await tx.company.findFirst({
        where: { OR: [{ email: member.email }, { phone: member.phone }] },
        select: { id: true },
    });
    const fallbackContact = `account-${randomUUID()}`;

    return tx.company.create({
        data: {
            name: member.name,
            email: contactConflict ? `${fallbackContact}@accounts.bikia.invalid` : member.email,
            phone: contactConflict ? fallbackContact : member.phone,
            country: "",
            city: "",
            street: "",
            status: "unverified",
            verificationStatus: "NOT_SUBMITTED",
        },
        select: { id: true },
    });
};

// Complete invitation
const completeInvitationService = async ({
    token,
    name,
    phone,
    password,
    confirmTransfer,
}) => {
    //Validate the token
    if (!token) {
        throw generateError("Invitation token is required", 400);
    }

    const tokenHash = createHash("sha256")
        .update(token)
        .digest("hex");


    return await prisma.$transaction(async (tx) => {

        const invitation = await tx.invitation.findUnique({
            where: {
                token: tokenHash,
            },
            include: {
                company: true,
                role: true,
            },
        });


        if (!invitation)
            throw generateError("Invalid invitation token", 404);

        if (
            invitation.company.isPlatformAccount ||
            ["SITE_ADMIN", "SUPPORT_TEAM"].includes(invitation.role.name)
        ) {
            throw generateError("Platform companies and roles cannot use company invitations", 403);
        }

        if (invitation.status !== "PENDING")
            throw generateError(
                "This invitation is no longer pending",
                400
            );


        if (invitation.expiresAt <= new Date())
            throw generateError("Invitation has expired", 400);


        if (invitation.company.verificationStatus !== "VERIFIED")
            throw generateError("The inviting company is not verified", 403);


        const now = new Date();
        const claimedInvitation = await tx.invitation.updateMany({
            where: {
                id: invitation.id,
                status: "PENDING",
                expiresAt: {
                    gt: now,
                },
            },
            data: {
                status: "ACCEPTED",
                acceptedAt: now,
            },
        });
        // to prevent race condition (tow requests on the same time), we check if the invitation was actually updated
        if (claimedInvitation.count !== 1) {
            throw generateError(
                "Invitation is no longer available",
                409
            );
        }


        // Find the invited user, if they already have an account
        const existingUser = await tx.user.findUnique({
            where: {
                email: invitation.email,
            },
            include: {
                company: {
                    select: {
                        id: true,
                        verificationStatus: true,
                        isPlatformAccount: true,
                    },
                },
                roles: {
                    select: { id: true, name: true },
                },
            },
        });

        if (existingUser?.roles.some((role) => role.name === "SITE_ADMIN")) {
            throw generateError("SITE_ADMIN users cannot be assigned through company invitations", 403);
        }

        let user;
        // 1- New user
        if (!existingUser) {
            if (!name?.trim() || !phone?.trim() || !password)
                throw generateError("Name, phone and password are required", 400);


            const hashedPassword = await bcryptjs.hash(password, 12);

            user = await tx.user.create({
                data: {
                    name: name.trim(),
                    email: invitation.email,
                    phone: phone.trim(),
                    password: hashedPassword,
                    status: "ACTIVE",
                    company: {
                        connect: {
                            id: invitation.companyId,
                        },
                    },
                    roles: {
                        connect: {
                            id: invitation.roleId,
                        },
                    },
                },
                select: {
                    id: true,
                    name: true,
                    email: true,
                    phone: true,
                    status: true,
                },
            });
        }

        // 2- Existing user in the invited company
        else if (existingUser.companyId === invitation.companyId) {
            const existingRoleNames = existingUser.roles.map((role) => role.name);
            const transition = resolveInvitationRoleTransition({
                sameCompany: true,
                existingRoleNames,
                invitedRoleName: invitation.role.name,
            });

            await tx.user.update({
                where: {
                    id: existingUser.id,
                },
                data: {
                    status: "ACTIVE",
                    roles: transition.mode === "SET"
                        ? { set: [{ id: invitation.roleId }] }
                        : { connect: { id: invitation.roleId } },
                },
            });

            user = {
                id: existingUser.id,
                name: existingUser.name,
                email: existingUser.email,
                phone: existingUser.phone,
                status: "ACTIVE",
            };
        }

        // 3- Existing user belongs to another company (or has no company)
        else {
            const oldCompanyId = existingUser.companyId;
            const oldCompanyVerified = existingUser.company?.verificationStatus === "VERIFIED";
            const ownerCompanyReset = Boolean(
                invitation.role.name === "OWNER" &&
                existingUser.roles.some(({ name }) => name === "OWNER") &&
                existingUser.company &&
                !existingUser.company.isPlatformAccount
            );
            if (
                (ownerCompanyReset && confirmTransfer !== true) ||
                (!ownerCompanyReset && confirmTransfer === false)
            ) {
                throw generateError("Company transfer was not approved", 409);
            }

            if (ownerCompanyReset && oldCompanyId) {
                const unresolvedSellerOrder = await tx.order.findFirst({
                    where: {
                        sellerCompanyId: oldCompanyId,
                        status: { in: ["ESCROW", "DISPUTED"] },
                    },
                    select: { id: true },
                });
                if (unresolvedSellerOrder) {
                    throw generateError("Resolve the previous company's active paid orders before accepting this Owner invitation", 409);
                }

                const [ownerRole, previousMembers] = await Promise.all([
                    tx.role.findUnique({ where: { name: "OWNER" }, select: { id: true } }),
                    tx.user.findMany({
                        where: { companyId: oldCompanyId, id: { not: existingUser.id } },
                        select: { id: true, name: true, email: true, phone: true },
                    }),
                ]);

                if (!ownerRole) throw generateError("Owner role is not configured", 500);

                const memberEmails = new Set(previousMembers.map(({ email }) => email));
                const memberPhones = new Set(previousMembers.map(({ phone }) => phone));
                const oldCompany = await tx.company.findUnique({
                    where: { id: oldCompanyId },
                    select: { email: true, phone: true },
                });
                const archivedContact = `closed-${randomUUID()}`;
                const archiveCompanyContact = {};
                if (oldCompany && memberEmails.has(oldCompany.email)) {
                    archiveCompanyContact.email = `${archivedContact}@accounts.bikia.invalid`;
                }
                if (oldCompany && memberPhones.has(oldCompany.phone)) {
                    archiveCompanyContact.phone = archivedContact;
                }

                await tx.company.update({
                    where: { id: oldCompanyId },
                    data: {
                        ...archiveCompanyContact,
                        status: "INACTIVE",
                        verificationStatus: "NOT_SUBMITTED",
                    },
                });
                await tx.invitation.updateMany({
                    where: { companyId: oldCompanyId, status: "PENDING" },
                    data: { status: "REVOKED" },
                });

                await tx.$queryRaw`SELECT "id" FROM "Listing" WHERE "companyId" = ${oldCompanyId}::uuid ORDER BY "id" FOR UPDATE`;
                const previousListings = await tx.listing.findMany({
                    where: { companyId: oldCompanyId },
                    select: { id: true, auction: { select: { id: true, status: true } } },
                });
                for (const listing of previousListings) {
                    const auction = listing.auction;
                    if (auction && [
                        "SCHEDULED",
                        "ACTIVE",
                        "ENDED",
                        "AWAITING_WINNER_PAYMENT",
                        "OFFERED_TO_SECOND_BIDDER",
                    ].includes(auction.status)) {
                        await cancelAuctionInTransaction(tx, {
                            auctionId: auction.id,
                            reason: "OWNER_COMPANY_TRANSFER",
                            now,
                        });
                    }
                }
                const openRequests = await tx.purchaseRequest.findMany({
                    where: {
                        listingId: { in: previousListings.map(({ id }) => id) },
                        status: { in: ["PENDING", "APPROVED", "PRICE_CHANGE_PENDING"] },
                    },
                    include: { order: { select: { id: true, status: true } } },
                });
                for (const request of openRequests) {
                    if (request.order && request.order.status !== "AWAITING_PAYMENT") {
                        throw generateError("The previous company has an order that must be resolved before ownership transfer", 409);
                    }
                    if (request.inventoryReserved) {
                        const released = await tx.listing.updateMany({
                            where: {
                                id: request.listingId,
                                reservedQuantity: { gte: request.requestedQuantity },
                            },
                            data: {
                                availableQuantity: { increment: request.requestedQuantity },
                                reservedQuantity: { decrement: request.requestedQuantity },
                            },
                        });
                        if (released.count !== 1) {
                            throw generateError("Reserved inventory is inconsistent", 409);
                        }
                    }
                    if (request.order) {
                        await tx.order.update({
                            where: { id: request.order.id },
                            data: { status: "CANCELLED" },
                        });
                    }
                    await tx.purchaseRequest.update({
                        where: { id: request.id },
                        data: {
                            status: "CANCELLED",
                            inventoryReserved: false,
                            respondedAt: now,
                            responseReason: "The seller company closed after an ownership transfer.",
                        },
                    });
                    await notifyUser(tx, request.buyerUserId, {
                        eventKey: `owner-company-transfer:${oldCompanyId}:request:${request.id}`,
                        type: "PURCHASE_REQUEST_CANCELLED",
                        message: "Your purchase request was cancelled because the seller company closed.",
                        resourceType: "PurchaseRequest",
                        resourceId: request.id,
                    });
                }
                await tx.listing.updateMany({
                    where: {
                        companyId: oldCompanyId,
                        status: { notIn: ["SOLD", "ARCHIVED"] },
                    },
                    data: { status: "ARCHIVED" },
                });

                for (const member of previousMembers) {
                    const freshCompany = await createFreshOwnerCompany(tx, member);
                    await tx.user.update({
                        where: { id: member.id },
                        data: {
                            companyId: freshCompany.id,
                            roles: { set: [{ id: ownerRole.id }] },
                        },
                    });
                }

            }

            // Move the user to the inviting company and assign the invited role
            const transferredUser = await tx.user.update({
                where: {
                    id: existingUser.id,
                },
                data: {
                    companyId: invitation.companyId,
                    status: "ACTIVE",
                    verifyMailToken: null,
                    roles: {
                        set: [
                            {
                                id: invitation.roleId,
                            },
                        ],
                    },
                },
                select: {
                    id: true,
                    name: true,
                    email: true,
                    phone: true,
                    status: true,
                },
            });

            // Deactivate the previous unverified company only if it has no remaining users
            if (oldCompanyId && !oldCompanyVerified) {
                const remainingUsers = await tx.user.count({
                    where: {
                        companyId: oldCompanyId,
                    },
                });

                if (remainingUsers === 0) {
                    await tx.company.update({
                        where: {
                            id: oldCompanyId,
                        },
                        data: {
                            status: "INACTIVE",
                        },
                    });
                }
            }

            user = transferredUser;
        }
  
        const refreshedUser = await tx.user.findUnique({
            where: { id: user.id },
            include: {
                company: {
                    select: {
                        id: true,
                        name: true,
                        status: true,
                        verificationStatus: true,
                    },
                },
                roles: { select: { name: true } },
            },
        });

        const mergedRoles = refreshedUser.roles.map((r) => r.name);
        const payload = {
            userId: refreshedUser.id,
            companyId: refreshedUser.companyId,
            roles: mergedRoles,
        };
        const accessToken = await generateAccessToken(payload);
        const refreshToken = await generateRefreshToken({ id: refreshedUser.id });
        const hashedRefreshToken = await hashRefreshToken(refreshToken);

        await tx.user.update({
            where: { id: refreshedUser.id },
            data: { refreshToken: hashedRefreshToken },
        });

        // Return safe response data
        return {
            message: "Invitation completed successfully",
            accessToken,
            refreshToken,
            user: {
                id: refreshedUser.id,
                name: refreshedUser.name,
                email: refreshedUser.email,
                phone: refreshedUser.phone,
                status: refreshedUser.status,
                roles: mergedRoles,
            },
            company: refreshedUser.company,
            role: invitation.role.name,
            roles: mergedRoles,
        };
    });
};

export default completeInvitationService;
