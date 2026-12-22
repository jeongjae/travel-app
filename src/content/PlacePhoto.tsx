import { useEffect, useState } from 'react';
import type { ContentRevision } from '../contracts/v2';
import type { ContentRepository } from '../repository';
import { googleImagesUrl } from './photo-search';
import { preparePhoto } from './photo-resize';
import { savePlacePhoto, type PhotoCredit } from './place-photo';
import { ErrorText, Modal, errorText } from './ui';

type Place = Extract<ContentRevision, { kind: 'place' }>;

const GOOGLE_CREDIT: PhotoCredit = { artist: '구글 이미지 검색', license: '', licenseUrl: '', pageUrl: '' };

/** 시트를 연 채로 연결이 끊기거나 돌아와도 검색 칸 안내가 바로 바뀌게 한다. */
function useOnline() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);
  return online;
}
type Mode = 'search' | 'file' | 'paste';

const MODES: { mode: Mode; label: string }[] = [
  { mode: 'search', label: '구글 이미지' },
  { mode: 'file', label: '사진 선택' },
  { mode: 'paste', label: '붙여넣기' },
];

/** 고른 사진(검색 결과 또는 기기 사진)을 미리 본다. */
type Picked = { blob: Blob; credit?: PhotoCredit; previewUrl: string };

function usePreviewUrl(blob: Blob | undefined) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!blob) {
      setUrl('');
      return;
    }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}

/** 클립보드에서 이미지 하나를 읽는다. 지원하지 않거나 거부되면 undefined. */
async function readClipboardImage(): Promise<Blob | undefined> {
  if (!navigator.clipboard?.read) {
    return undefined;
  }
  const items = await navigator.clipboard.read();
  for (const item of items) {
    const type = item.types.find((value) => value.startsWith('image/'));
    if (type) {
      return item.getType(type);
    }
  }
  return undefined;
}

/**
 * Q1 "사진 넣기" 시트: 구글 이미지 검색(새 탭에서 복사 → 붙여넣기), 기기 사진 선택, 붙여넣기 세 갈래로
 * 사진 하나를 골라 장소 대표 사진으로 저장한다. 구글 검색은 API가 없어(공식 API는 신규 가입 중단) 브라우저로 연다.
 */
