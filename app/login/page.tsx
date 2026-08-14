import { AuthForm } from "@/components/auth-form";
import { getSessionUser } from "@/lib/server/auth";
import { redirect } from "next/navigation";

export default async function LoginPage() {
  if (await getSessionUser()) redirect("/casa/mandado");
  return <AuthForm />;
}
