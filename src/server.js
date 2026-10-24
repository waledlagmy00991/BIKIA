import "dotenv/config";
import app from "./app.js";
import { connectDB, disconnectDB } from "./config/db.js";

const PORT = process.env.PORT || 3000;

let server;
let isShuttingDown = false;

const shutdown = async (exitCode = 0) => {
  if (isShuttingDown) return;
  isShuttingDown = true;

  if (server) {
    server.close(async () => {
      await disconnectDB();
      process.exit(exitCode);
    });
  } else {
    await disconnectDB();
    process.exit(exitCode);
  }
};

const startServer = async () => {
  try {
    await connectDB();

    server = app.listen(PORT, () => {
      console.log(`Bikia server is running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    await disconnectDB();
    process.exit(1);
  }
};

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

process.on("unhandledRejection", (error) => {
  console.error("Unhandled Rejection:", error);
  shutdown(1);
});

process.on("uncaughtException", (error) => {
  console.error("Uncaught Exception:", error);
  shutdown(1);
});

startServer();