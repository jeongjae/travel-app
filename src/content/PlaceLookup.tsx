import { useState } from 'react';
import type { PlaceLookupRequest, PlaceLookupResult } from '../place-lookup-contract';
import { aiFetch, loadToken, tokenExpired } from './ai-client';
import { ErrorText, errorText } from './ui';

/** 이름이나 링크만 넣고 AI가 분류·휴무·예약·안내를 채우게 한다. 채운 값은 저장 전에 고칠 수 있다. */
export function PlaceLookup({
  query,
  timeZone,
  region,
  onFound,
}: {
  query: string;
  timeZone: string;
  region: string;
  onFound: (result: PlaceLookupResult) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const token = loadToken();
  if (!token || tokenExpired(token)) {
    return <p className="muted">더보기의 AI 도우미에서 로그인하면 이름만 넣고 나머지를 AI로 채울 수 있습니다.</p>;
  }

  async function search() {
    setBusy(true);
    setError('');
    setNote('');
    try {
      const request: PlaceLookupRequest = { query: query.trim(), timeZone, region };
      const found = await aiFetch<PlaceLookupResult>('/api/place-lookup', request);
      if (!found.found) {
        setError('어느 장소인지 확인하지 못했습니다. 도시 이름을 함께 적거나 링크를 넣어 보세요.');
        return;
      }
      onFound(found);
      setNote('채웠습니다. 영업시간과 휴무는 방문 전에 확인하세요.');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button type="button" disabled={busy || !query.trim()} onClick={() => void search()}>
        {busy ? '찾는 중…' : 'AI로 채우기'}
      </button>
      <p className="muted" role="status">
        {note || '이름이나 지도 링크를 적고 누르면 종류·휴무·예약·안내를 찾습니다.'}
      </p>
      <ErrorText error={error} />
    </div>
  );
}
