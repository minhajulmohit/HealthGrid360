const cors = require("cors");
const express = require("express");
const mongoose = require("mongoose");
const { requireAuth } = require("./middlewares/require-auth");

const app = express();

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000",
  }),
);
app.use(express.json());

app.get("/api/health", (request, response) => {
  const isDatabaseConnected = mongoose.connection.readyState === 1;

  response.status(isDatabaseConnected ? 200 : 503).json({
    status: isDatabaseConnected ? "ok" : "unavailable",
    service: "healthgrid360-server",
    database: isDatabaseConnected ? "connected" : "disconnected",
  });
});

app.get("/api/auth/me", requireAuth, (request, response) => {
  response.json({
    user: {
      id: request.auth.userId,
      role: request.auth.role,
    },
  });
});

app.use((request, response) => {
  response.status(404).json({ message: "Route not found" });
});

app.use((error, request, response, next) => {
  console.error(error);
  response.status(500).json({ message: "Internal server error" });
});

module.exports = app;
