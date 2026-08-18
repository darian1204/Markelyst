import type { Metadata } from "next";
import { MarkelystLanding } from "@/components/markelyst-landing";

export const metadata: Metadata = {
  title: "Markelyst — Tu casa, en orden",
  description: "Convierte una frase cotidiana en una lista de mandado clara, compartida y lista para usar.",
};

export default function HomePage() {
  return <MarkelystLanding />;
}
