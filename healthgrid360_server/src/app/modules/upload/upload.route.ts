import { Router } from "express";
import multer from "multer";
import { requireAuth, requireRole } from "../../middlewares/auth.js";
import { AppError } from "../../utils/AppError.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { sendResponse } from "../../utils/sendResponse.js";
import { uploadProfileImage } from "./upload.service.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_request, file, callback) => {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)) {
      callback(new AppError("Upload a JPEG, PNG, or WebP image.", 400));
      return;
    }
    callback(null, true);
  },
});

export const uploadRouter = Router();

uploadRouter.post(
  "/",
  requireAuth,
  requireRole("PATIENT", "OPERATOR", "ADMIN"),
  upload.single("image"),
  catchAsync(async (request, response) => {
    if (!request.file) {
      throw new AppError("Choose an image to upload.", 400);
    }
    const imageUrl = await uploadProfileImage(request.file);
    return sendResponse(response, 200, { imageUrl });
  }),
);
