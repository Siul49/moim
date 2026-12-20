import { createClient } from "@/lib/supabase/server";

export interface Session {
  userId: string;
  email: string;
}

export async function getSession(): Promise<Session | null> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user?.email) return null;
  return { userId: user.id, email: user.email };
}
