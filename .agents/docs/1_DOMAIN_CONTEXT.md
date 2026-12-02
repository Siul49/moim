# 1. Domain Context

**프로젝트 명**: MOIM (AI 캠퍼스·소규모 모임 일정 조율 웹앱)  
**마지막 동기화**: 2026-11-28 (PR `#124` / Phase 0 기준)  
**핵심 목표**: 로그인 없이 초대 링크 하나로 참여자의 가능 시간을 모으고, 외부 캘린더(Google·iCloud·Naver)·에브리타임 시간표 연동과 Gemini AI 맥락 해설로 최적의 모임 시간을 추천·확정하는 웹 서비스.  
**핵심 스택**: `Next.js 15.5`, `React 18`, `TypeScript 5`, `Tailwind CSS v3`, `shadcn/ui`, `Prisma 6 (PostgreSQL)`, `Supabase Auth`, `Gemini 2.5 Flash`, `Vitest 4`, `Playwright 1.59`

### 주요 도메인

| 도메인 | 설명 | 핵심 파일 |
|---|---|---|
| 스케줄링 엔진 | 가용시간 교집합, 외부 일정 바쁨 변환, 빈 시간 계산, `.ics` 파싱/빌드 | `src/lib/scheduling/`, `src/lib/ics/` |
| 일정 저장소 & API | 모임 생성/조회/확정/삭제, 호스트 토큰 쿠키, 참여자 응답 | `src/lib/schedules/`, `src/app/api/schedules/` |
| 캘린더·시간표 연동 | Google OAuth, iCloud CalDAV, Naver, 에브리타임 시간표 변환 | `src/lib/calendar/`, `src/lib/google/`, `src/lib/caldav/`, `src/lib/naver/`, `src/lib/everytime/` |
| AI 추천 해설 | Gemini REST API 기반 추천 1순위 시간 한 줄 맥락 해설 | `src/lib/gemini/insight.ts`, `src/app/api/schedules/[id]/insight/` |
| 인증 & 대시보드 | Supabase Auth 통합 인증, 프로필 완료, 내 모임 대시보드 | `src/app/(auth)/`, `src/app/dashboard/`, `src/lib/supabase/` |

### 주요 변경 이력
- v1 MVP 완성: 게스트 일정 생성·참여·히트맵·확정, Supabase Auth 통합, Google/iCloud/Naver/에브리타임 연동 (2026-06)
- Gemini AI 추천 일정 한 줄 맥락 해설 추가 (PR `#119`), 연동 캘린더 실제 일정 후보 시간 반영 (PR `#120`), 요일 헤더 실제 날짜 `M/D` 표시 (PR `#124`) (2026-06~07)
- Phase 0 위생 정리 및 문서 동기화 (2026-11-28)
