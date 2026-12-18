const mongoose = require("mongoose");

async function connectDatabase() {
  const uri = process.env.MONGODB_URI || process.env.MONGODB_URL;

  if (!uri) {
    throw new Error("MONGODB_URI or MONGODB_URL is not configured");
  }

  await mongoose.connect(uri);
  console.log("MongoDB connected");
}

module.exports = connectDatabase;
