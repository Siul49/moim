# MOIM V2 암묵적 불변 조건 형식 검증 및 반례 보고서

이 문서는 MOIM V2 코드베이스 전체에서 도출한 **17개 암묵적 불변 조건(Implicit Invariants)**의 형식 명세, 리팩토링 전 코드베이스에서 발견한 **10개 실제 반례(Counterexamples)**와 수정 내역, 그리고 `fast-check` 기반 속성 증명 매핑을 기록한다.

---

## 1. 리팩토링 전 코드에서 발견하고 수정한 10대 반례

| ID | 불변 조건 | 기존 코드 반례 (구체 입력) | 실패 메커니즘 | 수정 위치 및 증명 테스트 |
| --- | --- | --- | --- | --- |
| C1 | **인증·게스트 참여자 행 격리** | 로그인 사용자(`userId="u1"`, `name="민지"`) 제출 후 비로그인 게스트(`userId=undefined`)가 `{ name: "민지" }` 제출 | `store.ts` 비로그인 조회 쿼리에 `userId: null` 필터가 없어 로그인 사용자의 행을 덮어씀. `findMyParticipant`도 비로그인 상태에서 로그인 행 매칭 | `src/lib/schedules/store.ts`, `src/app/schedule/[id]/_components/types.ts` · `store.test.ts`, `scheduling.property.test.ts` |
| C2 | **추천 슬롯 최소 소요 시간 보장** | `durationMinutes=120` 모임에서 두 참여자가 `10:00~11:00`(60분)만 겹침 | `toHostSchedule`이 `findCommonSlots`에 `durationMinutes`를 전달하지 않아 60분 슬롯을 1순위 추천으로 반환하고 2시간 대안(`fallbackSlots`)을 은폐 | `src/lib/scheduling/availability.ts`, `src/lib/schedules/store.ts` · `scheduling.property.test.ts`, `store.test.ts` |
| C3 | **공통 시간 구간 대수(멱등성·교환법칙)** | `p.available = [{MON,10,12},{MON,11,13}]` | `findCommonSlots([p])`는 미병합 2개 반환, `findCommonSlots([p,p])`는 중첩 4개 반환($A \cap A \neq A$), 참여자 순서에 따라 결과 순서 변경($A \cap B \neq B \cap A$) | `src/lib/scheduling/availability.ts` (`mergeOverlapping` 정규형 투영) · `scheduling.property.test.ts` |
| C4 | **동일 오리진 리다이렉트(오픈 리다이렉트 차단)** | `raw = "/\t/evil.com"` 또는 `"/\n//evil.com"` | `startsWith("/") && !startsWith("//")`를 통과하지만 WHATWG URL 파서가 `\t`/`\n`을 제거해 `https://evil.com/`으로 이동. `/api/auth/callback`은 `?next=`를 무시 | `src/lib/auth/safe-redirect.ts`, `src/app/api/auth/callback/route.ts` · `auth-security.property.test.ts` |
| C5 | **RFC 5545 UTF-8 75옥텟 폴딩 무손실 & CR 이스케이프** | 72바이트 지점 뒤 이모지 `"🎉"`(`\uD83C\uDF89`) 또는 `title = "회의\r주입"` | `foldLine`이 UTF-16 `.slice(0, cut)`으로 단독 상위 서로게이트에서 멈춰 이모지가 `U+FFFD`로 손상. `escapeIcsText`가 `\r`을 이스케이프하지 않음 | `src/lib/ics/builder.ts` (코드 포인트 이터레이션 + `\r\n\|\r\|\n` 정규화) · `src/lib/ics/__tests__/builder.test.ts` |
| C6 | **TimeSlot 역직렬화 도메인 경계** | `{"day":"MON","startHour":20,"endHour":10}` 또는 `{"startHour":-3,"endHour":99}` | `store.ts` `isTimeSlot`이 `Number.isInteger`만 검사하고 `0 <= startHour < endHour <= 24`를 검사하지 않음 | `src/lib/scheduling/format.ts` (`isValidTimeSlot`, `parseTimeSlotJson`) · `scheduling.property.test.ts` |
| C7 | **후보 날짜 정규 순서 불변성** | `candidateDays: ["2026-12-10", "2026-12-05"]` | `createSchedule`이 중복만 제거하고 정렬하지 않아 그리드 열 순서(`12/10→12/5`)와 추천·대안 정렬(`12/5→12/10`)이 불일치 | `src/lib/schedules/store.ts` (`sortDayKeys` 적용) · `store.test.ts`, `scheduling.property.test.ts` |
| C8 | **복제 제목 80자 경계 접미사 보존** | `"가".repeat(78) + "9회"` (80자) | `"10회"` 증가 후 `.slice(0, 80)`이 뒤쪽 단위 `"회"`를 잘라내 `"가...10"`으로 훼손 | `src/lib/scheduling/date-picker.ts` (`suggestClonedTitle` 접두부 우선 절단) · `scheduling.property.test.ts` |
| C9 | **클라이언트·서버 인증 입력 검증 동치성** | 비밀번호 `"Ab1!xxxx\n"`, 전화번호 `"011-123-4567"` | 클라이언트 `PASSWORD_REGEX`는 `\n` 거부·서버 `passwordSchema`는 허용. 클라이언트 전화번호 정규식은 `011` 허용·서버 `normalizePhoneNumber`는 `010`만 허용 | `src/features/auth/auth.schema.ts` 단일 판정식 공유 · `auth-security.property.test.ts` |
| C10 | **브라우저 모킹 세션 가드 및 쿠키 디코딩** | `url="https://my-example-app.supabase.co"`, `e2e_mock_nickname=%EB%AF%BC%EC%A7%80` | `url.includes("example")` 느슨한 판별과 `decodeURIComponent` 누락으로 한글·`=` 포함 쿠키 손상 | `src/lib/supabase/mock-guard.ts`, `src/lib/supabase/client.ts` · `auth-security.property.test.ts` |
| C11 | **Gemini 해설 따옴표·공백 정규화 (fast-check 자동 발견)** | `text = '" "# \n"'` | 외곽 따옴표 제거를 `trim()` 이전에 1회만 수행해 공백 뒤 중첩된 선행 따옴표(`\"#`)가 UI에 잔존 | `src/lib/gemini/insight.ts` (`\s+` 정규화 후 `^[\s"'\`]+` 제거) · `src/lib/gemini/__tests__/insight.test.ts` |

