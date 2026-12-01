import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generate.error.js";
import { writeAdminAudit } from "../admin.audit.service.js";

// ==================== CREATE CATEGORY ====================

export const createCategoryService = async (data, actorId) => {

    const { name, description, eligibility, parentCategoryId } = data;

    if (!name || !name.trim()) {
        throw generateError("Category name is required", 400);
    }

    return prisma.$transaction(async (tx) => {
        if (parentCategoryId) {
            const parentCategory = await tx.materialCategory.findUnique({
                where: { id: parentCategoryId }
            });

            if (!parentCategory) {
                throw generateError("Parent category not found", 404);
            }

            if (parentCategory.parentCategoryId !== null) {
                throw generateError("Only main categories can have subcategories", 400);
            }

            if (!parentCategory.isActive) {
                throw generateError("Parent category is inactive", 400);
            }
        }

        const existingCategory = await tx.materialCategory.findFirst({
            where: {
                name: {
                    equals: name.trim(),
                    mode: "insensitive"
                },
                parentCategoryId: parentCategoryId || null
            }
        });

        if (existingCategory) {
            throw generateError("Category already exists in this level", 409);
        }

        const category = await tx.materialCategory.create({
            data: {
                name: name.trim(),
                description,
                eligibility,
                parentCategoryId: parentCategoryId || null
            },
            include: {
                parentCategory: true,
                subCategories: true
            }
        });

        await writeAdminAudit(tx, {
            actorId,
            action: "CATEGORY_CREATED",
            resourceType: "MaterialCategory",
            resourceId: category.id,
            details: { name: category.name, eligibility: category.eligibility },
        });
        return category;
    });
};


// ==================== GET ALL CATEGORIES ====================

export const getAllCategoriesService = async (filters = {}) => {

    const { eligibility, isActive, parentCategoryId } = filters;

    const where = {};

    if (eligibility) {
        where.eligibility = eligibility;
    }

    if (isActive !== undefined) {
        where.isActive = isActive === "true";
    }

    if (parentCategoryId !== undefined) {
        where.parentCategoryId = parentCategoryId || null;
    }

    const categories = await prisma.materialCategory.findMany({
        where,
        include: {
            parentCategory: {
                select: {
                    id: true,
                    name: true
                }
            },
            subCategories: {
                orderBy: { name: "asc" }
            },
            _count: {
                select: {
                    listings: true,
                    subCategories: true
                }
            }
        },
        orderBy: { name: "asc" }
    });

    return categories;
};


// ==================== GET CATEGORY BY ID ====================

export const getCategoryByIdService = async (id) => {

    const category = await prisma.materialCategory.findUnique({
        where: { id },
        include: {
            parentCategory: true,
            subCategories: {
                include: {
                    _count: {
                        select: {
                            listings: true
                        }
                    }
                }
            },
            _count: {
                select: {
                    listings: true,
                    subCategories: true
                }
            }
        }
    });

    if (!category) {
        throw generateError("Category not found", 404);
    }

    return category;
};


// ==================== UPDATE CATEGORY ====================

export const updateCategoryService = async (id, data, actorId) => {

    const { name, description, eligibility, parentCategoryId } = data;

    return prisma.$transaction(async (tx) => {
        const category = await tx.materialCategory.findUnique({
            where: { id },
            include: { subCategories: true }
        });

        if (!category) {
            throw generateError("Category not found", 404);
        }

        if (name !== undefined && !name.trim()) {
            throw generateError("Category name cannot be empty", 400);
        }

        const newParentId = parentCategoryId === undefined
            ? category.parentCategoryId
            : parentCategoryId || null;

        if (newParentId === id) {
            throw generateError("Category cannot be its own parent", 400);
        }

        if (newParentId && category.subCategories.length > 0) {
            throw generateError(
                "Category with subcategories cannot become a subcategory",
                400
            );
        }

        if (newParentId) {
            const parentCategory = await tx.materialCategory.findUnique({
                where: { id: newParentId }
            });

            if (!parentCategory) {
                throw generateError("Parent category not found", 404);
            }

            if (parentCategory.parentCategoryId !== null) {
                throw generateError("Only main categories can be parents", 400);
            }

            if (!parentCategory.isActive) {
                throw generateError("Parent category is inactive", 400);
            }
        }

        // Check duplicate name
        const existingCategory = await tx.materialCategory.findFirst({
            where: {
                id: { not: id },
                name: {
                    equals: (name ?? category.name).trim(),
                    mode: "insensitive"
                },
                parentCategoryId: newParentId
            }
        });

        if (existingCategory) {
            throw generateError("Category already exists in this level", 409);
        }

        const updatedCategory = await tx.materialCategory.update({
            where: { id },
            data: {
                ...(name !== undefined && { name: name.trim() }),
                ...(description !== undefined && { description }),
                ...(eligibility !== undefined && { eligibility }),
                ...(parentCategoryId !== undefined && {
                    parentCategoryId: newParentId
                })
            },
            include: {
                parentCategory: true,
                subCategories: true
            }
        });

        await writeAdminAudit(tx, {
            actorId,
            action: "CATEGORY_UPDATED",
            resourceType: "MaterialCategory",
            resourceId: id,
            details: {
                previous: {
                    name: category.name,
                    eligibility: category.eligibility,
                    parentCategoryId: category.parentCategoryId,
                },
                updated: {
                    name: updatedCategory.name,
                    eligibility: updatedCategory.eligibility,
                    parentCategoryId: updatedCategory.parentCategoryId,
                },
            },
        });
        return updatedCategory;
    });
};


// ==================== DELETE CATEGORY ====================

export const deleteCategoryService = async (id, actorId) => {

    return prisma.$transaction(async (tx) => {
        const category = await tx.materialCategory.findUnique({
            where: { id },
            include: {
                _count: {
                    select: {
                        listings: true,
                        subCategories: true
                    }
                }
            }
        });

        if (!category) {
            throw generateError("Category not found", 404);
        }

        if (category._count.listings > 0) {
            throw generateError("Cannot delete category with listings", 409);
        }

        if (category._count.subCategories > 0) {
            throw generateError("Cannot delete category with subcategories", 409);
        }

        await tx.materialCategory.delete({
            where: { id }
        });

        await writeAdminAudit(tx, {
            actorId,
            action: "CATEGORY_DELETED",
            resourceType: "MaterialCategory",
            resourceId: id,
            details: { name: category.name, eligibility: category.eligibility },
        });
        return true;
    });
};


// ==================== TOGGLE CATEGORY STATUS ====================

export const toggleCategoryStatusService = async (id, actorId) => {

    return prisma.$transaction(async (tx) => {
        const category = await tx.materialCategory.findUnique({ where: { id } });

        if (!category) {
            throw generateError("Category not found", 404);
        }

        const updatedCategory = await tx.materialCategory.update({
            where: { id },
            data: {
                isActive: !category.isActive
            }
        });

        await writeAdminAudit(tx, {
            actorId,
            action: "CATEGORY_STATUS_TOGGLED",
            resourceType: "MaterialCategory",
            resourceId: id,
            details: { previousStatus: category.isActive, isActive: updatedCategory.isActive },
        });
        return updatedCategory;
    });
};
