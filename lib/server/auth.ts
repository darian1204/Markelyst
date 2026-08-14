import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AuthUser } from "@/lib/types";

export type { AuthUser } from "@/lib/types";

export async function getSessionUser(): Promise<AuthUser | null> {
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user || !user.email) return null;

  const { data: profile } = await supabase.from("profiles").select("id, email, display_name").eq("id", user.id).maybeSingle();
  return {
    id: user.id,
    email: profile?.email ?? user.email,
    display_name: profile?.display_name ?? user.user_metadata?.display_name ?? user.email.split("@")[0],
  };
}
