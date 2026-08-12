import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppProviders } from "@/components/app-providers";

export const metadata: Metadata = {
  title: "Mandado de la casa",
  description: "Lista de mandado compartida para la casa.",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#466653",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es">
      <body><AppProviders>{children}</AppProviders></body>
    </html>
  );
}
