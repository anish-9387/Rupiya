/**
 * Maps failures to responses. Only a `Problem` carries its own message to
 * the client; validation and unexpected errors get fixed wording so that
 * schema details and database internals never leave the server.
 */
import type { ErrorRequestHandler, RequestHandler } from "express";
import { z } from "zod";
import { Problem } from "../problem";

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: "Endpoint unavailable." });
};

const statusOf = (error: unknown) =>
  typeof error === "object" && error && "status" in error
    ? error.status
    : undefined;

function respondWith(error: unknown): [number, string] {
  if (error instanceof Problem) return [error.status, error.message];
  if (error instanceof z.ZodError || error instanceof SyntaxError)
    return [400, "Check the submitted fields."];
  if (statusOf(error) === 413) return [413, "File too large."];
  return [503, "Service unavailable. Retry shortly."];
}

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  const [status, message] = respondWith(error);
  // Name and message only: request bodies hold transcripts and amounts.
  if (status === 503 && error instanceof Error)
    console.error("Request failed:", error.name, error.message);
  res.status(status).json({ error: message });
};
