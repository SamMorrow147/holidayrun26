import type { Metadata, Viewport } from "next";
import { Anton, Barlow_Condensed } from "next/font/google";
import "./globals.css";

const display = Anton({ weight: "400", subsets: ["latin"], variable: "--font-display" });
const ui = Barlow_Condensed({ weight: ["400", "500", "600", "700"], subsets: ["latin"], variable: "--font-ui" });

export const metadata: Metadata = {
  title: "Holiday Run '26 · Road Trip Map",
  description: "Alexandria → Denver → Las Vegas → Morgan Hill · Dec 18–22, 2026",
  appleWebApp: { capable: true, title: "Holiday Run", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#0b0d10",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${ui.variable}`}>
      <body>{children}</body>
    </html>
  );
}
