import type { Metadata, Viewport } from "next";
import { Public_Sans } from "next/font/google";
import "./globals.css";

const publicSans = Public_Sans({ subsets: ["latin"], variable: "--font-public", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.PROD_URL ?? "https://campusassist-ai-theta.vercel.app"),
  title: { default: "CampusAssist", template: "%s · CampusAssist" },
  description: "Answers from your university's approved notices, with the source for every line. When it can't answer, it sends your question to the right office.",
  manifest: "/manifest.webmanifest",
  applicationName: "CampusAssist",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f7fb" },
    { media: "(prefers-color-scheme: dark)", color: "#0c111a" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`h-full ${publicSans.variable}`}>
      <body className="min-h-full antialiased">{children}</body>
    </html>
  );
}
