const cors = require("cors");
const express = require("express");

const app = express();

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000",
  }),
);
app.use(express.json());

app.get("/api/health", (request, response) => {
  response.json({
    status: "ok",
    service: "healthgrid360-server",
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
