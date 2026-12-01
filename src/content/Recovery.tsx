import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { ContentRepository } from '../repository';
import { readArchive } from '../transfer/package';
import { readBackup } from '../transfer/backup';
import { ErrorText, Modal, errorText } from './ui';
import { reviewWorkspace } from '../storage/workspace-name';

type ErrorPlace = 'restore' | 'repair' | 'other';

/** 백업이 아닌 파일(zip 형식이 아님)을 골랐을 때 영문 오류 대신 보이는 안내. */
const NOT_BACKUP_MESSAGE = '전체 백업 파일이 아닙니다. travel-app-backup-…zip 파일을 고르세요.';

/** 평소 공간을 건드리지 않고 복원용 새 검토 공간 주소를 만든다: restore-YYYYMMDD-N. */
function newRestoreWorkspaceUrl() {
  const today = new Date().toISOString().slice(0, 10).replaceAll('-', '');
  const counterKey = `travel-app:restore-space:${today}`;
  let sequence = Math.floor(Math.random() * 900) + 100;
  try {
    sequence = Number(localStorage.getItem(counterKey) ?? '0') + 1;
    localStorage.setItem(counterKey, String(sequence));
  } catch {
    // 저장소를 쓸 수 없으면 무작위 번호를 쓴다.
  }
  return `${location.pathname}?workspace=content&review=restore-${today}-${sequence}`;
}

