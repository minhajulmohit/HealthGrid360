require("dotenv").config();

const app = require("./app");
const connectDatabase = require("./config/db");

const port = Number(process.env.PORT) || 5000;

async function startServer() {
  try {
    await connectDatabase();
  } catch (error) {
    console.warn(`Database unavailable: ${error.message}`);
  }

  app.listen(port, () => {
    console.log(`HealthGrid360 API listening on http://localhost:${port}`);
  });
}

startServer();
