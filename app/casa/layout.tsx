import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getHousehold } from "@/lib/data";

export default async function CasaLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  let homeName = "Mi casa";
  try {
    const household = await getHousehold(supabase, user.id);
    homeName = household?.name ?? "Configura tu casa";
  } catch {
    // The client page shows a useful setup error if Supabase is not configured yet.
  }

  return <AppShell homeName={homeName}>{children}</AppShell>;
}
