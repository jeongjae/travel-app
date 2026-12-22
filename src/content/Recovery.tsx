import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { browserStorage } from '../guide-import/draft';
import type { ContentRepository } from '../repository';
import { readArchive } from '../transfer/package';
import { readBackup } from '../transfer/backup';
import { formatDayTime, lastBackupText, needsBackup, readLastBackup, writeLastBackup } from './last-backup';
import { ErrorText, errorText } from './ui';
import { reviewWorkspace } from '../storage/workspace-name';

/** 결과·오류 문구를 누른 단추 가까이에 보이기 위한 구역 이름. */
type Place = 'backup' | 'restore' | 'repair' | 'other';

/** 화면을 떠난 뒤에도 시작된 파일 저장이 끝날 수 있도록 남겨 두는 시간. */
const KEEP_DOWNLOAD_MS = 60_000;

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

function saveFile(url: string, filename: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
}

/** 1024 기준 크기를 MB·GB로 적는다. */
function formatBytes(bytes?: number) {
  if (bytes === undefined) {
    return '확인할 수 없음';
  }
  const megabytes = bytes / 1024 / 1024;
  return megabytes < 1024 ? `${megabytes.toFixed(1)} MB` : `${(megabytes / 1024).toFixed(1)} GB`;
}

function persistenceText(persistent?: boolean) {
  if (persistent === undefined) {
    return '확인할 수 없음';
  }
  return persistent ? '허용됨' : '미허용';
}