export function PlacePhotoSheet({
  repo,
  place,
  regionName,
  onClose,
  onSaved,
}: {
  repo: ContentRepository;
  place: Place;
  regionName?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [mode, setMode] = useState<Mode>('search');
  const [term, setTerm] = useState([place.payload.name, regionName].filter(Boolean).join(' '));
  const [picked, setPicked] = useState<{ blob: Blob; credit?: PhotoCredit } | undefined>(undefined);
  const [source, setSource] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pasteHelp, setPasteHelp] = useState(false);
  const previewUrl = usePreviewUrl(picked?.blob);
  const online = useOnline();

  function reset(next: Mode) {
    setMode(next);
    setPicked(undefined);
    setError('');
  }

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  // 구글 이미지에서 복사해 온 사진은 출처를 '구글 이미지 검색'으로 남긴다(개인용, 저작권 표시 없음).
  const pickBlob = (blob: Blob, credit: PhotoCredit | undefined = mode === 'search' ? GOOGLE_CREDIT : undefined) =>
    run(async () => {
      // 저장 전에 미리 열어 보아 이미지가 아닌 것은 여기서 거절한다.
      await preparePhoto(blob);
      setPicked({ blob, credit });
    });

  const save = () =>
    run(async () => {
      if (!picked) {
        return;
      }
      const photo = await preparePhoto(picked.blob);
      const credit =
        picked.credit ??
        (source.trim() ? { artist: source.trim(), license: '', licenseUrl: '', pageUrl: '' } : undefined);
      await savePlacePhoto(repo, place, photo, credit);
      onSaved();
    });

  const pasteArea = (
    <section aria-label="붙여넣기">
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          void run(async () => {
            const blob = await readClipboardImage().catch(() => undefined);
            if (blob) {
              await preparePhoto(blob);
              setPicked({ blob, credit: mode === 'search' ? GOOGLE_CREDIT : undefined });
            } else {
              setPasteHelp(true);
            }
          })
        }
      >
        복사한 사진 붙여넣기
      </button>
      <div
        className="paste-target"
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-label="사진 붙여넣는 칸"
        onPaste={(event) => {
          event.preventDefault();
          const item = [...event.clipboardData.items].find((entry) => entry.type.startsWith('image/'));
          const file = item?.getAsFile();
          if (file) {
            void pickBlob(file);
          } else {
            setError('붙여 넣은 내용에 사진이 없습니다.');
          }
        }}
      >
        {pasteHelp ? '이 칸을 길게 눌러 붙여넣기를 고르세요.' : '또는 이 칸을 눌러 붙여 넣으세요.'}
      </div>
    </section>
  );

  const preview: Picked | undefined = picked && previewUrl ? { ...picked, previewUrl } : undefined;

  const hasPhoto = Boolean(
    place.payload.assetRefs.find((asset) => asset.role === 'hero') ?? place.payload.assetRefs[0],
  );

  return (
    <Modal title={hasPhoto ? '장소 사진 바꾸기' : '장소 사진 넣기'} onClose={onClose}>
      <p className="photo-place-name">{place.payload.name}</p>
      <div className="segment-control photo-modes" role="tablist" aria-label="사진 넣는 방법">
        {MODES.map((item) => (
          <button
            key={item.mode}
            type="button"
            role="tab"
            aria-selected={mode === item.mode}
            className={mode === item.mode ? 'selected' : ''}
            onClick={() => reset(item.mode)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {mode === 'search' ? (
        online ? (
          <section aria-label="구글 이미지 검색">
            <form
              className="photo-search-form"
              onSubmit={(event) => {
                event.preventDefault();
                window.open(googleImagesUrl(term), '_blank', 'noopener');
              }}
            >
              <label>
                검색어
                <input value={term} onChange={(event) => setTerm(event.target.value)} />
              </label>
              <button type="submit" disabled={!term.trim()}>
                구글에서 찾기
              </button>
            </form>
            <ol className="muted photo-steps">
              <li>구글 사진을 길게 눌러 &lsquo;이미지 복사&rsquo;</li>
              <li>이 탭으로 돌아와 &lsquo;복사한 사진 붙여넣기&rsquo;</li>
            </ol>
            {pasteArea}
          </section>
        ) : (
          <p className="notice">인터넷 연결이 필요합니다. 사진 선택이나 붙여넣기는 지금도 할 수 있습니다.</p>
        )
      ) : null}
      {mode === 'file' ? (
        <section aria-label="사진 선택">
          <label className="file-button">
            사진 고르기
            <input
              type="file"
              accept="image/*"
              aria-label="사진 파일"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) {
                  void pickBlob(file);
                }
              }}
            />
          </label>
        </section>
      ) : null}
      {mode === 'paste' ? pasteArea : null}
      {preview ? (
        <figure className="photo-preview">
          <img src={preview.previewUrl} alt={`${place.payload.name} 미리보기`} />
          <figcaption className="muted">
            {preview.credit
              ? [preview.credit.artist, preview.credit.license].filter(Boolean).join(' · ')
              : '직접 넣은 사진'}
            {preview.credit?.pageUrl ? (
              <>
                {' · '}
                <a href={preview.credit.pageUrl} target="_blank" rel="noreferrer">
                  출처 페이지
                </a>
              </>
            ) : null}
          </figcaption>
        </figure>
      ) : null}
      {preview && !preview.credit ? (
        <label>
          출처 (선택)
          <input value={source} onChange={(event) => setSource(event.target.value)} placeholder="예: 내가 찍은 사진" />
        </label>
      ) : null}
      {busy ? <p role="status">사진을 처리하는 중입니다.</p> : null}
      <ErrorText error={error} />
      <div className="button-row dialog-actions">
        <button type="button" className="primary" disabled={busy || !preview} onClick={() => void save()}>
          이 사진 쓰기
        </button>
        <button type="button" onClick={onClose}>
          취소
        </button>
      </div>
    </Modal>
  );
}
