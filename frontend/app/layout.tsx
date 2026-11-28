import type { Metadata } from "next";
import "./style.css";
export const metadata: Metadata = {
  title: "Rupiya · Merchant ledger",
  description: "Your earnings, in your own words.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body>{children}</body>
    </html>
  );
}
