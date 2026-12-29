import { describe, expect, it } from 'vitest';
import { showDevTools } from '../src/content/deploy-env';

describe('개발용 항목 표시', () => {
  it('공개 배포에서는 숨기고 로컬 실행에서는 보인다', () => {
    expect(showDevTools('jeongjae.github.io')).toBe(false);
    expect(showDevTools('127.0.0.1')).toBe(true);
    expect(showDevTools('localhost')).toBe(true);
  });
});
