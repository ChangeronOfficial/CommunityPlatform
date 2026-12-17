import express, { type ErrorRequestHandler } from "express";
import { auth } from "./src/auth.ts";
import { posts } from "./src/posts-router.ts";

const app = express();
app.use(express.json({ limit: "16kb" }));
app.use("/auth", auth);
app.use("/posts", posts);

const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
  const status = typeof error?.status === "number" && error.status >= 400 && error.status < 500 ? error.status : 500;
  res.status(status).json({ error: status === 500 ? "Internal server error" : "Invalid request" });
};
app.use(handleError);
const port = Number(process.env.PORT ?? 3000);
app.listen(port, "0.0.0.0", () => console.log(`Posts API on port ${port}`));
