import type { TimeSlot } from "@/types/schedule";
import type { FallbackSlotRecommendation } from "@/lib/scheduling/fallback-slots";
import { formatSlot } from "@/lib/scheduling/format";

export interface InsightParticipant {
  name: string;
  available: TimeSlot[];
}

export interface ScheduleInsightInput {
  title: string;
  durationMinutes: number;
  participantCount: number;
  recommendedSlots: TimeSlot[];
  fallbackSlots?: FallbackSlotRecommendation[];
  participants: InsightParticipant[];
}

export interface InsightDeps {
  fetcher?: typeof fetch;
  apiKey?: string;
  model?: string;
}

const GEMINI_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
const DEFAULT_MODEL = "gemini-2.5-flash";
const REQUEST_TIMEOUT_MS = 8000;

const slotHours = (slot: TimeSlot) => Math.max(0, slot.endHour - slot.startHour);
const formatSlotWithHours = (slot: TimeSlot) => `${formatSlot(slot)} (${slotHours(slot)}시간)`;
const formatAbsent = (names: string[]) =>
  names.length === 0 ? "없음" : names.length <= 2 ? names.join(", ") : `${names.slice(0, 2).join(", ")} 외 ${names.length - 2}명`;

export function buildInsightPrompt(input: ScheduleInsightInput): string {
  const recommended = input.recommendedSlots.slice(0, 3);
  const fallbacks = (input.fallbackSlots ?? []).slice(0, 3);
  const slotLines = recommended.map((s, i) => `${i + 1}순위: ${formatSlotWithHours(s)}`).join("\n");
  const fallbackLines = fallbacks
    .map((item, i) => `대안 ${i + 1}: ${formatSlotWithHours(item.slot)} - ${item.availableCount}/${item.totalCount}명 가능 (불참: ${item.absentNames.join(", ") || "없음"})`)
    .join("\n");
  const participantLines = input.participants
    .map((p) => `- ${p.name}: ${p.available.map(formatSlot).join(", ") || "(미입력)"}`)
    .join("\n");

  const instruction =
    recommended.length >= 2
      ? "1순위 추천 시간이 좋은 이유와 2순위 차선책의 차이를 비교해 설명하는 한국어 해설을 1~2문장(110자 이내, 존댓말)으로 작성해줘."
      : recommended.length === 1
        ? "전원 가능한 유일한 1순위 추천 시간이 적합한 이유를 1~2문장(90자 이내, 존댓말)으로 작성해줘."
        : fallbacks.length > 0
          ? "전원 가능 시간이 없을 때 최다 참석 대안 시간과 조율이 필요한 불참자를 1~2문장(110자 이내, 존댓말)으로 안내해줘."
          : "추천 시간이 적합한 이유를 1~2문장(90자 이내, 존댓말)으로 작성해줘.";

  return [
    "너는 모임 일정 조율 서비스의 AI 어시스턴트야.",
    instruction,
    "[작성 규칙] 실제 데이터 사실만 활용하고 따옴표·마크다운·이모지 없이 평문으로 출력할 것.",
    `[모임 정보] 제목: ${input.title} / 소요시간: ${input.durationMinutes}분 / 참여자: ${input.participantCount}명`,
    "[전원 가능 추천 시간]",
    slotLines || "(없음)",
    ...(fallbackLines ? ["[최다 참석 대안 시간]", fallbackLines] : []),
    "[참여자별 가용시간]",
    participantLines || "(없음)",
  ].join("\n");
}

export function buildFallbackInsightSummary(input: ScheduleInsightInput): string | null {
  const { recommendedSlots: rec, fallbackSlots = [], participantCount: count } = input;
  if (rec.length >= 2) {
    return `1순위 ${formatSlot(rec[0])}은 ${count}명 전원이 가능(${slotHours(rec[0])}시간)하며, 일정 조정이 필요하면 차선책으로 ${formatSlot(rec[1])}(${slotHours(rec[1])}시간)을 선택할 수 있습니다.`;
  }
  if (rec.length === 1) {
    return `${formatSlot(rec[0])}이 ${count}명 전원이 함께 모일 수 있는 유일한 공통 시간(${slotHours(rec[0])}시간)입니다.`;
  }
  if (fallbackSlots.length > 0) {
    const [best, second] = fallbackSlots;
    const absent = formatAbsent(best.absentNames);
    if (second) {
      return `전원 가능 시간은 없지만 ${formatSlot(best.slot)}에 ${best.totalCount}명 중 ${best.availableCount}명이 참석할 수 있습니다(불참: ${absent}). 대안으로 ${formatSlot(second.slot)}(${second.availableCount}명 가능)도 검토할 수 있습니다.`;
    }
    return `전원 가능 시간은 없지만 ${formatSlot(best.slot)}이 ${best.totalCount}명 중 ${best.availableCount}명으로 불참자가 가장 적습니다(${absent} 일정 조율 필요).`;
  }
  return null;
}

interface GeminiResponse {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
}

export async function generateScheduleInsight(
  input: ScheduleInsightInput,
  deps: InsightDeps = {},
): Promise<string | null> {
  const apiKey = (deps.apiKey ?? process.env.GEMINI_API_KEY)?.trim();
  const hasAny = input.recommendedSlots.length > 0 || (input.fallbackSlots?.length ?? 0) > 0;
  if (!apiKey || !hasAny) return null;

  const model = (deps.model ?? process.env.GEMINI_MODEL ?? DEFAULT_MODEL).trim();
  const fetcher = deps.fetcher ?? fetch;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetcher(`${GEMINI_ENDPOINT}/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ parts: [{ text: buildInsightPrompt(input) }] }],
        generationConfig: { temperature: 0.7, maxOutputTokens: 320, thinkingConfig: { thinkingBudget: 0 } },
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      console.error(`[gemini] insight 요청 실패 (${response.status})`);
      return null;
    }
    const data = (await response.json()) as GeminiResponse;
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim();
    const cleaned = text?.replace(/\s+/g, " ").replace(/^[\s"'`]+|[\s"'`]+$/g, "").trim();
    return cleaned && cleaned.length > 0 ? cleaned : null;
  } catch (error) {
    console.error(
      error instanceof Error && error.name === "AbortError"
        ? "[gemini] insight 요청 타임아웃"
        : "[gemini] insight 생성 중 오류",
    );
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
