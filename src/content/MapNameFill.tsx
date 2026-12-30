import { useCallback, useEffect, useRef, useState } from 'react';
import type { ContentRevision, TripDataset } from '../contracts/v2';
import { aiApiBase } from '../hosting';
import type { ContentRepository } from '../repository';
import {
  AiApiError,
  loadToken,
  loginWithPasskey,
  needsLogin,
  readAuthState,
  saveToken,
  tokenExpired,
} from './ai-client';
import { fillMapNames, notTried } from './map-name-fill';
import { errorText } from './ui';

type Place = Extract<ContentRevision, { kind: 'place' }>;
type Region = Extract<ContentRevision, { kind: 'region' }>;

/**
 * 지도 검색어가 빈 해외 장소를 AI가 채운다. 로그인돼 있으면 알아서 채우고,
 * 패스키 로그인은 브라우저가 사용자의 누름을 요구해 그때만 버튼을 보인다.
 */
export function MapNameFill({
  repo,
  header,
  places,
  regions,
  onFilled,
}: {
  repo: ContentRepository;
  header: TripDataset['header'];
  places: readonly Place[];
  regions: readonly Region[];
  onFilled: (message: string) => void;
}) {
  const [mode, setMode] = useState<'hidden' | 'login' | 'filling'>('hidden');
  const [error, setError] = useState('');
  const running = useRef(false);
  const latest = useRef({ repo, header, places, regions, onFilled });
  useEffect(() => {
    latest.current = { repo, header, places, regions, onFilled };
  });
  const wanted = notTried(places).length;

  const fill = useCallback(async () => {
    // 열려 있는 입력 창의 저장이 충돌하지 않도록, 창이 있으면 다음에 한다.
    if (running.current || document.querySelector('dialog[open]')) {
      return;
    }
    running.current = true;
    setMode('filling');
    setError('');
    try {
      const now = latest.current;
      const { filled, missed } = await fillMapNames(now.repo, now.header, notTried(now.places), now.regions);
      setMode('hidden');
      // 못 찾은 곳이 있으면 버튼이 말없이 사라지지 않게 알린다.
      const parts = [
        filled ? `지도 검색어 ${filled}곳을 AI가 채웠습니다.` : '',
        missed ? `${missed}곳은 AI가 확인하지 못했습니다. 장소 이름에 도시를 함께 적으면 다시 찾습니다.` : '',
      ];
      if (filled || missed) {
        now.onFilled(parts.filter(Boolean).join(' '));
      }
    } catch (cause) {
      if (needsLogin(cause)) {
        saveToken(null);
        setMode('login');
      } else if (cause instanceof AiApiError && cause.status === 404) {
        // 서버가 아직 이 기능을 지원하지 않는다.
        setMode('hidden');
      } else {
        setError(errorText(cause));
        setMode('login');
      }
    } finally {
      running.current = false;
    }
  }, []);

  useEffect(() => {
    if (!wanted) {
      return;
    }
    const token = loadToken();
    if (token && !tokenExpired(token)) {
      void fill();
    } else if (aiApiBase) {
      void readAuthState().then((state) => {
        if (state === 'logged-out' || state === 'expired') {
          setMode('login');
        }
      });
    }
  }, [wanted, header.tripId, fill]);

  async function login() {
    setError('');
    try {
      const token = loadToken();
      if (!token || tokenExpired(token)) {
        await loginWithPasskey();
      }
      await fill();
    } catch (cause) {
      setError(errorText(cause));
    }
  }

  if (!wanted || mode === 'hidden') {
    return null;
  }
  return (
    <div className="map-name-fill" role="status">
      {mode === 'filling' ? (
        <p className="muted">AI가 지도 검색어를 채우는 중…</p>
      ) : (
        <button type="button" onClick={() => void login()}>
          지도 검색어 {wanted}곳 AI로 채우기 (Face ID)
        </button>
      )}
      {error ? <p className="muted">{error}</p> : null}
    </div>
  );
}
