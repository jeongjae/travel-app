import { useState, type ReactNode } from 'react';
import type { PrepState } from '../guide-import/draft';
import { buildPrepFile, prepFileName } from '../guide-import/prep-file';
import type { ContentRepository } from '../storage/content-repository';
import type { PrepLibrarySummary } from '../storage/prep-library';
import { ActionMenu } from './ActionMenu';
import {
  defaultLibraryName,
  isStaleError,
  libraryContentFromPrep,
  localToday,
  prepFileFromEntry,
  prepStateFromEntry,
  type ReadyPrepFile,
} from './prep-store';

type Props = {
  repo: ContentRepository;
  prep: PrepState;
  /** 고른 건의 미리보기를 연다. 반영은 기존 준비 자료 미리보기가 맡는다. */
  onPreview: (file: ReadyPrepFile) => void;
  /** 미리보기가 열려 있으면 목록 아래에 보인다. */
  preview: ReactNode;
  download: (text: string, fileName: string) => void;
};

const STALE_MESSAGE = '다른 창에서 바뀌었습니다. 목록을 다시 읽었습니다.';
const EMPTY_MESSAGE = "보관함이 비어 있습니다. 가이드를 받은 뒤 '보관함에 저장'을 누르세요.";

type Pending =
  | { kind: 'rename'; entry: PrepLibrarySummary; name: string }
  | { kind: 'overwrite'; entry: PrepLibrarySummary }
  | { kind: 'delete'; entry: PrepLibrarySummary };

