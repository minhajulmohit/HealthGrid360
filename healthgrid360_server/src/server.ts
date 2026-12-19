import "dotenv/config";
import { app } from "./app.js";
import { connectDatabase } from "./app/config/db.js";

const port = Number(process.env.PORT) || 5000;

async function startServer() {
  await connectDatabase();

  app.get("/", (req, res) => {
    res.send("CareSync HealthGrid 360 Server is Running!");
  });

  app.listen(port, () => {
    console.info(`HealthGrid360 API listening on http://localhost:${port}`);
  });
}

startServer().catch((error: unknown) => {
  const errorName = error instanceof Error ? error.name : "UnknownError";
  console.error(
    `MongoDB connection failed (${errorName}). Check the MongoDB URI and database availability.`,
  );
  process.exitCode = 1;
});