---

## 2. 전체 17대 암묵적 불변 조건 형식 명세

1. **I1 (인증·게스트 격리)**: $\forall s, u \neq \text{null}, n.\ \text{guestSubmit}(s, n) \implies \text{row}(s, u) \text{ 불변}$.
2. **I2 (최소 소요 시간)**: $\forall s \in \text{findCommonSlots}(P, D).\ (s.\text{endHour} - s.\text{startHour}) \cdot 60 \ge D$.
3. **I3 (구간 대수 정규형)**: $\text{findCommonSlots}$는 시간 단위 진리표 동치($h \in \text{out} \iff \forall p \in P, h \in p$), 멱등성($A \cap A = A$), 교환법칙($A \cap B = B \cap A$), 쌍별 비인접 정렬($\text{end}_i < \text{start}_{i+1}$)을 만족.
4. **I4 (동일 오리진 리다이렉트)**: $\forall s \in \Sigma^*.\ \text{URL}(\text{resolveSafeRedirectPath}(s), O).\text{origin} = O \land \text{path} \notin \{\text{"/login"}, \text{"/signup"}\}$.
5. **I5 (RFC 5545 무손실 폴딩)**: $\forall \text{text} \in \text{Unicode}^*.\ \forall \ell \in \text{lines}(\text{buildIcs}(\text{text})).\ \text{utf8Bytes}(\ell) \le 75 \land \text{unfold}(\text{ics}) \text{ 무손실}$.
6. **I6 (TimeSlot 도메인)**: $\text{isValidTimeSlot}(x) \iff \text{isScheduleDayKey}(x.\text{day}) \land x.\text{startHour}, x.\text{endHour} \in \mathbb{Z} \land 0 \le x.\text{startHour} < x.\text{endHour} \le 24$.
7. **I7 (후보 날짜 전순서)**: `compareDayKeys`는 비반사성·반대칭성·추이성을 만족하며, 저장되는 `candidateDays`는 항상 중복 없는 오름차순.
8. **I8 (복제 제목 상한 및 접미사 보존)**: $2 \le |t.\text{trim}()| \le 80 \implies |\text{suggestClonedTitle}(t)| \le 80$이며 회차 증가 시 단위 접미사 보존.
9. **I9 (클라이언트·서버 검증 동치)**: $\forall s.\ \text{validatePassword}(s) \iff \text{passwordSchema.safeParse}(s).\text{success}$ 및 $\text{isValidPhoneNumber}(s) \iff \text{normalizePhoneNumber}(s) \text{ 성공}$, 정규화 멱등성.
10. **I10 (모킹 세션 프로덕션 차단 및 쿠키 왕복)**: $\text{NODE\_ENV} \neq \text{"development"} \land \text{E2E\_TEST} \neq \text{"true"} \implies \text{shouldUseMockServerSession} = \text{false}$.
11. **I11 (그레고리력 전단사)**: 윤년 규칙(4/100/400) 정확성 및 $\text{parseDateKey}(\text{formatDateKeyFromParts}(y,m,d)) = (y,m,d)$.
12. **I12 (KST 시각 환산 불변성)**: $\text{end} - \text{start} = (\text{endHour} - \text{startHour}) \cdot 3600000\text{ms}$, 레거시 요일은 항상 $(\text{now}, \text{now}+7\text{d}]$ 범위 내 동일 KST 요일.
13. **I13 (최다 참석 대안 최적성·극대성·무중첩)**: $2 \le \text{availableCount} < \text{totalCount}$, 참여자 분할($A \cup B = P, A \cap B = \emptyset$), 결과 간 쌍별 무중첩, 좌우 1시간 확장 불가.
14. **I14 (그리드 직사각형 드래그 대칭성·스냅샷 가역성)**: $\text{rect}(a,b) = \text{rect}(b,a)$, `disabledKeys` 배제, 경로 독립성($a \to b \to a$ 원복).
15. **I15 (달력 격자 및 토글 대합성)**: 셀 수 $\in \{28, 35, 42\}$, 일요일 시작·토요일 종료, `toggle(toggle(S, x), x) = S` ($|S| < \text{max}$).
16. **I16 (Rate Limiter 단조성·격리·윈도우 복구)**: 윈도우 내 첫 $L$회 허용(`remaining` $L-1 \to 0$), $L+1$회부터 `429`, 만료 시 즉시 복구, IP·정책 간 무간섭.
17. **I17 (OG 메타·헤더 보안)**: `hostToken` URL 비노출, `buildOgCacheVersion` 결정성, `buildIcsContentDisposition` 개행 인젝션 0건.

