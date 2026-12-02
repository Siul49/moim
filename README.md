# MOIM

MOIM은 주최자가 모임 링크를 만들고, 참여자가 로그인 없이 가능한 시간을 제출하면 공통 가능한 시간과 Gemini AI 한 줄 맥락 해설을 추천해 주는 일정 조율 앱입니다.

## 빠른 시작

```powershell
npm ci
# .env.example을 복사해 .env를 만들고 PostgreSQL(Supabase 또는 로컬 Postgres) DATABASE_URL 설정
npx prisma db push
npm run dev
```

`prisma/schema.prisma`는 **PostgreSQL** (`public`, `auth` 멀티 스키마) 기반입니다. 실제 배포나 로컬 개발 환경에서는 `.env.example`을 기준으로 `.env`를 준비하세요.

## 검증 명령

```powershell
npm run lint
npm run test                 # PostgreSQL DATABASE_URL 필요 (store.test.ts 포함)
npm run test:coverage
npm run build
npm run test:e2e -- --project=chromium
```

PostgreSQL 없이 순수 유닛 테스트만 빠르게 검증하려면:

```powershell
npx vitest run --exclude "src/lib/schedules/__tests__/store.test.ts"
```

## 주요 구현 기능 (v1 기준)

- **게스트 우선 일정 조율**: 로그인 없이 모임 생성(`/schedule/create`) 및 참여·히트맵·결과 확인(`/schedule/[id]`)
- **캘린더·시간표 연동**: Google Calendar OAuth, iCloud CalDAV, Naver Calendar, `.ics` 파서/빌더, 에브리타임 시간표 연동
- **AI 추천 해설**: Gemini 2.5 Flash 기반 1순위·차선책 비교, 최다 참석 대안 안내 및 요약 폴백 (`/api/schedules/[id]/insight`)
- **통합 인증 및 대시보드**: Supabase Auth 기반 로그인·대시보드(`/dashboard`, `/dashboard/meetings`, `/dashboard/settings`)

## 먼저 읽을 문서

1. `docs/README.md`: 현재 문서 기준과 v1/v2 구분
2. `docs/v1/prd.md`: 제품 요구사항 정의서
3. `ARCHITECTURE.md`: 코드 구조와 테스트 전략
4. `convention.md`: 커밋, 브랜치, 이슈, PR 규칙
5. `.agents/docs/`: AI 에이전트용 도메인·실행계획·파일인덱스·API 명세

## 현재 안정성 기준

- CI(`.github/workflows/ci.yml`)는 PostgreSQL 16 서비스 위에서 `lint → test → build → Chromium E2E`를 실행합니다.
- `.env`, 로컬 DB, Playwright 결과물, 문서 제출용 바이너리는 Git에 올리지 않습니다.
