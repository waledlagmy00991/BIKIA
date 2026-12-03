
import asyncWrapper from "../../../middlewares/async.wrapper.js";

import {
    createCategoryService,
    getAllCategoriesService,
    getCategoryByIdService,
    updateCategoryService,
    deleteCategoryService,
    toggleCategoryStatusService
} from "./material.category.service.js";

// Create Category
export const createCategoryController = asyncWrapper(async (req, res) => {
    const categoryData = req.body;

    const category = await createCategoryService(categoryData, req.userData.userId);

    return res.status(201).json({
        success: true,
        message: "Category created successfully",
        data: category,
    });
});


// Get All Categories
export const getAllCategoriesController = asyncWrapper(async (req, res) => {

    const categories = await getAllCategoriesService(req.query);

    return res.status(200).json({
        success: true,
        message: "Categories fetched successfully",
        data: categories,
    });
});

export const getPublicCategoriesController = asyncWrapper(async (req, res) => {
    const categories = await getAllCategoriesService({ isActive: "true" });

    return res.status(200).json({
        success: true,
        message: "Categories fetched successfully",
        data: categories,
    });
});


// Get Category By ID
export const getCategoryByIdController = asyncWrapper(async (req, res) => {

    const { id } = req.params;

    const category = await getCategoryByIdService(id);

    return res.status(200).json({
        success: true,
        message: "Category fetched successfully",
        data: category,
    });
});


// Update Category
export const updateCategoryController = asyncWrapper(async (req, res) => {

    const { id } = req.params;
    const categoryData = req.body;

    const category = await updateCategoryService(id, categoryData, req.userData.userId);

    return res.status(200).json({
        success: true,
        message: "Category updated successfully",
        data: category,
    });
});


// Delete Category
export const deleteCategoryController = asyncWrapper(async (req, res) => {

    const { id } = req.params;

    await deleteCategoryService(id, req.userData.userId);

    return res.status(200).json({
        success: true,
        message: "Category deleted successfully",
    });
});


// Toggle Category Status
export const toggleCategoryStatusController = asyncWrapper(async (req, res) => {

    const { id } = req.params;

    const category = await toggleCategoryStatusService(id, req.userData.userId);

    return res.status(200).json({
        success: true,
        message: "Category status updated successfully",
        data: category,
    });
});
