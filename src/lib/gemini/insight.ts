import type { DayCode, TimeSlot } from "@/types/schedule";
import type { FallbackSlotRecommendation } from "@/lib/scheduling/fallback-slots";

/**
 * Gemini를 활용한 추천 일정 "자연어 맥락 요약 해설" 생성기.
 *
 * 모임 일정 취합 결과(추천 시간 + 대안 시간 + 참여자 가용시간)를 입력받아,
 * 1순위·차선책 비교 또는 최다 참석 대안과 불참자 조율 근거를 한국어로 안내한다.
 * 별도의 SDK 없이 Gemini REST API(generateContent)를 직접 호출한다.
 *
 * API 키가 없거나 호출에 실패하면 예외를 던지지 않고 null을 반환하며,
 * 호출측은 `buildFallbackInsightSummary`로 사실 기반 요약을 제공할 수 있다.
 */

const DAY_LABELS: Record<DayCode, string> = {
  MON: "월요일",
  TUE: "화요일",
  WED: "수요일",
  THU: "목요일",
  FRI: "금요일",
  SAT: "토요일",
  SUN: "일요일",
};

export interface InsightParticipant {
  name: string;
  available: TimeSlot[];
}

export interface ScheduleInsightInput {
  title: string;
  durationMinutes: number;
  participantCount: number;
  /** 추천 시간(상위 순위순). 보통 commonSlots 전체 또는 상위 일부. */
  recommendedSlots: TimeSlot[];
  /** 전원 가능 시간이 없을 때 산출된 최다 참석 대안 시간 목록. */
  fallbackSlots?: FallbackSlotRecommendation[];
  participants: InsightParticipant[];
}

const GEMINI_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/models";
const DEFAULT_MODEL = "gemini-2.5-flash";
// Gemini 호출이 길어지면 결과 화면 표시가 지연되므로 짧게 끊는다.
const REQUEST_TIMEOUT_MS = 8000;

function formatHour(hour: number): string {
  return `${String(hour).padStart(2, "0")}:00`;
}

function formatSlot(slot: TimeSlot): string {
  return `${DAY_LABELS[slot.day] ?? slot.day} ${formatHour(slot.startHour)}-${formatHour(slot.endHour)}`;
}

function slotHours(slot: TimeSlot): number {
  return Math.max(0, slot.endHour - slot.startHour);
}

function formatSlotWithDuration(slot: TimeSlot): string {
  return `${formatSlot(slot)} (${slotHours(slot)}시간)`;
}

function formatAbsentNames(names: string[]): string {
  if (names.length === 0) return "없음";
  if (names.length <= 2) return names.join(", ");
  return `${names.slice(0, 2).join(", ")} 외 ${names.length - 2}명`;
}

export function buildInsightPrompt(input: ScheduleInsightInput): string {
  const recommended = input.recommendedSlots.slice(0, 3);
  const fallbacks = (input.fallbackSlots ?? []).slice(0, 3);

  const slotLines = recommended
    .map((slot, index) => `${index + 1}순위: ${formatSlotWithDuration(slot)}`)
    .join("\n");

  const fallbackLines = fallbacks
    .map(
      (item, index) =>
        `대안 ${index + 1}: ${formatSlotWithDuration(item.slot)} - ${item.availableCount}/${item.totalCount}명 가능 (불참: ${item.absentNames.join(", ") || "없음"})`,
    )
    .join("\n");

  const participantLines = input.participants
    .map((p) => {
      const slots = p.available.map(formatSlot).join(", ") || "(미입력)";
      return `- ${p.name}: ${slots}`;
    })
    .join("\n");

  const hasMultipleCommon = recommended.length >= 2;
  const hasSingleCommon = recommended.length === 1;
  const hasFallbackOnly = recommended.length === 0 && fallbacks.length > 0;

  let taskInstructions: string[];
  if (hasMultipleCommon) {
    taskInstructions = [
      "아래 데이터를 바탕으로 1순위 추천 시간이 좋은 이유와 2순위 차선책과의 차이를 비교하고,",
      "일정 조정이 필요할 때 언제 차선책을 선택하면 좋은지 설명하는 한국어 해설을 만들어줘.",
      "- 1~2문장, 공백 포함 110자 이내, 존댓말(~입니다/~예요).",
    ];
  } else if (hasSingleCommon) {
    taskInstructions = [
      "아래 데이터를 바탕으로 전원 가능한 유일한 1순위 추천 시간이 모임 소요시간과 참여자 일정 측면에서",
      "왜 적합한지 설명하는 한국어 해설을 만들어줘.",
      "- 1~2문장, 공백 포함 90자 이내, 존댓말(~입니다/~예요).",
    ];
  } else if (hasFallbackOnly) {
    taskInstructions = [
      "전원 가능한 공통 시간은 아직 없지만 최다 인원이 참석 가능한 대안 시간이 도출되었어.",
      "불참자를 최소화하는 최상위 대안 시간(2개 이상이면 차선 대안 포함)과 조율이 필요한 불참자 이름을 짚어주는 한국어 해설을 만들어줘.",
      "- 1~2문장, 공백 포함 110자 이내, 존댓말(~입니다/~예요).",
    ];
  } else {
    taskInstructions = [
      "아래 데이터를 바탕으로 추천 시간이 왜 좋은지 설명하는 한국어 한 문장을 만들어줘.",
      "- 1~2문장, 공백 포함 90자 이내, 존댓말(~입니다/~예요).",
    ];
  }

  return [
    "너는 모임 일정 조율 서비스의 AI 어시스턴트야.",
    ...taskInstructions,
    "",
    "[작성 규칙]",
    "- 실제 데이터에 근거할 것. 참여자 수·연속 시간·불참자 등 사실만 활용하고 없는 정보(이동 동선, 날씨 등)는 지어내지 말 것.",
    "- 따옴표나 마크다운, 이모지 없이 평문으로만 출력할 것.",
    "",
    "[모임 정보]",
    `제목: ${input.title}`,
    `예상 소요시간: ${input.durationMinutes}분`,
    `참여자 수: ${input.participantCount}명`,
    "",
    "[전원 가능 추천 시간]",
    slotLines || "(없음)",
    ...(fallbackLines ? ["", "[최다 참석 대안 시간]", fallbackLines] : []),
    "",
    "[참여자별 가용시간]",
    participantLines || "(없음)",
  ].join("\n");
}

