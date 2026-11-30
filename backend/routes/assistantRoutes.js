import { Router } from "express";
import { protect } from "../middleware/authMiddleware.js";
import { aiRateLimit } from "../middleware/aiRateLimit.js";
import { askAssistant } from "../controllers/assistantController.js";
import { classifyHelpDeskQuestion } from "../controllers/helpDeskController.js";
const router = Router();
router.post("/", protect, aiRateLimit, askAssistant);
router.post("/help-desk", protect, aiRateLimit, classifyHelpDeskQuestion);
export default router;
