import type { Metadata, Viewport } from "next";
import "@fontsource/prata/400.css";
import "@fontsource/manrope/400.css";
import "@fontsource/manrope/600.css";
import "@fontsource/manrope/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Content admin · Srbija kroz vekove", template: "%s · Admin · Srbija kroz vekove" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#08112a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
