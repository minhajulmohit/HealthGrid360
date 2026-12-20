import cors from "cors";
import express from "express";
import { errorHandler } from "./app/middlewares/errorHandler.js";
import { notFound } from "./app/middlewares/notFound.js";
import { stripeWebhookController } from "./app/modules/payment/payment.controller.js";
import { apiRouter } from "./app/routes/index.js";

export const app = express();

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    credentials: true,
  }),
);

// Mount Stripe webhook BEFORE express.json() so signature verification receives the raw Buffer.
app.post(
  "/api/payments/webhook",
  express.raw({ type: "application/json" }),
  stripeWebhookController,
);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false, limit: "1mb" }));
app.get("/", (_request, response) => {
  response.status(200).type("text/plain").send("HealthGrid360 API is running.");
});
app.use("/api", apiRouter);
app.use(notFound);
app.use(errorHandler);
