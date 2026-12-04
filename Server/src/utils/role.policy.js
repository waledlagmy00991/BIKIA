import generateError from "./generate.error.js";

const TRADE_ROLES = new Set(["SELLER", "BUYER"]);
const EXCLUSIVE_ROLES = new Set(["OWNER", "ADMIN", "SITE_ADMIN", "SUPPORT_TEAM"]);

const normalizeRoleNames = (roles) => {
    const raw = Array.isArray(roles) ? roles : [roles];
    return [...new Set(raw.map((item) => String(item ?? "").trim().toUpperCase()).filter(Boolean))];
};

const validateRoleCombination = (roles) => {
    const names = normalizeRoleNames(roles);
    if (!names.length) {
        throw generateError("At least one role is required", 400);
    }

    if (names.length > 1) {
        const hasExclusive = names.some((name) => EXCLUSIVE_ROLES.has(name));
        if (hasExclusive || !names.every((name) => TRADE_ROLES.has(name))) {
            throw generateError(
                "OWNER and ADMIN roles cannot be combined with SELLER, BUYER, or other roles because they already include full selling and buying permissions",
                400
            );
        }
    }

    return names;
};

const resolveInvitationRoleTransition = ({
    sameCompany,
    existingRoleNames = [],
    invitedRoleName,
}) => {
    const existing = normalizeRoleNames(existingRoleNames);
    const invited = String(invitedRoleName ?? "").trim().toUpperCase();

    if (!invited) {
        throw generateError("Invalid role", 400);
    }

    if (!sameCompany || !existing.length) {
        return { mode: "SET", nextRoles: [invited] };
    }

    if (existing.includes(invited)) {
        throw generateError("This user already has this role", 400);
    }

    if (existing.some((role) => EXCLUSIVE_ROLES.has(role)) && TRADE_ROLES.has(invited)) {
        throw generateError(
            "Owners and admins already have full selling and buying permissions and cannot also hold SELLER or BUYER roles",
            400
        );
    }

    if (EXCLUSIVE_ROLES.has(invited)) {
        return { mode: "SET", nextRoles: [invited] };
    }

    const nextRoles = validateRoleCombination([...existing, invited]);
    return { mode: "MERGE", nextRoles };
};

export {
    EXCLUSIVE_ROLES,
    TRADE_ROLES,
    normalizeRoleNames,
    validateRoleCombination,
    resolveInvitationRoleTransition,
};