function savedDate(iso: string) {
  const date = new Date(iso);
  const two = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** 목적지별 준비 자료 보관함(이 기기 DB, 전체 백업에 포함). 저장·불러오기·이름 바꾸기·덮어쓰기·파일 저장·삭제. */
export function PrepLibrary({ repo, prep, onPreview, preview, download }: Props) {
  const [naming, setNaming] = useState<string | null>(null);
  const [entries, setEntries] = useState<PrepLibrarySummary[] | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const content = libraryContentFromPrep(prep);

  async function reload() {
    const rows = await repo.library();
    setEntries([...rows].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
  }

  /** 저장 동작을 하나씩만 돌리고, 판 충돌이면 목록을 다시 읽어 알린다. */
  async function run(action: () => Promise<string>) {
    if (busy) {
      return;
    }
    setBusy(true);
    try {
      const message = await action();
      setPending(null);
      setStatus(message);
      if (entries !== null) {
        await reload();
      }
    } catch (error) {
      setPending(null);
      if (isStaleError(error)) {
        await reload();
        setStatus(STALE_MESSAGE);
      } else {
        setStatus(error instanceof Error ? `저장하지 못했습니다. ${error.message}` : '저장하지 못했습니다.');
      }
    } finally {
      setBusy(false);
    }
  }

  function save(name: string) {
    if (!content) {
      return;
    }
    void run(async () => {
      await repo.saveLibraryEntry(name, content);
      setNaming(null);
      return '보관함에 저장했습니다.';
    });
  }

  function toggleList() {
    setStatus('');
    if (entries !== null) {
      setEntries(null);
      setPending(null);
      return;
    }
    void reload().catch(() => setStatus('보관함을 읽지 못했습니다.'));
  }

  async function openEntry(entryId: string) {
    setStatus('');
    try {
      const file = prepFileFromEntry(await repo.libraryEntry(entryId));
      if (file) {
        onPreview(file);
      } else {
        setStatus('이 건에는 읽을 수 있는 가이드가 없어 불러올 수 없습니다.');
      }
    } catch (error) {
      if (isStaleError(error)) {
        await reload();
        setStatus(STALE_MESSAGE);
      }
    }
  }

  async function saveFile(entryId: string) {
    setStatus('');
    try {
      const entry = await repo.libraryEntry(entryId);
      const text = buildPrepFile(prepStateFromEntry(entry), localToday());
      if (text) {
        download(text, prepFileName(entry.destination));
      } else {
        setStatus('이 건에는 가이드가 없어 파일로 저장할 수 없습니다.');
      }
    } catch (error) {
      if (isStaleError(error)) {
        await reload();
        setStatus(STALE_MESSAGE);
      }
    }
  }

  function confirmPending() {
    if (!pending) {
      return;
    }
    const { entry } = pending;
    if (pending.kind === 'rename') {
      const name = pending.name;
      void run(async () => {
        await repo.renameLibraryEntry(entry.entryId, entry.revision, name);
        return '이름을 바꿨습니다.';
      });
    } else if (pending.kind === 'overwrite' && content) {
      void run(async () => {
        await repo.overwriteLibraryEntry(entry.entryId, entry.revision, content);
        return `"${entry.name}"에 지금 준비 자료를 저장했습니다.`;
      });
    } else if (pending.kind === 'delete') {
      void run(async () => {
        await repo.deleteLibraryEntry(entry.entryId, entry.revision);
        return `"${entry.name}"을(를) 삭제했습니다.`;
      });
    }
  }

  function pendingBox(entry: PrepLibrarySummary) {
    if (!pending || pending.entry.entryId !== entry.entryId) {
      return null;
    }
    if (pending.kind === 'rename') {
      return (
        <div className="notice">
          <label>
            새 이름
            <input
              value={pending.name}
              maxLength={200}
              onChange={(event) => setPending({ ...pending, name: event.target.value })}
            />
          </label>
          <div className="button-row prep-actions">
            <button
              type="button"
              className="primary"
              disabled={busy || pending.name.trim() === ''}
              onClick={confirmPending}
            >
              이름 저장
            </button>
            <button type="button" onClick={() => setPending(null)}>
              취소
            </button>
          </div>
        </div>
      );
    }
    const text =
      pending.kind === 'delete'
        ? '삭제하면 되살릴 수 없습니다. 남기려면 먼저 파일로 저장하세요.'
        : `"${entry.name}"을(를) 지금 준비 자료(가이드·고른 것·취향 답)로 바꿉니다.`;
    return (
      <div role="alert" className="notice">
        <p>{text}</p>
        <button type="button" className="danger" disabled={busy} onClick={confirmPending}>
          {pending.kind === 'delete' ? '삭제' : '덮어쓰기'}
        </button>
        <button type="button" onClick={() => setPending(null)}>
          취소
        </button>
      </div>
    );
  }

  return (
    <section className="prep-library" aria-label="준비 자료 보관함">
      <h4>보관함</h4>
      <p className="muted">
        목적지별로 여러 건을 이 기기에 남깁니다. 전체 백업에 함께 들어갑니다. 여행지·날짜는 넣지 않습니다.
      </p>
      <div className="button-row prep-actions">
        <button
          type="button"
          disabled={!content || busy}
          onClick={() => {
            setStatus('');
            setNaming(defaultLibraryName(prep, localToday()));
          }}
        >
          보관함에 저장
        </button>
        <button type="button" aria-expanded={entries !== null} onClick={toggleList}>
          보관함에서 불러오기
        </button>
      </div>
      {naming !== null ? (
        <div className="notice">
          <label>
            보관함 이름
            <input value={naming} maxLength={200} onChange={(event) => setNaming(event.target.value)} />
          </label>
          <div className="button-row prep-actions">
            <button
              type="button"
              className="primary"
              disabled={busy || naming.trim() === ''}
              onClick={() => save(naming)}
            >
              저장
            </button>
            <button type="button" onClick={() => setNaming(null)}>
              취소
            </button>
          </div>
        </div>
      ) : null}
      {status ? <p role="status">{status}</p> : null}
      {entries !== null && entries.length === 0 ? <p className="muted">{EMPTY_MESSAGE}</p> : null}
      {entries !== null && entries.length > 0 ? (
        <ul className="prep-library-list" aria-label="보관함 목록">
          {entries.map((entry) => (
            <li key={entry.entryId} className="prep-library-item">
              <div className="prep-library-line">
                <div>
                  <strong>{entry.name}</strong>
                  <p className="muted">
                    {entry.destination} · 저장 {savedDate(entry.updatedAt)} · 항목 {entry.itemCount}개 · 고른 것{' '}
                    {entry.chosenCount}건
                  </p>
                </div>
                <div className="prep-library-tools">
                  <button type="button" onClick={() => void openEntry(entry.entryId)}>
                    불러오기
                  </button>
                  <ActionMenu
                    label={`${entry.name} 보관함 메뉴`}
                    actions={[
                      {
                        label: '이름 바꾸기',
                        onSelect: () => setPending({ kind: 'rename', entry, name: entry.name }),
                      },
                      {
                        label: '이 내용으로 덮어쓰기',
                        disabled: !content,
                        onSelect: () => setPending({ kind: 'overwrite', entry }),
                      },
                      { label: '파일로 저장', onSelect: () => void saveFile(entry.entryId) },
                      { label: '삭제', danger: true, onSelect: () => setPending({ kind: 'delete', entry }) },
                    ]}
                  />
                </div>
              </div>
              {pendingBox(entry)}
            </li>
          ))}
        </ul>
      ) : null}
      {preview}
    </section>
  );
}
