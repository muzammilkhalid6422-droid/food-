import { Router } from "express";
import { restaurants, restaurant } from "../controllers/restaurantController.js";
const router = Router();
router.get("/", restaurants);
router.get("/:id", restaurant);
export default router;
