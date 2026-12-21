import "dotenv/config";
import { app } from "./app.js";
import {
  AppointmentIndexPreflightError,
  connectDatabase,
} from "./app/config/db.js";

const port = Number(process.env.PORT) || 5000;

async function startServer() {
  await connectDatabase();
  app.listen(port, () => {
    console.info(`HealthGrid360 API listening on http://localhost:${port}`);
  });
}

startServer().catch((error: unknown) => {
  if (error instanceof AppointmentIndexPreflightError) {
    console.error(error.message);
    process.exitCode = 1;
    return;
  }
  const errorName = error instanceof Error ? error.name : "UnknownError";
  console.error(
    `Database initialization failed (${errorName}). Check MongoDB connectivity and index initialization.`,
  );
  process.exitCode = 1;
});
