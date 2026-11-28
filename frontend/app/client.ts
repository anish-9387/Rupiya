import {
  rupees,
  labels,
  type Proposal,
  type Customer,
} from "../../shared/ledger";
export async function api<T>(
  path: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
): Promise<T> {
  const response = await fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json", "X-Rupiya-Request": "1" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  if (!response.ok) {
    let message = "Request failed. Please retry.";
    try {
      message = (await response.json()).error ?? message;
    } catch {}
    throw Error(message);
  }
  return response.json();
}
export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Please retry.";
export function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type })),
    link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function description(p: Proposal, people: Customer[]) {
  const c = people.find((c) => c.id === p.customer);
  return [
    c?.name,
    c?.detail,
    ...p.entries.map(
      (e) =>
        labels[e.kind] +
        " " +
        rupees(e.paise) +
        (e.method ? " by " + e.method.toUpperCase() : ""),
    ),
    p.after !== null ? "New balance " + rupees(p.after) : "",
  ]
    .filter(Boolean)
    .join(". ");
}
export type Settings = {
  language: string;
  rate: number;
  large: boolean;
  readback: boolean;
};
export const defaults: Settings = {
  language: "en-IN",
  rate: 0.9,
  large: false,
  readback: true,
};