export default function Recovery({
  repo,
  tripId,
  onClose,
}: {
  repo: ContentRepository;
  tripId?: string;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [errorPlace, setErrorPlace] = useState<ErrorPlace>('other'),
    [status, setStatus] = useState(''),
    [url, setUrl] = useState(''),
    [filename, setFilename] = useState('');
  const [preview, setPreview] = useState<{ blob: Blob; trips: number; cutSeq: number } | null>(null),
    [storage, setStorage] = useState<{ usage?: number; quota?: number; persistent?: boolean }>({});
  const controller = useRef<AbortController | null>(null),
    urlRef = useRef('');
  const assets = useLiveQuery(() => (tripId ? repo.assetStatus(tripId) : []), [repo, tripId], []),
    jobs = useLiveQuery(() => repo.pendingTransfers(), [repo], []),
    headers = useLiveQuery(() => repo.list(), [repo], []),
    libraryCount = useLiveQuery(
      () =>
        repo.library().then(
          (rows) => rows.length,
          () => 0,
        ),
      [repo],
      0,
    ),
    meta = useLiveQuery(() => repo.meta(), [repo]);
  const snapshots = useLiveQuery(() => repo.pendingSnapshots(), [repo], []);
  useEffect(() => {
    void Promise.all([navigator.storage?.estimate?.(), navigator.storage?.persisted?.()])
      .then(([estimate, persistent]) => setStorage({ ...estimate, persistent }))
      .catch(() => {});
    return () => {
      controller.current?.abort();
      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current);
      }
    };
  }, []);
  async function run(fn: (signal: AbortSignal) => Promise<void>, place: ErrorPlace = 'other') {
    const current = new AbortController();
    controller.current = current;
    setBusy(true);
    setError('');
    setErrorPlace(place);
    setStatus('처리 중입니다.');
    try {
      await fn(current.signal);
    } catch (e) {
      const message = errorText(e);
      setError(
        current.signal.aborted
          ? '작업을 취소했습니다. 기존 여행은 보존됩니다.'
          : /quota/i.test(`${e instanceof Error ? e.name : ''} ${message}`)
            ? '저장 공간이 부족해 완료하지 못했습니다. 기존 여행은 보존됩니다. 중단된 준비 작업을 정리하거나 공간을 확보한 뒤 다시 시도하세요.'
            : place === 'restore' && /not recognized/i.test(message)
              ? NOT_BACKUP_MESSAGE
              : message,
      );
      setStatus('');
    } finally {
      setBusy(false);
      controller.current = null;
    }
  }
  const close = () => {
    controller.current?.abort();
    onClose();
  };
  const bytes = (n?: number) => (n === undefined ? '확인할 수 없음' : `${(n / 1024 / 1024).toFixed(1)} MiB`);
  return (
    <Modal title="저장소·백업" onClose={close}>
      <p>이 브라우저의 여행·과거 이력·변경안·재가져오기 기준·영수증과 첨부를 보관합니다.</p>
      <p>
        사용량 {bytes(storage.usage)} / 브라우저 한도 {bytes(storage.quota)} · 영구 보관{' '}
        {storage.persistent === undefined ? '확인할 수 없음' : storage.persistent ? '허용됨' : '미허용'}
      </p>
      <p>
        브라우저가 데이터를 지울 수 있으므로 백업 파일을 별도 위치에 보관하세요. 외부 지도와 AI에는 통신이 필요합니다.
      </p>
      <details>
        <summary>기기 이행 준비 상태</summary>
        <ul>
          <li>보안 컨텍스트: {window.isSecureContext ? '사용 가능' : 'HTTPS 접속 필요'}</li>
          <li>브라우저 DB: {typeof indexedDB !== 'undefined' ? '지원' : '지원되지 않음'}</li>
          <li>
            앱 전용 파일:{' '}
            {typeof navigator.storage?.getDirectory === 'function' ? 'OPFS 지원' : '대체 저장 방식 확인 필요'}
          </li>
          <li>
            오프라인 앱 셸: {navigator.serviceWorker?.controller ? '현재 페이지 제어 중' : '설치·새로고침 후 확인 필요'}
          </li>
        </ul>
        <p>
          기능 지원 표시는 실제 오프라인·백업/복원 검증 결과와 별개입니다. iPhone에서는 사용할 접속 주소와 파일 전달
          범위를 먼저 정한 뒤 확인합니다.
        </p>
      </details>
      <button
        disabled={busy || !navigator.storage?.persist || storage.persistent}
        onClick={() =>
          void run(async () => {
            const persistent = await navigator.storage.persist();
            setStorage((s) => ({ ...s, persistent }));
            setStatus(
              persistent
                ? '브라우저 영구 보관이 허용되었습니다.'
                : '브라우저가 영구 보관을 허용하지 않았습니다. 백업 파일을 보관하세요.',
            );
          })
        }
      >
        브라우저 영구 보관 요청
      </button>
      <h3>전체 백업</h3>
      <button
        disabled={busy || meta?.mode !== 'v2'}
        onClick={() =>
          void run(async (signal) => {
            if (urlRef.current) {
              URL.revokeObjectURL(urlRef.current);
              urlRef.current = '';
              setUrl('');
            }
            const result = await repo.createBackup(signal, setStatus);
            signal.throwIfAborted();
            const next = URL.createObjectURL(result.blob);
            urlRef.current = next;
            setUrl(next);
            setFilename(`travel-app-backup-${result.manifest.snapshotId}.zip`);
            setStatus(
              `전체 백업 생성 완료 · ${result.manifest.tripIds.length}개 여행 · 기준 순번 ${result.manifest.cutSeq}. 파일 저장 후 별도 위치에서 보관을 확인하세요.`,
            );
          })
        }
      >
        전체 백업 만들기
      </button>
      {url ? (
        <p>
          <a href={url} download={filename}>
            검증한 전체 백업 파일 저장
          </a>
        </p>
      ) : null}
      <h3>빈 저장소 전체 복원</h3>
      <p>
        기존 여행이나 준비 자료 보관함이 있으면 복원하지 않습니다. 비공개 영역에서 검증하고 확인 후 여행 목록에
        표시합니다.
      </p>
      {headers.length === 0 && libraryCount > 0 ? (
        <div className="notice">
          <p>
            이 공간의 준비 자료 보관함에 {libraryCount}건이 있어 전체 복원을 할 수 없습니다. 복원하면 공간이 바뀌어
            보관함이 보이지 않게 됩니다. → `새 빈 공간 열기`에서 복원하거나, 보관함 건을 파일로 저장해 두세요.
          </p>
          <button onClick={() => window.open(newRestoreWorkspaceUrl(), '_blank')}>새 빈 공간 열기</button>
        </div>
      ) : null}
      {headers.length > 0 ? (
        <div className="notice">
          <p>
            이 공간에 여행 {headers.length}개가 있어 전체 복원을 할 수 없습니다. 전체 복원은 빈 공간에서만 합니다. → `새
            빈 공간 열기`
          </p>
          <button onClick={() => window.open(newRestoreWorkspaceUrl(), '_blank')}>새 빈 공간 열기</button>
        </div>
      ) : null}
      <label className="file-picker">
        전체 백업 복원 (travel-app-backup-*.zip)
        <input
          type="file"
          accept=".zip,application/zip"
          disabled={busy || headers.length > 0 || meta?.mode !== 'v2'}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) {
              void run(async (signal) => {
                setPreview(null);
                const result = await readBackup(file, signal);
                setPreview({ blob: file, trips: result.manifest.tripIds.length, cutSeq: result.manifest.cutSeq });
                setStatus('백업 파일 검증 완료. 복원 내용을 확인하세요.');
              }, 'restore');
            }
          }}
        />
      </label>
      <ErrorText error={errorPlace === 'restore' ? error : ''} />
      {preview ? (
        <div className="notice">
          <p>
            복원 미리보기: {preview.trips}개 여행 · 기준 순번 {preview.cutSeq}
          </p>
          <button
            disabled={busy || headers.length > 0}
            onClick={() =>
              void run(async (signal) => {
                const jobId = await repo.prepareRestore(preview.blob, signal, setStatus);
                await repo.activateRestore(jobId, signal);
                setPreview(null);
                setStatus(
                  `전체 복원 완료. 복원한 여행은 이 공간(${reviewWorkspace(location.search) ?? '평소 공간'})에 있습니다. 여행 메뉴에서 전환해 쓰세요.`,
                );
              })
            }
          >
            확인 후 전체 복원
          </button>
          <button disabled={busy} onClick={() => setPreview(null)}>
            복원 보류
          </button>
        </div>
      ) : null}
      {tripId ? (
        <>
          <h3>선택 여행의 오프라인 첨부</h3>
          <p>
            현재와 과거 이력에서 필요한 바이트를 해시로 확인합니다. 준비 {assets.filter((a) => a.ready).length}/
            {assets.length}개
          </p>
          {assets.map((a) => (
            <p key={a.hash}>
              {a.title} · {bytes(a.byteLength)} · {a.ready ? '오프라인 준비됨' : '누락 또는 손상 · 복구 필요'}
            </p>
          ))}
          <label className="file-picker">
            첨부 사진만 복구 (여행·계획은 바뀌지 않음)
            <input
              type="file"
              accept=".zip,application/zip"
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) {
                  void run(async (signal) => {
                    const archive = await readArchive(file, signal);
                    const count = await repo.repairAssets(tripId, archive.assets, signal);
                    setStatus(`${count}개 첨부를 복구했습니다. 계획·본문·기록은 보존됩니다.`);
                  }, 'repair');
                }
              }}
            />
          </label>
          <ErrorText error={errorPlace === 'repair' ? error : ''} />
        </>
      ) : null}
      <h3>중단된 준비 작업</h3>
      <p>정리는 미공개 복원 영역과 준비 작업만 제거합니다. 현재·과거 여행의 첨부는 유지합니다.</p>
      {snapshots.map((s) => (
        <div className="content-row" key={s.snapshotId}>
          <p>백업 준비 · 기준 순번 {s.cutSeq}</p>
          <button
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await repo.discardSnapshot(s.snapshotId);
                setStatus('백업 준비 작업을 정리했습니다.');
              })
            }
          >
            백업 준비 작업 정리
          </button>
        </div>
      ))}
      {jobs.map((j) => (
        <div className="content-row" key={j.jobId}>
          <p>
            {j.mode === 'restore' ? '전체 복원 준비' : '패키지 준비'} · {j.status}
          </p>
          {j.mode === 'restore' && j.status === 'ready' ? (
            <button
              disabled={busy}
              onClick={() =>
                void run(async (signal) => {
                  await repo.activateRestore(j.jobId, signal);
                  setStatus('준비된 전체 복원을 완료했습니다.');
                })
              }
            >
              준비된 전체 복원 적용
            </button>
          ) : null}
          <button
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await repo.discardTransfer(j.jobId);
                setStatus('미공개 준비 작업을 정리했습니다.');
              })
            }
          >
            준비 작업 정리
          </button>
        </div>
      ))}
      <button
        disabled={busy}
        onClick={() =>
          void run(async () => {
            const count = await repo.collectOrphanAssets();
            setStatus(`참조 없는 임시 첨부 ${count}개를 정리했습니다.`);
          })
        }
      >
        참조 없는 임시 첨부 정리
      </button>
      {busy ? <button onClick={() => controller.current?.abort()}>진행 작업 취소</button> : null}
      <ErrorText error={errorPlace === 'other' ? error : ''} />
      {status ? <p role="status">{status}</p> : null}
    </Modal>
  );
}
