import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Markelyst",
    short_name: "Markelyst",
    description: "Tu lista de mandado compartida para la casa",
    start_url: "/",
    display: "standalone",
    background_color: "#f8f7f0",
    theme_color: "#466653",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