/** 백업·복원 페이지. 더보기의 하위 화면과 여행이 없는 시작 화면이 함께 쓴다. */
export default function Recovery({
  repo,
  tripId,
  backLabel,
  onBack,
}: {
  repo: ContentRepository;
  tripId?: string;
  backLabel: string;
  onBack: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [place, setPlace] = useState<Place>('other');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [url, setUrl] = useState('');
  const [filename, setFilename] = useState('');
  const [lastBackup, setLastBackup] = useState(() => readLastBackup(browserStorage(), location.search));
  const [preview, setPreview] = useState<{
    blob: Blob;
    trips: number;
    tripNames: string[];
    createdAt: string;
  } | null>(null);
  const [restoredTrips, setRestoredTrips] = useState<number | null>(null);
  const [storage, setStorage] = useState<{ usage?: number; quota?: number; persistent?: boolean }>({});
  const controller = useRef<AbortController | null>(null);
  const urlRef = useRef('');
  const assets = useLiveQuery(() => (tripId ? repo.assetStatus(tripId) : []), [repo, tripId]);
  const jobs = useLiveQuery(() => repo.pendingTransfers(), [repo], []);
  const snapshots = useLiveQuery(() => repo.pendingSnapshots(), [repo], []);
  const headers = useLiveQuery(() => repo.list(), [repo]);
  const libraryCount = useLiveQuery(
    () =>
      repo.library().then(
        (rows) => rows.length,
        () => 0,
      ),
    [repo],
  );
  const meta = useLiveQuery(() => repo.meta(), [repo]);

  useEffect(() => {
    void Promise.all([navigator.storage?.estimate?.(), navigator.storage?.persisted?.()])
      .then(([estimate, persistent]) => setStorage({ ...estimate, persistent }))
      .catch(() => {});
    return () => {
      controller.current?.abort();
      const lastUrl = urlRef.current;
      if (lastUrl) {
        setTimeout(() => URL.revokeObjectURL(lastUrl), KEEP_DOWNLOAD_MS);
      }
    };
  }, []);

  function failureText(failure: unknown, aborted: boolean, failedPlace: Place) {
    const message = errorText(failure);
    if (aborted) {
      return '작업을 취소했습니다. 기존 여행은 보존됩니다.';
    }
    if (/quota/i.test(`${failure instanceof Error ? failure.name : ''} ${message}`)) {
      return '저장 공간이 부족해 완료하지 못했습니다. 기존 여행은 보존됩니다. 문제 해결에서 중단된 작업을 정리하거나 공간을 확보한 뒤 다시 시도하세요.';
    }
    if (failedPlace === 'restore' && message.includes('원천 패키지입니다.')) {
      return '전체 백업 파일이 아닙니다. 여행 파일은 `더보기 → 고급 → 여행 파일 가져오기`에서 여세요.';
    }
    if (failedPlace === 'restore' && /not recognized/i.test(message)) {
      return NOT_BACKUP_MESSAGE;
    }
    return message;
  }
  async function run(nextPlace: Place, work: (signal: AbortSignal) => Promise<void>) {
    const current = new AbortController();
    controller.current = current;
    setBusy(true);
    setPlace(nextPlace);
    setError('');
    setStatus('처리 중입니다.');
    try {
      await work(current.signal);
    } catch (failure) {
      setError(failureText(failure, current.signal.aborted, nextPlace));
      setStatus('');
    } finally {
      setBusy(false);
      controller.current = null;
    }
  }

  async function createBackup(signal: AbortSignal) {
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = '';
      setUrl('');
    }
    const result = await repo.createBackup(signal, setStatus);
    signal.throwIfAborted();
    const nextUrl = URL.createObjectURL(result.blob);
    const nextFilename = `travel-app-backup-${result.manifest.snapshotId}.zip`;
    urlRef.current = nextUrl;
    setUrl(nextUrl);
    setFilename(nextFilename);
    const at = new Date();
    writeLastBackup(browserStorage(), location.search, at);
    setLastBackup({ state: 'at', at });
    setStatus(
      `백업 파일을 만들었습니다 · 여행 ${result.manifest.tripIds.length}개. 파일을 iCloud·PC 등 다른 곳에도 보관하세요.`,
    );
    saveFile(nextUrl, nextFilename);
  }
  async function checkBackupFile(file: File, signal: AbortSignal) {
    setPreview(null);
    const { manifest, rows } = await readBackup(file, signal);
    const tripNames = rows.trip_headers
      .map((trip) =>
        trip && typeof trip === 'object' && 'name' in trip && typeof trip.name === 'string' ? trip.name.trim() : '',
      )
      .filter(Boolean);
    setPreview({ blob: file, trips: manifest.tripIds.length, tripNames, createdAt: manifest.createdAt });
    setStatus('백업 파일을 확인했습니다. 아래 내용이 맞으면 복원하세요.');
  }
  async function restore(backup: { blob: Blob; trips: number }, signal: AbortSignal) {
    const jobId = await repo.prepareRestore(backup.blob, signal, setStatus);
    await repo.activateRestore(jobId, signal);
    setPreview(null);
    setRestoredTrips(backup.trips);
    setStatus(
      backup.trips > 1
        ? `복원을 마쳤습니다 · 여행 ${backup.trips}개. 날짜가 가장 가까운 여행이 열렸고, 맨 위 여행 이름을 눌러 다른 여행으로 바꿀 수 있습니다.`
        : `복원을 마쳤습니다 · 여행 ${backup.trips}개. 복원된 여행이 열렸습니다.`,
    );
  }
  async function repairPhotos(file: File, signal: AbortSignal) {
    if (!tripId) {
      return;
    }
    const archive = await readArchive(file, signal);
    const count = await repo.repairAssets(tripId, archive.assets, signal);
    setStatus(`사진 ${count}개를 복구했습니다. 여행·계획·기록은 그대로입니다.`);
  }
  async function requestPersistence() {
    const persistent = await navigator.storage.persist();
    setStorage((current) => ({ ...current, persistent }));
    setStatus(
      persistent
        ? '브라우저 영구 보관이 허용되었습니다.'
        : '브라우저가 영구 보관을 허용하지 않았습니다. 백업 파일을 보관하세요.',
    );
  }

  const feedback = (where: Place) =>
    place === where ? (
      <>
        <ErrorText error={error} />
        {status ? <p role="status">{status}</p> : null}
      </>
    ) : null;
  const now = new Date();
  const missing = assets?.filter((asset) => !asset.ready) ?? [];
  const loaded = headers !== undefined && libraryCount !== undefined;
  const occupied = loaded && (headers.length > 0 || libraryCount > 0);
  // 복원을 적용하는 순간 여행이 생기므로, 진행 중에는 미리보기를 안내문으로 바꾸지 않는다.
  const restoring = busy && preview !== null;

  const backupCard = (
    <section className="backup-card" aria-labelledby="backup-heading">
      <h3 id="backup-heading">백업하기</h3>
      <p className={needsBackup(lastBackup, now) ? 'notice' : undefined}>{lastBackupText(lastBackup, now)}</p>
      <button
        className="primary"
        disabled={busy || meta?.mode !== 'v2'}
        onClick={() => void run('backup', createBackup)}
      >
        백업 파일 만들기
      </button>
      {feedback('backup')}
      {place === 'backup' && error && missing.length > 0 ? (
        <p className="notice">사진이 빠져 있으면 아래 `문제 해결·저장 공간`에서 사진을 복구한 뒤 다시 백업하세요.</p>
      ) : null}
      {url ? (
        <p>
          <a className="file-button file-button-link" href={url} download={filename}>
            파일이 저장되지 않았으면 여기를 누르세요
          </a>
        </p>
      ) : null}
    </section>
  );
  const restoreCard = (
    <section className="backup-card" aria-labelledby="restore-heading">
      <h3 id="restore-heading">복원하기</h3>
      <p>백업 파일로 여행을 되살립니다. 기존 여행은 지우거나 덮어쓰지 않습니다.</p>
      {occupied && !restoring && restoredTrips === null ? (
        <div className="notice">
          <p>
            {headers.length > 0
              ? '새 빈 공간에서 복원합니다. 이 기기에는 이미 여행이 있어 새 탭에서 따로 엽니다(지금 여행은 그대로).'
              : `새 빈 공간에서 복원합니다. 이 공간의 준비 자료 보관함에 ${libraryCount}건이 있어 새 탭에서 엽니다. 보관함 자료는 여기 그대로 남습니다.`}
          </p>
          <button className="primary" onClick={() => window.open(newRestoreWorkspaceUrl(), '_blank')}>
            새 빈 공간에서 복원하기
          </button>
        </div>
      ) : null}
      {loaded && !occupied && !preview ? (
        <label className="file-picker">
          백업 파일 고르기 (travel-app-backup-…zip)
          <input
            type="file"
            accept=".zip,application/zip"
            disabled={busy || meta?.mode !== 'v2'}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) {
                void run('restore', (signal) => checkBackupFile(file, signal));
              }
            }}
          />
        </label>
      ) : null}
      {feedback('restore')}
      {preview && (!occupied || restoring) ? (
        <div className="notice">
          <p>
            여행 {preview.trips}개 · 만든 날 {formatDayTime(new Date(preview.createdAt), now)}
          </p>
          {preview.tripNames.length > 0 ? <p>포함된 여행: {preview.tripNames.join(', ')}</p> : null}
          <div className="button-row">
            <button
              className="primary"
              disabled={busy}
              onClick={() => void run('restore', (signal) => restore(preview, signal))}
            >
              복원하기
            </button>
            <button
              disabled={busy}
              onClick={() => {
                setPreview(null);
                setStatus('');
                setError('');
              }}
            >
              취소
            </button>
          </div>
        </div>
      ) : null}
      {restoredTrips !== null ? (
        <details>
          <summary>자세히</summary>
          <p>복원한 공간: {reviewWorkspace(location.search) ?? '평소 공간'}</p>
        </details>
      ) : null}
    </section>
  );

  return (
    <section className="more-page backup-page">
      <button className="back-to-more" onClick={onBack}>
        {backLabel}
      </button>
      <h2>백업·복원</h2>
      {busy ? (
        <div className="notice backup-progress">
          <span>작업을 진행하고 있습니다. 이 화면을 벗어나면 취소됩니다.</span>
          <button onClick={() => controller.current?.abort()}>진행 작업 취소</button>
        </div>
      ) : null}

      {(loaded ? headers.length === 0 : !tripId) ? (
        <>
          {restoreCard}
          {backupCard}
        </>
      ) : (
        <>
          {backupCard}
          {restoreCard}
        </>
      )}

      <details className="backup-card">
        <summary>문제 해결·저장 공간</summary>
        <h3>저장 공간</h3>
        <p>
          사용 {formatBytes(storage.usage)} / 한도 {formatBytes(storage.quota)} · 영구 보관{' '}
          {persistenceText(storage.persistent)}
        </p>
        <div className="button-row">
          <button
            disabled={busy || !navigator.storage?.persist || storage.persistent}
            onClick={() => void run('other', requestPersistence)}
          >
            브라우저 영구 보관 요청
          </button>
          <button
            disabled={busy}
            onClick={() =>
              void run('other', async () => {
                const count = await repo.collectOrphanAssets();
                setStatus(`쓰지 않는 임시 사진 ${count}개를 정리했습니다.`);
              })
            }
          >
            쓰지 않는 임시 사진 정리
          </button>
        </div>
        {feedback('other')}

        {tripId && assets ? (
          <>
            <h3>사진 복구</h3>
            <p>
              {assets.length === 0
                ? '선택한 여행에 저장된 사진이 없습니다.'
                : `선택한 여행의 사진 ${assets.length}개 중 ${assets.length - missing.length}개 준비됨`}
            </p>
            {missing.length > 0 ? (
              <>
                <ul aria-label="복구가 필요한 사진">
                  {missing.map((asset) => (
                    <li key={asset.hash}>
                      {asset.title} · {formatBytes(asset.byteLength)}
                    </li>
                  ))}
                </ul>
                <label className="file-picker">
                  사진만 복구 (여행·계획은 바뀌지 않음)
                  <input
                    type="file"
                    accept=".zip,application/zip"
                    disabled={busy}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) {
                        void run('repair', (signal) => repairPhotos(file, signal));
                      }
                    }}
                  />
                </label>
              </>
            ) : null}
            {feedback('repair')}
          </>
        ) : null}

        {snapshots.length + jobs.length > 0 ? (
          <>
            <h3>중단된 작업 정리</h3>
            <p>끝나지 않은 백업·복원 준비 자료만 지웁니다. 여행과 사진은 그대로입니다.</p>
          </>
        ) : null}
        {snapshots.map((snapshot) => (
          <div className="content-row" key={snapshot.snapshotId}>
            <p>백업 준비</p>
            <button
              disabled={busy}
              onClick={() =>
                void run('other', async () => {
                  await repo.discardSnapshot(snapshot.snapshotId);
                  setStatus('백업 준비 작업을 정리했습니다.');
                })
              }
            >
              백업 준비 작업 정리
            </button>
          </div>
        ))}
        {jobs.map((job) => (
          <div className="content-row" key={job.jobId}>
            <p>
              {job.mode === 'restore' ? '전체 복원 준비' : '패키지 준비'} · {job.status}
            </p>
            {job.mode === 'restore' && job.status === 'ready' ? (
              <button
                disabled={busy}
                onClick={() =>
                  void run('other', async (signal) => {
                    await repo.activateRestore(job.jobId, signal);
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
                void run('other', async () => {
                  await repo.discardTransfer(job.jobId);
                  setStatus('중단된 준비 작업을 정리했습니다.');
                })
              }
            >
              준비 작업 정리
            </button>
          </div>
        ))}

        <details>
          <summary>기기 상태</summary>
          <ul>
            <li>보안 컨텍스트: {window.isSecureContext ? '사용 가능' : 'HTTPS 접속 필요'}</li>
            <li>브라우저 DB: {typeof indexedDB !== 'undefined' ? '지원' : '지원되지 않음'}</li>
            <li>
              앱 전용 파일:{' '}
              {typeof navigator.storage?.getDirectory === 'function' ? 'OPFS 지원' : '대체 저장 방식 확인 필요'}
            </li>
            <li>
              오프라인 앱 셸:{' '}
              {navigator.serviceWorker?.controller ? '현재 페이지 제어 중' : '설치·새로고침 후 확인 필요'}
            </li>
          </ul>
          <p>기능 지원 표시일 뿐, 실제 오프라인 사용이나 백업·복원을 검증한 결과는 아닙니다.</p>
        </details>
      </details>
    </section>
  );
}
