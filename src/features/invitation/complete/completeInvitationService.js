
import { createHash } from "node:crypto";
import bcrypt from "bcrypt";
import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generateError.js";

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

       
        if (!invitation) {
            throw generateError("Invalid invitation token", 404);
        }

        if (invitation.status !== "PENDING") {
            throw generateError(
                "This invitation is no longer pending",
                400
            );
        }

        if (invitation.expiresAt <= new Date()) {
            throw generateError("Invitation has expired", 400);
        }

        if ( invitation.company.verificationStatus !== "VERIFIED") {
            throw generateError("The inviting company is not verified",403);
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
                    select: {
                        id: true,
                    },
                },
            },
        });

        let user;

        // 1- New user
        if (!existingUser) {
            if (!name?.trim() || !phone?.trim() || !password) {
                throw generateError( "Name, phone and password are required",400);
            }

            const hashedPassword = await bcrypt.hash(password, 12);

            user = await tx.user.create({
                data: {
                    name: name.trim(),
                    email: invitation.email,
                    phone: phone.trim(),
                    password: hashedPassword,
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
        else if (existingUser.CompanyId === invitation.companyId) {
            const alreadyHasRole = existingUser.roles.some(
                (role) => role.id === invitation.roleId
            );

            if (!alreadyHasRole) {
                await tx.user.update({
                    where: {
                        id: existingUser.id,
                    },
                    data: {
                        roles: {
                            connect: {
                                id: invitation.roleId,
                            },
                        },
                    },
                });
            }

            user = {
                id: existingUser.id,
                name: existingUser.name,
                email: existingUser.email,
                phone: existingUser.phone,
                status: existingUser.status,
            };
        }

        // 3- Existing user belongs to another company
        else {
            if (existingUser.company.verificationStatus === "VERIFIED") {
                throw generateError("Cannot transfer a user from a verified company",403 );
            }

            if (confirmTransfer !== true) {
                throw generateError(confirmTransfer === false? "Company transfer was not approved"
                    : "Explicit confirmation is required to transfer companies",
                    409
                );
            }

            const oldCompanyId = existingUser.CompanyId;

            // Move the user and assign the invited role
            const transferredUser = await tx.user.update({
                where: {
                    id: existingUser.id,
                },
                data: {
                    CompanyId: invitation.companyId,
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

            // Check whether the old company has other users
            const remainingUsers = await tx.user.count({
                where: {
                    CompanyId: oldCompanyId,
                },
            });

            // Delete the old company only if it has no users
            if (remainingUsers === 0) {
                await tx.company.delete({
                    where: {
                        id: oldCompanyId,
                    },
                });
            }

            user = transferredUser;
        }

        // Mark the invitation as accepted
        await tx.invitation.update({
            where: {
                id: invitation.id,
            },
            data: {
                status: "ACCEPTED",
                acceptedAt: new Date(),
            },
        });

        // Return safe response data
        return {
            message: "Invitation completed successfully",
            user,
            company: {
                id: invitation.company.id,
                name: invitation.company.name,
            },
            role: invitation.role.name,
        };
    });
};

export { completeInvitationService };
