import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mandado de la casa",
    short_name: "Mandado de la casa",
    description: "Lista de mandado compartida para la casa",
    start_url: "/casa/mandado",
    display: "standalone",
    background_color: "#f8f7f0",
    theme_color: "#466653",
    icons: [
      { src: "/icon-192.svg", sizes: "192x192", type: "image/svg+xml" },
      { src: "/icon-512.svg", sizes: "512x512", type: "image/svg+xml" },
    ],
  };
}
