import { createClient } from "@/lib/supabase/server";
import { getSchedulePublic } from "@/lib/schedules/store";
import {
  buildScheduleDraftFromPublic,
  type ScheduleDraftPreset,
} from "@/lib/scheduling/schedule-template";
import { CreateScheduleClient } from "./CreateScheduleClient";

export const dynamic = "force-dynamic";

export default async function CreateSchedulePage({
  searchParams,
}: {
  searchParams?: Promise<{ from?: string }>;
}) {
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

  let initialDraft: ScheduleDraftPreset | null = null;
  try {
    const resolvedSearch = searchParams ? await searchParams : undefined;
    const fromId = resolvedSearch?.from?.trim();
    if (fromId) {
      const source = await getSchedulePublic(fromId);
      if (source) {
        initialDraft = buildScheduleDraftFromPublic(source);
      }
    }
  } catch {
    initialDraft = null;
  }

  return (
    <CreateScheduleClient
      isLoggedIn={isLoggedIn}
      initialDraft={initialDraft}
    />
  );
}
