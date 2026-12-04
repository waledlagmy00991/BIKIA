
import { createHash } from "node:crypto";
import bcryptjs from "bcryptjs";
import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generate.error.js";
import {
    notifyCompanyOwners,
    notifyUser,
} from "../../notifications/user.notification.service.js";
import { generateAccessToken, generateRefreshToken } from "../../../utils/generate.jwt.js";
import { hashRefreshToken } from "../../../utils/hashing.js";
import { resolveInvitationRoleTransition } from "../../../utils/role.policy.js";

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
        let membershipChange = "ADDED";
        let previousCompanyId = null;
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
            membershipChange = "ROLE_UPDATED";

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
            if (confirmTransfer === false) {
                throw generateError("Company transfer was not approved", 409);
            }

            const oldCompanyId = existingUser.companyId;
            previousCompanyId = oldCompanyId;
            const oldCompanyVerified = existingUser.company?.verificationStatus === "VERIFIED";
            if (oldCompanyId && confirmTransfer !== true) {
                throw generateError(
                    confirmTransfer === false
                        ? "Company transfer was not approved"
                        : "Explicit confirmation is required to transfer companies",
                    409
                );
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

        const membershipType = membershipChange === "ROLE_UPDATED"
            ? "COMPANY_MEMBER_ROLE_UPDATED"
            : "COMPANY_MEMBER_ADDED";
        const membershipMessage = membershipChange === "ROLE_UPDATED"
            ? "Your company role was updated."
            : "Your company membership was updated.";
        const membershipNotification = {
            eventKey: `company-member-change:${invitation.id}`,
            type: membershipType,
            message: membershipMessage,
            resourceType: "Company",
            resourceId: invitation.companyId,
        };
        await notifyUser(tx, user.id, membershipNotification);
        await notifyCompanyOwners(tx, invitation.companyId, membershipNotification);

        if (previousCompanyId) {
            await notifyCompanyOwners(tx, previousCompanyId, {
                eventKey: `company-member-removed:${invitation.id}`,
                type: "COMPANY_MEMBER_REMOVED",
                message: "A user was removed from your company.",
                resourceType: "Company",
                resourceId: previousCompanyId,
            });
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
