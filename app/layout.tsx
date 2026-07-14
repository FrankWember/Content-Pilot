import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ContentPilot",
  description: "Source-grounded LinkedIn drafts for your brand voice.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