---

## 3. 과거 버그 수정 이력 12대 범주 → 속성 테스트 매핑

| 버그 범주 (주요 커밋) | 속성 테스트 위치 |
| --- | --- |
| 1. 프로덕션 모킹 세션 우회 (`1af329d`) | `src/lib/auth/__tests__/auth-security.property.test.ts` |
| 2. 로그인·OAuth `next`/`redirect` 안전 복귀 (`4157ee8`, `dfb593e`) | `src/lib/auth/__tests__/auth-security.property.test.ts` |
| 3. Gemini 키 공백·thinking 잘림·로그 개인정보 유출 (`b746a1e`, `2efafbc`) | `src/lib/gemini/__tests__/insight.test.ts` |
| 4. 대시보드 `confirmedSlot`/`candidateDays` JSON 파싱 (`0ab7a63`, `1793789`) | `src/lib/scheduling/__tests__/scheduling.property.test.ts` |
| 5. 요일·날짜 헤더 포맷 및 KST 시간대 불일치 (`8dd87d8`) | `src/lib/scheduling/__tests__/scheduling.property.test.ts` |
| 6. 모바일 터치·대각선 고속 드래그 누락/원복 (`670b52f`) | `src/lib/scheduling/__tests__/scheduling.property.test.ts` |
| 7. 인앱 브라우저 클립보드 API 실패 및 상태 오표시 (`e6ef57b`, `fb37e69`) | `src/lib/browser/__tests__/browser.property.test.ts` |
| 8. 네이버 OAuth 공백 이메일·누락 닉네임 (`f726ef0`, `3334d46`, `d28f159`) | `src/lib/auth/__tests__/auth-security.property.test.ts` |
| 9. 회원가입·로그인 입력 정규화 및 클라·서버 불일치 (`e40c252`, `bb84c38`) | `src/lib/auth/__tests__/auth-security.property.test.ts` |
| 10. 참여자 슬롯 확장/병합 왕복 및 본인 식별 (`96a07b7`, `04f739a`, `3c6a1ab`) | `src/lib/scheduling/__tests__/scheduling.property.test.ts`, `store.test.ts` |
| 11. 확정 `.ics` RFC 5545/5987, Google Calendar, 카톡 공지 (`12128c2`) | `src/lib/ics/__tests__/builder.test.ts`, `src/lib/scheduling/__tests__/scheduling.property.test.ts` |
| 12. 후보 시간 범위 초과 소요시간 및 14일 상한 (`a29a4fc`, `3ed497b`) | `src/lib/scheduling/__tests__/scheduling.property.test.ts` |
