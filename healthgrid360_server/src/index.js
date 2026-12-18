require("dotenv").config();

const app = require("./app");
const connectDatabase = require("./config/db");

const port = Number(process.env.PORT) || 5000;

async function startServer() {
  await connectDatabase();
  app.listen(port, () => {
    console.log(`HealthGrid360 API listening on http://localhost:${port}`);
  });
}

startServer().catch((error) => {
  const errorName = error instanceof Error ? error.name : "UnknownError";
  console.error(
    `MongoDB connection failed (${errorName}). Check the MongoDB URI and database availability.`,
  );
  process.exitCode = 1;
});
