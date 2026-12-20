import { ReactNode } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { MoimTopBar } from "@/components/moim/MoimTopBar";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  return (
    <main className="min-h-screen bg-brand-bg-light text-brand-text-primary">
      <MoimTopBar />
      <div className="mx-auto max-w-6xl px-4 py-10 md:px-6 md:py-16">{children}</div>
    </main>
  );
}
