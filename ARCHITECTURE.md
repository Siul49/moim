# MOIM V2 아키텍처

MOIM V2는 **카카오톡 단톡방용 무로그인 특정 날짜(`YYYY-MM-DD`) 약속 조율기** 단일 목적에 맞춘 경량 풀스택 구조다.

## 디렉터리 구조

```text
moim/
├── prisma/
│   └── schema.prisma                     # PostgreSQL 스키마 (Profile=public.profiles 매핑, Schedule, ScheduleParticipant)
├── docs/
│   ├── README.md                         # 문서 인덱스
│   └── v2/
│       ├── product-flow.md               # V2 단일 사용자 흐름 기준 문서
│       └── invariants-proof.md           # 17대 암묵적 불변 조건 형식 검증·반례·속성 테스트 매핑
├── scripts/
│   └── with-database-url.mjs             # .env 로드 및 CLI 실행 래퍼
├── e2e/
│   ├── host-flow.spec.ts                 # 비로그인 모임 생성 → 링크 발급 → 호스트 결과 진입
│   ├── participant-flow.spec.ts          # 특정 날짜 응답·수정·재제출 → 결과 보기 → 호스트 확정
│   └── auth-dashboard.spec.ts            # 회원가입 → 로그인 → 대시보드 모임 관리·계정 설정
└── src/
    ├── middleware.ts                     # Supabase 세션 갱신 및 /dashboard 보호 (api/og, api/health 제외)
    ├── types/
    │   └── schedule.ts                   # DayCode, DateKey, ScheduleDayKey, TimeSlot, ParticipantAvailability
    ├── features/
    │   ├── auth/auth.schema.ts           # 클라이언트·서버 공용 비밀번호·전화번호·가입·로그인 Zod 스키마
    │   └── schedules/schedule.schema.ts  # 모임 생성·응답·확정 Zod 스키마
    ├── hooks/
    │   ├── useCopyFeedback.ts            # 복사 완료 피드백 훅
    │   └── useGridDragSelection.ts       # Pointer Events 기반 모바일/데스크톱 직사각형 드래그 훅
    ├── components/moim/
    │   ├── AuthShared.tsx                # 인증 레이아웃·소셜 로그인·비밀번호·약관 공용 컴포넌트
    │   ├── HeatmapGrid.tsx               # 응답 밀도 히트맵 그리드
    │   ├── InAppBrowserBanner.tsx        # 카카오톡·인스타 인앱 브라우저 감지 및 외부 브라우저 전환 배너
    │   └── MoimTopBar.tsx                # 상단 네비게이션
    ├── lib/
    │   ├── api-handler.ts                # 공통 API 래퍼 (Rate Limit, 세션, Zod 검증, 구조화 에러 처리)
    │   ├── errors.ts                     # MoimError, UnauthorizedError, ForbiddenError
    │   ├── observability.ts              # JSON 한 줄 형식 서버 에러 로깅
    │   ├── prisma.ts                     # Prisma 싱글턴 클라이언트
    │   ├── rate-limit.ts                 # IP 기반 고정 윈도우 Rate Limiter
    │   ├── utils.ts                      # Tailwind 클래스 병합(cn)
    │   ├── auth/                         # naver.ts, safe-redirect.ts, session.ts
    │   ├── browser/                      # clipboard.ts, in-app-browser.ts
    │   ├── gemini/insight.ts             # Gemini 추천·대안 일정 요약 + 사실 기반 폴백
    │   ├── ics/builder.ts                # RFC 5545 코드 포인트 안전 75옥텟 폴딩 .ics 빌더
    │   ├── og/                           # schedule-og.ts (뷰모델·메타데이터), card-template.tsx (Satori 카드·폰트 로더)
    │   ├── profiles/                     # index.ts (public.profiles 서버 접근 단일 창구, Prisma), client.ts (브라우저는 /api/auth/me 경유)
    │   ├── schedules/store.ts            # 모임·참여자·확정 Prisma 트랜잭션 스토어
    │   ├── scheduling/                   # format.ts, availability.ts, fallback-slots.ts, confirmed-calendar.ts, date-picker.ts, grid-drag.ts
    │   └── supabase/                     # env.ts, mock-guard.ts, server.ts, mock-server.ts, client.ts
    └── app/
        ├── page.tsx                      # 랜딩 페이지
        ├── layout.tsx, globals.css       # 루트 레이아웃(Vercel Analytics/Speed Insights 포함), 전역 스타일
        ├── error.tsx, not-found.tsx      # 전역 런타임 에러 복구 및 404 안내 화면
        ├── (auth)/                       # login, signup, signup/additional-info, forgot-password, reset-password/complete
        ├── dashboard/                    # 통합 내 모임 일정 관리(/dashboard, /dashboard/meetings), 계정 설정(/dashboard/settings)
        ├── schedule/
        │   ├── create/                   # 무로그인 1화면 모임 생성(DateCalendarPicker, CreateScheduleClient)
        │   └── [id]/                     # 모임방(ScheduleRoomClient, HostResultPanel, GuestStatusPanels)
        └── api/
            ├── health/route.ts           # DB 연결 헬스체크 (200 ok / 503 degraded)
            ├── og/                       # default, schedule/[id] 동적 OG PNG
            ├── auth/                     # login, signup, logout, me, callback, naver/*, profile/complete, forgot-password, reset-password/complete
            └── schedules/                # POST /api/schedules, GET/PATCH/DELETE /api/schedules/[id], availability, ics, insight
```
