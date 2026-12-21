import { useEffect, useRef } from 'react';

const guardKey = 'travelAppBackGuard';

/**
 * 브라우저 뒤로 가기(iPhone 가장자리 밀기 포함)를 앱 안의 뒤로 가기로 바꾼다.
 *
 * 앱 화면 상태는 주소에 담기지 않으므로, 돌아갈 곳이 생기면 같은 주소로 보호 기록 하나를 쌓아 둔다.
 * 뒤로 가기로 그 기록이 빠지면 `back()`을 부른다. 화면이 바뀐 뒤에도 돌아갈 곳이 남아 있으면 보호 기록을 다시 쌓고,
 * 남지 않았으면 쌓지 않으므로 그다음 뒤로 가기는 평소처럼 앱 밖으로 나간다.
 *
 * @param back 앱 안에서 한 단계 돌아간다. 돌아갔으면 true, 돌아갈 곳이 없으면 false.
 * @param canGoBack 지금 앱 안에 돌아갈 곳(열린 창·하위 화면)이 있는지.
 */
export function useBrowserBack(back: () => boolean, canGoBack: () => boolean) {
  const armed = useRef(false);
  const latest = useRef({ back, canGoBack });
  latest.current = { back, canGoBack };
  useEffect(() => {
    const onPop = () => {
      armed.current = false;
      latest.current.back();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  // 매 화면 갱신 뒤: 돌아갈 곳이 생겼는데 보호 기록이 없으면 하나 쌓는다.
  useEffect(() => {
    if (!armed.current && latest.current.canGoBack()) {
      window.history.pushState({ [guardKey]: true }, '', window.location.href);
      armed.current = true;
    }
  });
}

/** 열려 있는 창(dialog)을 닫는다. 창의 Esc 취소와 같은 길(onCancel → onClose)을 쓴다. 닫을 창이 없으면 false. */
export function closeOpenDialog() {
  const dialogs = [...document.querySelectorAll('dialog[open]')];
  const top = dialogs.at(-1);
  if (!top) {
    return false;
  }
  top.dispatchEvent(new Event('cancel', { cancelable: true }));
  return true;
}

/** 열려 있는 창이 있는지. */
export function hasOpenDialog() {
  return document.querySelector('dialog[open]') !== null;
}