/**
 * Gemini API 키가 없거나 호출이 실패했을 때 사실 데이터만으로 해설 문장을 생성한다.
 */
export function buildFallbackInsightSummary(
  input: ScheduleInsightInput,
): string | null {
  const recommended = input.recommendedSlots;
  const fallbacks = input.fallbackSlots ?? [];
  const count = input.participantCount;

  if (recommended.length >= 2) {
    const first = recommended[0];
    const second = recommended[1];
    return `1순위 ${formatSlot(first)}은 ${count}명 전원이 가능(${slotHours(first)}시간)하며, 일정 조정이 필요하면 차선책으로 ${formatSlot(second)}(${slotHours(second)}시간)을 선택할 수 있습니다.`;
  }

  if (recommended.length === 1) {
    const first = recommended[0];
    return `${formatSlot(first)}이 ${count}명 전원이 함께 모일 수 있는 유일한 공통 시간(${slotHours(first)}시간)입니다.`;
  }

  if (fallbacks.length > 0) {
    const best = fallbacks[0];
    const second = fallbacks[1];
    const absentLabel = formatAbsentNames(best.absentNames);
    if (second) {
      return `전원 가능 시간은 없지만 ${formatSlot(best.slot)}에 ${best.totalCount}명 중 ${best.availableCount}명이 참석할 수 있습니다(불참: ${absentLabel}). 대안으로 ${formatSlot(second.slot)}(${second.availableCount}명 가능)도 검토할 수 있습니다.`;
    }
    return `전원 가능 시간은 없지만 ${formatSlot(best.slot)}이 ${best.totalCount}명 중 ${best.availableCount}명으로 불참자가 가장 적습니다(${absentLabel} 일정 조율 필요).`;
  }

  return null;
}

interface GeminiResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string }> };
  }>;
}

/** 외부 의존성 주입용(테스트에서 fetch/키/모델을 대체). 기본값은 현재 동작 유지. */
export interface InsightDeps {
  fetcher?: typeof fetch;
  apiKey?: string;
  model?: string;
}

/**
 * 추천 일정에 대한 한 줄 AI 해설을 생성한다.
 * 키 미설정·호출 실패 시 null을 반환한다(throw하지 않음).
 */
export async function generateScheduleInsight(
  input: ScheduleInsightInput,
  deps: InsightDeps = {},
): Promise<string | null> {
  // 대시보드에 붙여넣을 때 끝에 개행/공백이 섞이면 인증이 깨지므로 다듬는다.
  const apiKey = (deps.apiKey ?? process.env.GEMINI_API_KEY)?.trim();
  const hasAnyRecommendation =
    input.recommendedSlots.length > 0 || (input.fallbackSlots?.length ?? 0) > 0;
  if (!apiKey || !hasAnyRecommendation) {
    return null;
  }

  const model = (deps.model ?? process.env.GEMINI_MODEL ?? DEFAULT_MODEL).trim();
  const fetcher = deps.fetcher ?? fetch;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetcher(
      `${GEMINI_ENDPOINT}/${model}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: buildInsightPrompt(input) }] }],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 320,
            // gemini-2.5+ 계열은 thinking에 출력 토큰을 소비해 한 줄 해설이 잘린다.
            // 단순 요약이라 추론이 불필요하므로 thinking을 꺼 문장이 온전히 나오게 한다.
            thinkingConfig: { thinkingBudget: 0 },
          },
        }),
        signal: controller.signal,
      },
    );

    if (!response.ok) {
      // 응답 본문에는 프롬프트(참여자명·가용시간)가 되비쳐 올 수 있어 상태코드만 남긴다.
      console.error(`[gemini] insight 요청 실패 (${response.status})`);
      return null;
    }

    const data = (await response.json()) as GeminiResponse;
    const text = data.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("")
      .trim();

    return normalizeInsight(text);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      console.error("[gemini] insight 요청 타임아웃");
    } else {
      console.error("[gemini] insight 생성 중 오류:", error);
    }
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/** 모델이 따옴표·줄바꿈·접두어를 붙이는 경우를 정리한다. */
function normalizeInsight(text: string | undefined): string | null {
  if (!text) return null;
  const cleaned = text
    .replace(/^["'`]+|["'`]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > 0 ? cleaned : null;
}
