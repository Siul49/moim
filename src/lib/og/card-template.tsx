import { readFile } from "node:fs/promises";
import path from "node:path";
import type { ScheduleOgViewModel } from "./schedule-og";

export interface OgFontConfig {
  name: string;
  data: ArrayBuffer;
  weight: 500 | 700;
  style: "normal";
}

let cachedFontsPromise: Promise<OgFontConfig[]> | null = null;

export function loadOgFonts(): Promise<OgFontConfig[]> {
  if (cachedFontsPromise) return cachedFontsPromise;
  cachedFontsPromise = (async () => {
    const fontDir = path.join(process.cwd(), "src", "app", "fonts", "og");
    const targets: Array<{ file: string; weight: 500 | 700 }> = [
      { file: "Pretendard-Medium.subset.woff", weight: 500 },
      { file: "Pretendard-Bold.subset.woff", weight: 700 },
    ];
    const loaded: OgFontConfig[] = [];
    for (const { file, weight } of targets) {
      try {
        const buf = await readFile(path.join(fontDir, file));
        const data = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
        loaded.push({ name: "Pretendard", data, weight, style: "normal" });
      } catch (err) {
        console.error(`[og] 폰트 로드 실패 (${file}):`, err);
      }
    }
    if (loaded.length === 0) cachedFontsPromise = null;
    return loaded;
  })();
  return cachedFontsPromise;
}

const C = {
  bgStart: "#FBF7FF",
  bgEnd: "#F1EBFF",
  cardBg: "#FFFFFF",
  border: "#E5DDF7",
  purple: "#6252AC",
  purpleDark: "#4F4294",
  purpleSoft: "#F3EEFF",
  emerald: "#16804A",
  emeraldSoft: "#E7F8EE",
  emeraldBorder: "#BCE8CE",
  ink: "#24212B",
  inkSub: "#5D5768",
  inkMuted: "#7A7385",
  kakao: "#FEE500",
  kakaoInk: "#191919",
};

export function ScheduleOgCard({ model }: { model: ScheduleOgViewModel }) {
  const isConfirmed = model.status === "confirmed";
  const accent = isConfirmed ? C.emerald : C.purple;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: `linear-gradient(135deg, ${C.bgStart} 0%, #FFFFFF 52%, ${C.bgEnd} 100%)`,
        padding: "46px 56px",
        fontFamily: "Pretendard, sans-serif",
        position: "relative",
        overflow: "hidden",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ width: 52, height: 52, borderRadius: 16, background: C.purple, color: "#FFF", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 28, fontWeight: 700 }}>
            M
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 30, fontWeight: 700, color: C.purple, letterSpacing: "-0.02em", lineHeight: 1.1 }}>MOIM</span>
            <span style={{ fontSize: 18, fontWeight: 500, color: C.inkMuted, marginTop: 2 }}>{model.eyebrow}</span>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "12px 24px",
            borderRadius: 9999,
            background: isConfirmed ? C.emeraldSoft : C.purpleSoft,
            border: `2px solid ${isConfirmed ? C.emeraldBorder : C.border}`,
            color: accent,
            fontSize: 23,
            fontWeight: 700,
          }}
        >
          <div style={{ width: 12, height: 12, borderRadius: 9999, background: accent, display: "flex" }} />
          <span>{model.badgeLabel}</span>
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 28, marginTop: 18, marginBottom: 18 }}>
        <div style={{ fontSize: model.title.length > 20 ? 48 : 56, fontWeight: 700, color: C.ink, lineHeight: 1.24, letterSpacing: "-0.03em", display: "flex", maxWidth: "100%" }}>
          {model.title}
        </div>

        {isConfirmed && model.confirmedTimeLabel ? (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: C.emeraldSoft, border: `2px solid ${C.emeraldBorder}`, borderRadius: 24, padding: "26px 32px" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: 20, fontWeight: 700, color: C.emerald }}>최종 확정 시간</span>
              <span style={{ fontSize: 36, fontWeight: 700, color: C.ink, letterSpacing: "-0.02em" }}>{model.confirmedTimeLabel}</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
              <span style={{ fontSize: 20, fontWeight: 500, color: C.inkSub }}>예상 소요 · {model.durationLabel}</span>
              <span style={{ fontSize: 24, fontWeight: 700, color: C.emerald }}>{model.participantLabel}</span>
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", gap: 18, width: "100%" }}>
            <InfoPill label={model.isFallback ? "핵심 기능" : "후보 요일"} value={model.daysSummary} flex={1} />
            <InfoPill label={model.isFallback ? "지원 연동" : `후보 시간 · ${model.durationLabel}`} value={model.timeRangeLabel} flex={1.15} />
            <InfoPill label={model.isFallback ? "참여 방식" : "응답 현황"} value={model.participantLabel} highlight flex={1.15} />
          </div>
        )}
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingTop: 22, borderTop: `2px solid ${C.border}` }}>
        <span style={{ fontSize: 22, fontWeight: 500, color: C.inkSub }}>{model.footerHint}</span>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "14px 28px",
            borderRadius: 16,
            background: isConfirmed ? C.emerald : C.kakao,
            color: isConfirmed ? "#FFF" : C.kakaoInk,
            fontSize: 23,
            fontWeight: 700,
          }}
        >
          <span>{model.ctaLabel}</span>
          <span>→</span>
        </div>
      </div>
    </div>
  );
}

function InfoPill({ label, value, highlight = false, flex = 1 }: { label: string; value: string; highlight?: boolean; flex?: number }) {
  return (
    <div style={{ flex, display: "flex", flexDirection: "column", gap: 10, background: highlight ? C.purpleSoft : C.cardBg, border: `2px solid ${highlight ? "#D3C6F5" : C.border}`, borderRadius: 22, padding: "22px 24px" }}>
      <span style={{ fontSize: 19, fontWeight: 500, color: highlight ? C.purple : C.inkMuted }}>{label}</span>
      <span style={{ fontSize: 27, fontWeight: 700, color: highlight ? C.purpleDark : C.ink, letterSpacing: "-0.02em" }}>{value}</span>
    </div>
  );
}
