
import { Router } from "express";

import {
    createCategoryController,
    getAllCategoriesController,
    getCategoryByIdController,
    updateCategoryController,
    deleteCategoryController,
    toggleCategoryStatusController
} from "./material.category.controller.js";
 
const router = Router();


    // Get all categories
    router.get("/", getAllCategoriesController);

// Get category by ID
router.get("/:id", getCategoryByIdController);

// Create category
router.post("/", createCategoryController);

// Update category
router.patch("/:id", updateCategoryController);

// Delete category
router.delete("/:id", deleteCategoryController);

// Toggle category status
router.patch("/:id/status", toggleCategoryStatusController);

export default router;
