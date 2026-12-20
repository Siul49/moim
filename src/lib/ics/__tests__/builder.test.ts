import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { buildIcs } from "../builder";

const unfoldIcs = (content: string) => content.replace(/\r\n /g, "");
const unescapeIcs = (text: string) =>
  text
    .replace(/\\n/g, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\");

describe("RFC 5545 buildIcs Formal Invariants (Counterexample C5 & Bug #11)", () => {
  test("반례 C5 회귀: 72바이트 경계 이모지 서로게이트 쌍 절단 없음 및 \\r 인젝션 차단", () => {
    const boundaryTitle = `${"a".repeat(64)}🎉🎊🥳모임\r\nFAKE:LINE\rCRONLY`;
    const { icsContent } = buildIcs({
      uid: "boundary-test@moim.app",
      title: boundaryTitle,
      startAt: new Date("2026-12-05T10:00:00Z"),
      endAt: new Date("2026-12-05T12:00:00Z"),
    });

    for (const line of icsContent.split("\r\n")) {
      expect(Buffer.byteLength(line, "utf8")).toBeLessThanOrEqual(75);
      expect(line).not.toContain("\r");
      expect(line).not.toContain("\n");
    }
    expect(Buffer.from(icsContent, "utf8").toString("utf8")).toBe(icsContent);
    expect(icsContent).not.toContain("\uFFFD");

    const unfolded = unfoldIcs(icsContent);
    const summaryLine = unfolded.split("\r\n").find((l) => l.startsWith("SUMMARY:"))!;
    expect(unescapeIcs(summaryLine.slice("SUMMARY:".length))).toBe(
      boundaryTitle.replace(/\r\n|\r/g, "\n"),
    );
  });

  test("I5: 임의 유니코드(한글·이모지·구두점·CRLF) 입력에 대해 모든 물리 줄 <= 75 UTF-8 옥텟 및 무손실 복원", () => {
    const richTextArb = fc
      .array(fc.constantFrom("가", "나", "🎉", "👨‍👩‍👧", "a", ";", ",", "\\", "\n", "\r", "\r\n", " "), {
        minLength: 1,
        maxLength: 80,
      })
      .map((parts) => parts.join(""));

    fc.assert(
      fc.property(richTextArb, richTextArb, (title, description) => {
        const { icsContent } = buildIcs({
          uid: "prop@moim.app",
          title,
          description,
          startAt: new Date("2026-12-05T10:00:00Z"),
          endAt: new Date("2026-12-05T11:00:00Z"),
        });

        expect(icsContent.endsWith("\r\n")).toBe(true);
        const physicalLines = icsContent.slice(0, -2).split("\r\n");
        for (const line of physicalLines) {
          expect(Buffer.byteLength(line, "utf8")).toBeLessThanOrEqual(75);
          expect(line).not.toMatch(/[\r\n]/);
        }
        expect(Buffer.from(icsContent, "utf8").toString("utf8")).toBe(icsContent);

        const unfoldedLines = unfoldIcs(icsContent).split("\r\n");
        const summary = unfoldedLines.find((l) => l.startsWith("SUMMARY:"))!.slice("SUMMARY:".length);
        const desc = unfoldedLines.find((l) => l.startsWith("DESCRIPTION:"))!.slice("DESCRIPTION:".length);
        expect(unescapeIcs(summary)).toBe(title.replace(/\r\n|\r/g, "\n"));
        expect(unescapeIcs(desc)).toBe(description.replace(/\r\n|\r/g, "\n"));
      }),
      { numRuns: 150 },
    );
  });
});
