import type { Request, Response } from "express";
import { app } from "./app.js";
import { connectDatabase } from "./app/config/db.js";

let databaseConnection: Promise<void> | undefined;

function ensureDatabaseConnection() {
  if (!databaseConnection) {
    databaseConnection = connectDatabase().catch((error: unknown) => {
      databaseConnection = undefined;
      throw error;
    });
  }
  return databaseConnection;
}

export default async function handler(request: Request, response: Response) {
  if (
    request.method === "GET" &&
    (request.url ?? "/").split("?")[0] === "/"
  ) {
    app(request, response);
    return;
  }

  try {
    await ensureDatabaseConnection();
  } catch (error) {
    const errorName = error instanceof Error ? error.name : "UnknownError";
    console.error(`MongoDB connection failed (${errorName}).`);
    response.status(503).json({ message: "Database unavailable." });
    return;
  }

  app(request, response);
}
