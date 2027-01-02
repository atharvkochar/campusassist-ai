import type { Metadata, Viewport } from "next";
import { Instrument_Sans, Schibsted_Grotesk, Source_Serif_4 } from "next/font/google";
import "./globals.css";
import { THEME_BOOT } from "@/components/kit/ThemeToggle";

const ui = Instrument_Sans({ subsets: ["latin"], variable: "--font-ui", display: "swap", axes: ["wdth"] });
const display = Schibsted_Grotesk({ subsets: ["latin"], weight: ["700"], variable: "--font-head", display: "swap" });
const notice = Source_Serif_4({ subsets: ["latin"], variable: "--font-notice", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.PROD_URL ?? "https://campusassist-ai-theta.vercel.app"),
  title: { default: "CampusAssist", template: "%s · CampusAssist" },
  description: "Answers from your university's approved notices, with the source for every line. When it can't answer, it sends your question to the right office.",
  manifest: "/manifest.webmanifest",
  applicationName: "CampusAssist",
  openGraph: {
    type: "website",
    siteName: "CampusAssist",
    title: "CampusAssist: answers from Kestrel University's own notices",
    description: "Ask about fees, exams, hostels or scholarships. Every line links to the notice it came from.",
    locale: "en_IN",
  },
  twitter: { card: "summary_large_image", title: "CampusAssist", description: "Answers from Kestrel University's own notices, with the source for every line." },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafafa" },
    { media: "(prefers-color-scheme: dark)", color: "#151619" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" className={`h-full ${ui.variable} ${display.variable} ${notice.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body className="min-h-full antialiased">
        <a href="#main" className="sr-only z-[100] rounded-lg bg-charcoal px-4 py-3 font-medium text-on-charcoal focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
