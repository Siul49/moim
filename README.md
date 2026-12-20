# MOIM

MOIM은 로그인 없이 15초 만에 특정 날짜(`YYYY-MM-DD`) 후보 모임 링크를 만들어 카카오톡 단톡방에 공유하고, 모바일 드래그로 가능 시간을 모아 확정·공지·캘린더 추가까지 끝내는 약속 조율 웹 앱입니다.

## 빠른 시작

```powershell
npm ci
# .env.example을 복사해 .env를 만들고 Supabase PostgreSQL DATABASE_URL / DIRECT_URL 및 Auth 키 설정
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

## 주요 구현 기능 (V2 기준)

- **무로그인 1화면 특정 날짜 생성**: 로그인 없이 제목·소요 시간·달력 특정 날짜(최대 14일)·시간 범위만 골라 초대 링크 발급 (`/schedule/create`)
- **단톡방 공유·모바일 드래그 응답**: 카카오톡 동적 OG 카드(`/api/og/schedule/[id]`), 모바일 터치 드래그 입력, 참여자 응답 수정·재제출 (`/schedule/[id]`)
- **추천·최다 참석 대안·AI 요약**: 전원 가능 시간 1·2순위와 불참자 최소화 대안, Gemini 2.5 Flash 해설(API 키 미설정 시 사실 기반 요약 폴백, `/api/schedules/[id]/insight`)
- **확정 마무리**: 단톡방 확정 공지 1탭 복사, `.ics` 다운로드(`/api/schedules/[id]/ics`), Google 캘린더 웹 일정 추가, 같은 설정으로 다음 모임 복제
- **선택적 계정·대시보드**: Supabase Auth 기반 로그인 후 내가 만들거나 참여한 모임 목록 관리(`/dashboard`, `/dashboard/meetings`, `/dashboard/settings`)

## 먼저 읽을 문서

1. `docs/v2/product-flow.md`: 현재 V2 단일 사용자 흐름 및 리셋 기준 문서
2. `docs/README.md`: 문서 인덱스와 v1 보존 문서 구분
3. `ARCHITECTURE.md`: 현재 코드 폴더 구조와 테스트 전략
4. `convention.md`: 커밋, 브랜치, 이슈, PR 규칙
5. `.agents/docs/`: AI 에이전트용 도메인·실행계획·파일인덱스·API 명세

## 현재 안정성 기준

- CI(`.github/workflows/ci.yml`)는 PostgreSQL 16 서비스 위에서 `Prisma db push → lint → test → build → Chromium E2E`를 실행합니다.
- `.env`, 로컬 DB, Playwright 결과물, 문서 제출용 바이너리는 Git에 올리지 않습니다.
