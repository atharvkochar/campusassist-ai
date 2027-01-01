import type { Metadata, Viewport } from "next";
import { Instrument_Sans, Source_Serif_4 } from "next/font/google";
import "./globals.css";

const ui = Instrument_Sans({ subsets: ["latin"], variable: "--font-ui", display: "swap", axes: ["wdth"] });
const notice = Source_Serif_4({ subsets: ["latin"], variable: "--font-notice", display: "swap" });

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
    { media: "(prefers-color-scheme: light)", color: "#f1f4f2" },
    { media: "(prefers-color-scheme: dark)", color: "#0a1210" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`h-full ${ui.variable} ${notice.variable}`}>
      <body className="min-h-full antialiased">{children}</body>
    </html>
  );
}
