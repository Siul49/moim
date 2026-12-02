import type { ScheduleOgViewModel } from "./schedule-og";

const COLORS = {
  bgStart: "#FBF7FF",
  bgEnd: "#F1EBFF",
  cardBg: "#FFFFFF",
  borderMuted: "#E5DDF7",
  purple: "#6252AC",
  purpleDark: "#4F4294",
  purpleSoftBg: "#F3EEFF",
  emerald: "#16804A",
  emeraldSoftBg: "#E7F8EE",
  emeraldBorder: "#BCE8CE",
  textPrimary: "#24212B",
  textSecondary: "#5D5768",
  textMuted: "#7A7385",
  kakaoYellow: "#FEE500",
  kakaoInk: "#191919",
};

/**
 * 카카오톡 채팅방 축소 썸네일(240~280px)에서도 한눈에 읽히도록
 * 고대비·대형 타이포그래피로 설계된 1200x630 동적 OG 카드 템플릿.
 */
export function ScheduleOgCard({ model }: { model: ScheduleOgViewModel }) {
  const isConfirmed = model.status === "confirmed";
  const titleFontSize = model.title.length > 20 ? 48 : 56;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: `linear-gradient(135deg, ${COLORS.bgStart} 0%, #FFFFFF 52%, ${COLORS.bgEnd} 100%)`,
        padding: "46px 56px",
        fontFamily: "Pretendard, sans-serif",
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* 배경 장식 소프트 글로우 */}
      <div
        style={{
          position: "absolute",
          top: -120,
          right: -90,
          width: 420,
          height: 420,
          borderRadius: 9999,
          background: isConfirmed
            ? "rgba(22, 128, 74, 0.08)"
            : "rgba(98, 82, 172, 0.10)",
          display: "flex",
        }}
      />
      <div
        style={{
          position: "absolute",
          bottom: -140,
          left: -100,
          width: 360,
          height: 360,
          borderRadius: 9999,
          background: "rgba(143, 123, 214, 0.09)",
          display: "flex",
        }}
      />

      {/* 상단 헤더: 브랜드 로고 + 상태 배지 */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          width: "100%",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 16,
              background: COLORS.purple,
              color: "#FFFFFF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 28,
              fontWeight: 700,
            }}
          >
            M
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span
              style={{
                fontSize: 30,
                fontWeight: 700,
                color: COLORS.purple,
                letterSpacing: "-0.02em",
                lineHeight: 1.1,
              }}
            >
              MOIM
            </span>
            <span
              style={{
                fontSize: 18,
                fontWeight: 500,
                color: COLORS.textMuted,
                marginTop: 2,
              }}
            >
              {model.eyebrow}
            </span>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "12px 24px",
            borderRadius: 9999,
            background: isConfirmed
              ? COLORS.emeraldSoftBg
              : COLORS.purpleSoftBg,
            border: `2px solid ${isConfirmed ? COLORS.emeraldBorder : COLORS.borderMuted}`,
            color: isConfirmed ? COLORS.emerald : COLORS.purple,
            fontSize: 23,
            fontWeight: 700,
          }}
        >
          <div
            style={{
              width: 12,
              height: 12,
              borderRadius: 9999,
              background: isConfirmed ? COLORS.emerald : COLORS.purple,
              display: "flex",
            }}
          />
          <span>{model.badgeLabel}</span>
        </div>
      </div>

      {/* 중앙 본문: 모임 제목 + 핵심 메타 카드 */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 28,
          marginTop: 18,
          marginBottom: 18,
        }}
      >
        <div
          style={{
            fontSize: titleFontSize,
            fontWeight: 700,
            color: COLORS.textPrimary,
            lineHeight: 1.24,
            letterSpacing: "-0.03em",
            display: "flex",
            maxWidth: "100%",
          }}
        >
          {model.title}
        </div>

        {isConfirmed && model.confirmedTimeLabel ? (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              background: COLORS.emeraldSoftBg,
              border: `2px solid ${COLORS.emeraldBorder}`,
              borderRadius: 24,
              padding: "26px 32px",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span
                style={{
                  fontSize: 20,
                  fontWeight: 700,
                  color: COLORS.emerald,
                }}
              >
                최종 확정 시간
              </span>
              <span
                style={{
                  fontSize: 36,
                  fontWeight: 700,
                  color: COLORS.textPrimary,
                  letterSpacing: "-0.02em",
                }}
              >
                {model.confirmedTimeLabel}
              </span>
            </div>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-end",
                gap: 6,
              }}
            >
              <span
                style={{
                  fontSize: 20,
                  fontWeight: 500,
                  color: COLORS.textSecondary,
                }}
              >
                예상 소요 · {model.durationLabel}
              </span>
              <span
                style={{
                  fontSize: 24,
                  fontWeight: 700,
                  color: COLORS.emerald,
                }}
              >
                {model.participantLabel}
              </span>
            </div>
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              gap: 18,
              width: "100%",
            }}
          >
            <InfoPill
              label={model.isFallback ? "핵심 기능" : "후보 요일"}
              value={model.daysSummary}
              flex={1}
            />
            <InfoPill
              label={
                model.isFallback
                  ? "지원 연동"
                  : `후보 시간 · ${model.durationLabel}`
              }
              value={model.timeRangeLabel}
              flex={1.15}
            />
            <InfoPill
              label={model.isFallback ? "참여 방식" : "응답 현황"}
              value={model.participantLabel}
              highlight
              flex={1.15}
            />
          </div>
        )}
      </div>

      {/* 하단 푸터 바 */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          paddingTop: 22,
          borderTop: `2px solid ${COLORS.borderMuted}`,
        }}
      >
        <span
          style={{
            fontSize: 22,
            fontWeight: 500,
            color: COLORS.textSecondary,
          }}
        >
          {model.footerHint}
        </span>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "14px 28px",
            borderRadius: 16,
            background: isConfirmed ? COLORS.emerald : COLORS.kakaoYellow,
            color: isConfirmed ? "#FFFFFF" : COLORS.kakaoInk,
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

function InfoPill({
  label,
  value,
  highlight = false,
  flex = 1,
}: {
  label: string;
  value: string;
  highlight?: boolean;
  flex?: number;
}) {
  return (
    <div
      style={{
        flex,
        display: "flex",
        flexDirection: "column",
        gap: 10,
        background: highlight ? COLORS.purpleSoftBg : COLORS.cardBg,
        border: `2px solid ${highlight ? "#D3C6F5" : COLORS.borderMuted}`,
        borderRadius: 22,
        padding: "22px 24px",
      }}
    >
      <span
        style={{
          fontSize: 19,
          fontWeight: 500,
          color: highlight ? COLORS.purple : COLORS.textMuted,
        }}
      >
        {label}
      </span>
      <span
        style={{
          fontSize: 27,
          fontWeight: 700,
          color: highlight ? COLORS.purpleDark : COLORS.textPrimary,
          letterSpacing: "-0.02em",
        }}
      >
        {value}
      </span>
    </div>
  );
}
