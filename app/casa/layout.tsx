import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getSessionUser } from "@/lib/server/auth";
import { getHousehold } from "@/lib/data";

export default async function CasaLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  let homeName = "Mi casa";
  try {
    const household = await getHousehold(user.id);
    homeName = household?.name ?? "Configura tu casa";
  } catch {
    // La página cliente muestra el estado de configuración de la casa.
  }

  return <AppShell homeName={homeName}>{children}</AppShell>;
}
