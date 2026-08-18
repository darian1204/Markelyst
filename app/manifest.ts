import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Markelyst",
    short_name: "Markelyst",
    description: "La lista compartida que entiende cómo hablas y mantiene tu casa en orden",
    start_url: "/",
    display: "standalone",
    background_color: "#f8f7f0",
    theme_color: "#466653",
    icons: [
      { src: "/markelyst-logo.png", sizes: "1254x1254", type: "image/png", purpose: "any" },
    ],
  };
}
