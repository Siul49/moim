# 3. File Index Map

**마지막 동기화**: 2026-11-28 (PR `#124` 기준)

### 설정 파일 (루트)
| 파일 | 역할 |
|---|---|
| `package.json` | 의존성 및 스크립트 (`dev`, `build`, `lint`, `test`, `test:e2e`) |
| `prisma/schema.prisma` | PostgreSQL 멀티 스키마(`public`, `auth`) Prisma 모델 정의 |
| `tsconfig.json` | TypeScript 설정 (`@/` 경로 별칭) |
| `tailwind.config.ts` | Tailwind v3 + shadcn HSL 디자인 토큰 |
| `vitest.config.ts` | 단위/통합 테스트 설정 (jsdom) |
| `playwright.config.ts` | E2E 테스트 설정 (Chromium) |
| `.eslintrc.json` / `commitlint.config.js` | 린트 및 커밋 컨벤션 강제 |

### 핵심 소스 코드 (`src/`)
| 경로 | 역할 |
|---|---|
| `src/app/page.tsx` | `/` 랜딩 페이지 |
| `src/app/(auth)/*` | 로그인, 회원가입, 추가정보, 비밀번호 재설정 |
| `src/app/schedule/create/` | 호스트 모임 생성 페이지 및 `CreateScheduleClient` |
| `src/app/schedule/[id]/` | 참여자 입력·히트맵·결과 페이지(`ScheduleRoomClient`) 및 `_components/` 패널·결과 뷰 |
| `src/app/dashboard/*` | 로그인 사용자 대시보드, 내 모임 관리, 설정 |
| `src/app/calendar/connect/` | 외부 캘린더 연동 관리 페이지 |
| `src/app/api/schedules/*` | 모임 CRUD, 가용시간 제출, Gemini AI 해설, 확정 `.ics` 다운로드 API |
| `src/app/api/og/*` | 카카오톡·SNS 공유용 동적 OG 이미지 (`default`, `schedule/[id]`) |
| `src/app/api/{google,icloud,naver,everytime,calendar}/*` | 외부 캘린더·시간표 연동 API |
| `src/components/moim/*` | 공용 UI 모듈(`MoimTopBar`, `MoimPrimitives`, `SchedulerPreview`, `CalendarBoard`, `HeatmapGrid`, `ProviderGlyph`, `InAppBrowserBanner`, `reference-ui.tsx` 호환 배럴) |
| `src/features/{auth,schedules}/*` | Zod 입력 검증 스키마 |
| `src/hooks/*` | 타임 그리드 드래그(`useGridDragSelection.ts`), 클립보드 복사 피드백(`useCopyFeedback.ts`), 캘린더 연동(`useCalendarConnections.ts`) 공용 훅 |
| `src/lib/browser/*` | 인앱 브라우저 판별·외부 전환 딥링크(`in-app-browser.ts`), 클립보드 복사(`clipboard.ts`) |
| `src/lib/og/*` | 동적 OG 메타데이터·캐시 키·Pretendard 폰트 로더·카드 템플릿 |
| `src/lib/scheduling/*` | 가용시간 교집합, 대안 시간 산출(`fallback-slots.ts`), 공통 포맷(`format.ts`), 바쁨 블록 변환, 빈 시간 계산, 직사각형 드래그(`grid-drag.ts`), 확정 캘린더(`confirmed-calendar.ts`), 복제 템플릿(`schedule-template.ts`), `.ics` 파싱 |
| `src/lib/schedules/*` | Prisma 일정 저장소(`store.ts`) 및 호스트 쿠키 |
| `src/lib/gemini/insight.ts` | Gemini 2.5 Flash 추천·차선책·대안 시간 해설 생성기 및 요약 폴백 |
| `src/lib/{calendar,google,caldav,naver,everytime,ics}/*` | 외부 연동 어댑터 및 클라이언트 |
| `src/lib/supabase/*` | Supabase SSR/브라우저/어드민 클라이언트 |
| `src/types/*` | 도메인 TypeScript 인터페이스 |

### CI/CD 및 문서
| 경로 | 역할 |
|---|---|
| `.github/workflows/ci.yml` | PostgreSQL 16 + `lint → test → build → Chromium E2E` |
| `.github/workflows/{issue,pr}-compliance.yml` | 이슈·PR 템플릿 자동 검증 |
| `README.md`, `ARCHITECTURE.md`, `convention.md` | 프로젝트 가이드 및 협업 규격 |
| `docs/v1/*`, `docs/MOIM_role_screen/*` | PRD, User Flow, 20장 화면 시안 |
