// import express from "express";
// import protectAdmin from "../middleware/protectAdmin.js"; //  Import Admin Middleware

// const router = express.Router();

// //  Example Protected Admin Route
// router.get("/dashboard", protectAdmin, (req, res) => {
//   res.json({ message: "Welcome Admin! You have access to this route." });
// });

// export default router;


import express from "express";
import {
  getAllUsers,
  updateUser,
  toggleUserStatus,
  deleteUser,
} from "../controllers/adminController.js";
import { protect } from "../middleware/authMiddleware.js";
import { requireAdmin, requireSuperAdmin } from "../middleware/roles.js";
import {
  sellerOrders, sellerProducts, sellerOverview, updateSellerOrderStatus,
  getSellerSettings, updateSellerSettings, sellerOrderAlerts, readSellerOrderAlerts,
} from "../controllers/sellerController.js";
import { overview, updateOrderStatus } from "../controllers/overviewController.js";
import { assignFoodSeller, getAdminFoodItems } from "../controllers/foodController.js";

const router = express.Router();
router.get("/seller-overview", protect, requireAdmin, sellerOverview);
router.get("/seller-products", protect, requireAdmin, sellerProducts);
router.get("/seller-orders", protect, requireAdmin, sellerOrders);
router.patch("/seller-orders/:id", protect, requireAdmin, updateSellerOrderStatus);
router.get("/seller-settings", protect, requireAdmin, getSellerSettings);
router.put("/seller-settings", protect, requireAdmin, updateSellerSettings);
router.get("/seller-order-alerts", protect, requireAdmin, sellerOrderAlerts);
router.patch("/seller-order-alerts", protect, requireAdmin, readSellerOrderAlerts);
router.use(protect, requireSuperAdmin);
router.get("/products", getAdminFoodItems);
router.get("/overview", overview);
router.patch("/orders/:id", updateOrderStatus);
router.patch("/products/:id/seller", assignFoodSeller);

//  All admin routes are protected
router.get("/users", protect, getAllUsers);            // GET /api/admin/users
router.put("/users/:id", protect, updateUser);         // PUT /api/admin/users/:id
router.put("/users/:id/status", protect, toggleUserStatus); // PUT /api/admin/users/:id/status
router.delete("/users/:id", protect, deleteUser);      // DELETE /api/admin/users/:id

export default router;
