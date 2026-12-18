import mongoose from "mongoose";

export async function connectDatabase() {
  const uri = process.env.MONGODB_URI || process.env.MONGODB_URL;
  if (!uri) {
    throw new Error("MONGODB_URI or MONGODB_URL is not configured.");
  }

  const dbName = process.env.MONGODB_DATABASE || "HealthGrid360";
  await mongoose.connect(uri, { dbName });
  console.info("MongoDB connected.");
}
