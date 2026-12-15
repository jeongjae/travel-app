/** 일정에서 다른 화면으로 나갈 때 누른 단추. 돌아오면 같은 높이에 보이고 포커스를 받는다. */
export type ReturnSpot = { key: string; top: number };

const find = (key: string) => document.querySelector<HTMLElement>(`[data-return="${CSS.escape(key)}"]`);

export function markReturnSpot(key: string): ReturnSpot | undefined {
  const element = find(key);
  return element ? { key, top: element.getBoundingClientRect().top } : undefined;
}

/**
 * 저장해 둔 자리로 돌린다. 위쪽 사진이 늦게 그려지면 높이가 밀리므로, 사용자가 손대기 전까지 잠깐 다시 맞춘다.
 * 반환값은 정리 함수다.
 */
export function restoreReturnSpot(spot: ReturnSpot): () => void {
  const element = find(spot.key);
  if (!element) {
    return () => {};
  }
  const place = () => window.scrollBy(0, element.getBoundingClientRect().top - spot.top);
  place();
  element.focus({ preventScroll: true });
  const observer = new ResizeObserver(place);
  observer.observe(document.body);
  const inputs = ['pointerdown', 'wheel', 'touchstart', 'keydown'] as const;
  const stop = () => {
    observer.disconnect();
    window.clearTimeout(timer);
    inputs.forEach((type) => window.removeEventListener(type, stop));
  };
  const timer = window.setTimeout(stop, 1500);
  inputs.forEach((type) => window.addEventListener(type, stop, { passive: true }));
  return stop;
}
