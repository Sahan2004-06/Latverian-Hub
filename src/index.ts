import "dotenv/config"; // loads .env locally; on Vercel the dashboard env vars are used
import express from "express";
import petitionsRouter from "./routes/petitions.js";
import { requestLogger } from "./middleware/logger.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";

const app = express();

// 1. Middleware: runs on every request, in this order
app.use(requestLogger);
app.use(express.json()); // parses JSON bodies into req.body

// 2. Routes
app.get("/", (_req, res) => {
  res.json({
    name: "The Latverian Hub",
    message: "Citizens of Latveria: Doom hears your petitions.",
    endpoints: {
      "GET /petitions": "List petitions (?status=&category=&sort=&order=&limit=)",
      "GET /petitions/:id": "Get one petition",
      "POST /petitions": "File a petition",
      "PATCH /petitions/:id": "Update a petition (Doom's ruling)",
      "DELETE /petitions/:id": "Remove a petition",
    },
  });
});

app.use("/petitions", petitionsRouter);

// 3. Fallbacks: must come AFTER all routes
app.use(notFound);
app.use(errorHandler);

// Vercel runs the exported app as a serverless function and must NOT call listen().
// Locally (no VERCEL env var), start a normal server.
if (!process.env.VERCEL) {
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, () => console.log(`Latverian Hub listening on http://localhost:${port}`));
}

export default app;
