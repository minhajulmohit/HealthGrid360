import { AppError } from "../../utils/AppError.js";

const allowedMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

function hasValidImageSignature(file: Express.Multer.File) {
  const bytes = file.buffer;
  if (file.mimetype === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (file.mimetype === "image/png") {
    return bytes.subarray(0, 8).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    );
  }
  return (
    file.mimetype === "image/webp" &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  );
}

export async function uploadProfileImage(file: Express.Multer.File) {
  if (!allowedMimeTypes.has(file.mimetype) || !hasValidImageSignature(file)) {
    throw new AppError("Upload a valid JPEG, PNG, or WebP image.", 400);
  }

  const apiKey = process.env.IMGBB_API_KEY;
  if (!apiKey) {
    throw new AppError("Image uploads are not configured on the server.", 503);
  }

  const form = new URLSearchParams({
    image: file.buffer.toString("base64"),
    name: `healthgrid360-${Date.now()}`,
  });

  let providerResponse: Response;
  try {
    providerResponse = await fetch(
      `https://api.imgbb.com/1/upload?key=${encodeURIComponent(apiKey)}`,
      { method: "POST", body: form, signal: AbortSignal.timeout(20000) },
    );
  } catch {
    throw new AppError("Could not connect to the image hosting provider.", 502);
  }

  let providerPayload: unknown;
  try {
    providerPayload = await providerResponse.json();
  } catch {
    throw new AppError("The image hosting provider returned an invalid response.", 502);
  }

  if (
    !providerResponse.ok ||
    typeof providerPayload !== "object" ||
    providerPayload === null ||
    !("data" in providerPayload) ||
    typeof providerPayload.data !== "object" ||
    providerPayload.data === null
  ) {
    throw new AppError("The image hosting provider could not store this image.", 502);
  }

  const imageUrl =
    "display_url" in providerPayload.data &&
    typeof providerPayload.data.display_url === "string"
      ? providerPayload.data.display_url
      : "url" in providerPayload.data &&
          typeof providerPayload.data.url === "string"
        ? providerPayload.data.url
        : null;

  if (!imageUrl || !imageUrl.startsWith("https://")) {
    throw new AppError("The image hosting provider returned an invalid image URL.", 502);
  }

  return imageUrl;
}
