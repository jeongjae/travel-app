import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const files = [
  'src/styles.css',
  ...readdirSync('src/content')
    .filter((name) => name.endsWith('.css'))
    .map((name) => `src/content/${name}`),
];

/** `:root`의 토큰 정의를 뺀 규칙에서 해당 속성의 값을 모은다. */
function values(property: RegExp) {
  return files.flatMap((file) => {
    const css = readFileSync(file, 'utf8').replace(/:root\s*\{[^{}]*\}/g, '');
    return [...css.matchAll(property)].map((match) => `${file}: ${match[1]}`);
  });
}

describe('디자인 토큰', () => {
  it('글자 크기·굵기는 토큰만 쓴다', () => {
    const raw = values(/^\s*font-(?:size|weight):\s*([^;]+);/gm).filter(
      (value) => !/: (var\(--(font|weight)-[a-z]+\)|inherit)$/.test(value),
    );
    expect(raw).toEqual([]);
  });

  it('모서리는 토큰, 알약, 원만 쓴다', () => {
    const raw = values(/^\s*border(?:-[a-z]+-[a-z]+)?-radius:\s*([^;]+);/gm).filter(
      (value) => !/: ((var\(--radius-(sm|md|lg)\)|0|999px|50%)( |$))+$/.test(value),
    );
    expect(raw).toEqual([]);
  });
});
