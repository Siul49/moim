# 2. Execution Plan

**현재 단계**: `v2 실사용 디벨롭 진행 (Phase 1 + Phase 2-A·B 완료)`  
**마지막 동기화**: 2026-12-01

### 완료된 작업 (v1 MVP + Phase 0)
- [x] Next.js 15.5 + Tailwind v3 + shadcn/ui + Prisma 6 (PostgreSQL) + Supabase Auth 기반 구축
- [x] CI/CD 파이프라인 구축 (PostgreSQL 16 서비스 + `lint → test → build → Chromium E2E` + PR/이슈 템플릿 검사)
- [x] 게스트 우선 모임 생성(`/schedule/create`) 및 참여·히트맵·결과 화면(`/schedule/[id]`) 구현
- [x] 외부 캘린더(Google OAuth, iCloud CalDAV, Naver) 및 에브리타임 시간표 연동 구현
- [x] 연동 캘린더 실제 일정 후보 시간 자동 반영 (PR `#120`) 및 요일 헤더 날짜 `M/D` 표시 (PR `#124`)
- [x] Gemini 2.5 Flash 기반 추천 일정 한 줄 맥락 해설 구현 (PR `#119`)
- [x] Phase 0 위생 정리 (`.env.example` 프로젝트 ref 마스킹, `ensure-sqlite-schema.mjs` PostgreSQL 가드, 문서 최신화)

### 향후 작업 (v2 디벨롭 로드맵)
- [x] **Phase 1 — 실사용 전환 UX**
  - [x] 카카오톡 공유용 동적 OG 이미지/메타태그 (모임 제목·후보 기간·응답 인원·확정 상태·`?v=` 캐시 무효화)
  - [x] 모바일 터치 드래그 그리드 개선 (Pointer Events 통합·스냅샷 직사각형 드래그·sticky 시간열·실시간 범위 배지)
  - [x] 카카오톡·SNS 인앱 브라우저 OAuth 예외 대응 (감지·`kakaotalk://`/`intent://` 외부 브라우저 전환·Google OAuth 가드)
  - [x] 확정 일정 `.ics` 서버 다운로드 API(`/api/schedules/[id]/ics`)·연동 Google 캘린더 원클릭 등록·단톡방 확정 공지 복사
  - [x] 전체 UX 흐름 P0·P1 마감 정리 (CI `ubuntu-24.04`, 대시보드 `CalendarBoard` 파싱, 로그인 안전 복귀, 데모/404 제거·리마인드 복사, 상단 바·랜딩 CTA·내 모임 참여 조회·프로덕션 개발 라우트 가드)
- [ ] **Phase 2 — 리텐션 & 차별화**
  - [ ] 응답 마감 카운트다운 및 미응답자 리마인드 공유 문구 생성
  - [x] 이전 모임 설정 복제(정기 팀플/동아리용 — `/schedule/create?from=<id>`, 회차 자동 +1, 내 모임/확정 화면 진입점)
  - [x] Gemini 해설 고도화 (1순위·차선책 비교, 전원 불가 시 최다 참석 대안·불참자 조율 근거 및 요약 폴백)
- [ ] **인프라/정리**
  - [x] `prisma/schema.prisma` 레거시 `User`/`SocialAccount` 모델 정리 여부 결정 (#127에서 제거, `profiles`를 `Profile`로 매핑)
  - [x] Public 저장소 내 `docs/archive/legacy-business-plans/` 및 `docs/survey/` 개인정보 정리
