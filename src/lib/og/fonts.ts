import { readFile } from "node:fs/promises";
import path from "node:path";

export interface OgFontConfig {
  name: string;
  data: ArrayBuffer;
  weight: 500 | 700;
  style: "normal";
}

let cachedFontsPromise: Promise<OgFontConfig[]> | null = null;

function toArrayBuffer(buffer: Buffer): ArrayBuffer {
  return buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  ) as ArrayBuffer;
}

/**
 * Satori(next/og)는 woff2를 지원하지 않으므로 로컬에 번들된 Pretendard 서브셋 WOFF를 로드한다.
 * 프로세스 수명 동안 메모리에 캐시해 카카오톡 스크래퍼 요청당 디스크 I/O를 방지한다.
 */
export function loadOgFonts(): Promise<OgFontConfig[]> {
  if (cachedFontsPromise) {
    return cachedFontsPromise;
  }

  cachedFontsPromise = (async () => {
    const fontDir = path.join(process.cwd(), "src", "app", "fonts", "og");
    const targets: Array<{ file: string; weight: 500 | 700 }> = [
      { file: "Pretendard-Medium.subset.woff", weight: 500 },
      { file: "Pretendard-Bold.subset.woff", weight: 700 },
    ];

    const loaded: OgFontConfig[] = [];
    for (const target of targets) {
      try {
        const buffer = await readFile(path.join(fontDir, target.file));
        loaded.push({
          name: "Pretendard",
          data: toArrayBuffer(buffer),
          weight: target.weight,
          style: "normal",
        });
      } catch (error) {
        console.error(`[og] 폰트 로드 실패 (${target.file}):`, error);
      }
    }

    // 로드 실패 시 다음 요청에서 재시도할 수 있도록 캐시 초기화
    if (loaded.length === 0) {
      cachedFontsPromise = null;
    }

    return loaded;
  })();

  return cachedFontsPromise;
}
