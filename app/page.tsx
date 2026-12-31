import { redirect } from "next/navigation";
import { TutorApp } from "@/components/TutorApp";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Page() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return <TutorApp user={{ name: user.name, email: user.email, role: user.role }} />;
}
