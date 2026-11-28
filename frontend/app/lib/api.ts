/** The one place the interface talks to the server. */

/** `status` is null when no response arrived at all (offline, server down). */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message);
  }
}

export async function api<T>(
  path: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
): Promise<T> {
  let response: Response;
  try {
    response = await fetch("/api/" + path, {
      method,
      // The custom header is what the server's same-origin check looks for.
      headers: { "Content-Type": "application/json", "X-Rupiya-Request": "1" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw new ApiError("No connection. Check the network and retry.", null);
  }
  if (!response.ok) {
    const failure = await response.json().catch(() => null);
    throw new ApiError(
      failure?.error ?? "Request failed. Please retry.",
      response.status,
    );
  }
  return response.json();
}

export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Please retry.";

export const isOffline = (error: unknown) =>
  error instanceof ApiError && error.status === null;
