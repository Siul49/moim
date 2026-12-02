import Link from "next/link";
import { CalendarDays, CheckCircle2, MousePointerClick, Share2 } from "lucide-react";
import {
  HeatmapGrid,
  MoimShell,
  MoimTopBar,
} from "@/components/moim/reference-ui";
import { ScrollReveal } from "@/components/ui/scroll-reveal";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

const FLOW_STEPS = [
  {
    icon: CalendarDays,
    title: "01. 특정 날짜 선택 후 바로 생성",
    description:
      "제목, 소요 시간, 후보 날짜와 시간 범위만 고르면 초대 링크가 즉시 만들어집니다.",
  },
  {
    icon: MousePointerClick,
    title: "02. 단톡방 공유와 모바일 드래그",
    description:
      "참여자는 로그인 없이 링크를 열어 이름과 가능한 시간만 드래그해 제출합니다.",
  },
  {
    icon: Share2,
    title: "03. 추천·대안 확인 후 1탭 확정",
    description:
      "전원 가능 시간과 최다 참석 대안을 확인하고 확정 공지 복사와 .ics·Google 캘린더 저장까지 끝냅니다.",
  },
];

const SAMPLE_RECOMMENDED = [
  "12/5(토) 19:00",
  "12/6(일) 18:00",
  "12/4(금) 19:30",
];

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    redirect("/dashboard");
  }

  return (
    <MoimShell className="bg-gradient-to-b from-white via-white to-brand-bg-muted overflow-x-hidden">
      <MoimTopBar />

      <section className="mx-auto flex max-w-5xl flex-col items-center px-6 pb-16 pt-20 text-center">
        <ScrollReveal duration={500}>
          <div className="mb-6 inline-flex items-center rounded-full border border-brand-border-muted bg-brand-bg-light px-5 py-2 text-xs font-bold text-brand-purple">
            무로그인 단톡방 약속 조율
          </div>
        </ScrollReveal>

        <ScrollReveal duration={600} delay={80}>
          <h1 className="max-w-3xl text-4xl font-extrabold leading-tight tracking-normal text-brand-text-primary sm:text-6xl">
            날짜만 고르고 링크를 보내세요
          </h1>
        </ScrollReveal>

        <ScrollReveal duration={600} delay={160}>
          <p className="mt-6 max-w-2xl text-lg font-medium leading-8 text-brand-text-secondary sm:text-xl">
            로그인 없이 후보 날짜를 골라 단톡방에 공유하면, 참여자가 모바일
            드래그로 가능 시간을 입력하고 겹치는 시간과 대안을 바로 확인할 수
            있습니다.
          </p>
        </ScrollReveal>

        <ScrollReveal duration={600} delay={240}>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
            <Link
              href="/schedule/create"
              className="inline-flex h-12 items-center justify-center rounded-xl bg-brand-purple px-7 text-base font-extrabold text-white shadow-md transition-all duration-200 hover:bg-brand-purple-hover active:scale-95 no-underline"
            >
              지금 모임 만들기
            </Link>
            <Link
              href="/login"
              className="inline-flex h-12 items-center justify-center rounded-xl border border-brand-border-gray bg-white px-7 text-base font-bold text-brand-text-primary shadow-sm transition-all duration-200 hover:border-brand-purple hover:bg-brand-bg-light active:scale-95 no-underline"
            >
              로그인
            </Link>
          </div>
        </ScrollReveal>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-14">
        <div className="grid gap-6 md:grid-cols-3">
          {FLOW_STEPS.map((step) => (
            <div
              key={step.title}
              className="rounded-[1.75rem] border border-brand-border-muted bg-white p-6 shadow-premium"
            >
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-brand-border-muted bg-brand-bg-muted text-brand-purple">
                <step.icon className="h-5 w-5" />
              </span>
              <h2 className="mt-4 text-lg font-extrabold text-brand-text-primary">
                {step.title}
              </h2>
              <p className="mt-2 text-sm font-medium leading-6 text-brand-text-secondary">
                {step.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-14 px-6 py-16 lg:grid-cols-2 lg:items-center">
        <ScrollReveal direction="left" duration={700} className="w-full">
          <div className="rounded-[2rem] border border-brand-border-muted bg-white p-6 shadow-premium-lg sm:p-8">
            <div className="mb-5 flex items-center gap-2 text-lg font-extrabold text-brand-purple">
              <CheckCircle2 className="h-5 w-5" />
              참여자 응답 히트맵 · 추천 시간 예시
            </div>
            <HeatmapGrid days={["12/4 (금)", "12/5 (토)", "12/6 (일)"]} />
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              {SAMPLE_RECOMMENDED.map((slot, index) => (
                <div
                  key={slot}
                  className="rounded-2xl border border-brand-border-muted bg-brand-bg-light p-4 shadow-sm"
                >
                  <span className="rounded-full bg-brand-bg-muted px-3 py-1 text-xs font-bold text-brand-purple">
                    {index + 1}순위
                  </span>
                  <p className="mt-3 text-sm font-extrabold text-brand-text-primary">
                    {slot}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </ScrollReveal>

        <ScrollReveal direction="right" duration={700} className="w-full">
          <div className="lg:ml-auto lg:max-w-md">
            <h2 className="text-3xl font-extrabold leading-tight text-brand-text-primary sm:text-4xl">
              전원 가능 시간부터 최다 참석 대안까지 한눈에 확인합니다
            </h2>
            <p className="mt-5 text-lg font-medium leading-8 text-brand-text-secondary">
              전원 가능한 1·2순위 추천 시간과 불참자가 가장 적은 대안 시간을
              한 화면에서 바로 비교하고 확정할 수 있습니다.
            </p>
          </div>
        </ScrollReveal>
      </section>

      <section className="mx-6 my-14">
        <div className="mx-auto max-w-4xl rounded-[2rem] bg-brand-purple px-6 py-14 text-center text-white shadow-premium-lg">
          <h2 className="text-3xl font-extrabold tracking-tight text-white">
            지금 바로 약속 시간을 모아보세요
          </h2>
          <p className="mt-3 text-base font-medium text-brand-purple-ring">
            회원가입 없이 바로 링크를 만들고, 단톡방에서 응답을 받을 수 있습니다.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3.5">
            <Link
              href="/schedule/create"
              className="inline-flex h-12 items-center justify-center rounded-xl bg-white px-7 text-base font-extrabold text-brand-purple shadow-md transition-colors hover:bg-brand-purple-ring no-underline"
            >
              지금 모임 만들기
            </Link>
            <Link
              href="/login"
              className="inline-flex h-12 items-center justify-center rounded-xl border border-white/40 px-7 text-base font-bold text-white transition-colors hover:bg-white/10 no-underline"
            >
              로그인
            </Link>
          </div>
        </div>
      </section>
    </MoimShell>
  );
}
