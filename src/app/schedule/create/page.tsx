import { createClient } from "@/lib/supabase/server";
import { CreateScheduleClient } from "./CreateScheduleClient";

export const dynamic = "force-dynamic";

export default async function CreateSchedulePage() {
  let isLoggedIn = false;
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    isLoggedIn = Boolean(user);
  } catch {
    isLoggedIn = false;
  }

  return <CreateScheduleClient isLoggedIn={isLoggedIn} />;
}
