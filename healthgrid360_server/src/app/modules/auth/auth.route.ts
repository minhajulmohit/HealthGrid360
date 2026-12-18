import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { getMe } from "./auth.controller.js";

export const authRouter = Router();

authRouter.get("/me", requireAuth, catchAsync(getMe));
