import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppProviders } from "@/components/app-providers";
import { Inter } from "next/font/google";
import { cn } from "@/lib/utils";

const inter = Inter({subsets:['latin'],variable:'--font-sans'});

export const metadata: Metadata = {
  title: {
    default: "Markelyst",
    template: "%s · Markelyst",
  },
  description: "La lista compartida que entiende cómo hablas y mantiene tu casa en orden.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/markelyst-logo.png", sizes: "1254x1254", type: "image/png" }],
    apple: [{ url: "/markelyst-logo.png", sizes: "1254x1254", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    title: "Markelyst",
    statusBarStyle: "default",
  },
};

export const viewport: Viewport = {
  themeColor: "#466653",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es" className={cn("font-sans", inter.variable)}>
      <body><AppProviders>{children}</AppProviders></body>
    </html>
  );
}
