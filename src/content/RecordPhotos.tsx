import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import type { ContentRevision, FieldRecord } from '../contracts/v2';
import type { ContentRepository } from '../repository';
import { AssetImage } from './Guide';
import { preparePhoto } from './photo-resize';
import { addRecordPhoto, removeRecordPhoto } from './record-photo';
import { MAX_RECORD_PHOTOS, recordPhotos, type RecordPhoto } from './record-photo-rules';
import { ErrorText, Modal, errorText } from './ui';

type Actual = Extract<FieldRecord, { kind: 'actual' }>;

/** 방문·예정 외 기록의 사진 줄. 누르면 크게 보고, `editable`이면 넣고 뺄 수 있다. */
export function RecordPhotos({
  repo,
  record,
  records,
  editable = false,
}: {
  repo: ContentRepository;
  record: Actual;
  records: readonly FieldRecord[];
  editable?: boolean;
}) {
  const [open, setOpen] = useState<RecordPhoto | undefined>(undefined);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const assets = useLiveQuery(
    () => repo.catalog(record.tripId, 'asset'),
    [repo, record.tripId],
    [] as ContentRevision[],
  );
  const heads = assets.map((a) => ({
    targetKind: 'asset',
    entityId: a.entityId,
    revisionId: a.revisionId,
    status: 'active',
  }));
  const photos = recordPhotos(records, assets, heads, record.recordId);
  const room = MAX_RECORD_PHOTOS - photos.length;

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

  const add = (files: File[]) =>
    run(async () => {
      for (const file of files.slice(0, room)) {
        await addRecordPhoto(repo, record, await preparePhoto(file));
      }
      if (files.length > room) {
        setError(`사진은 기록 하나에 ${MAX_RECORD_PHOTOS}장까지 붙입니다.`);
      }
    });

  const close = () => {
    setOpen(undefined);
    setConfirmRemove(false);
  };

  if (!editable && !photos.length) {
    return null;
  }
  return (
    <div className="record-photos">
      {photos.map((photo, index) => (
        <button
          key={photo.original.entityId}
          type="button"
          className="record-photo-thumb"
          aria-label={`${record.payload.title} 사진 ${index + 1} 크게 보기`}
          onClick={() => setOpen(photo)}
        >
          <AssetImage
            repo={repo}
            tripId={record.tripId}
            assetId={(photo.thumbnail ?? photo.original).entityId}
            alt=""
            hideWhenMissing
          />
        </button>
      ))}
      {editable && room > 0 ? (
        <label className="file-button record-photo-add">
          {busy ? '저장 중' : '사진 추가'}
          <input
            type="file"
            accept="image/*"
            multiple
            aria-label={`${record.payload.title} 사진 추가`}
            disabled={busy}
            onChange={(event) => {
              const files = [...(event.target.files ?? [])];
              event.target.value = '';
              if (files.length) {
                void add(files);
              }
            }}
          />
        </label>
      ) : null}
      <ErrorText error={error} />
      {open ? (
        <Modal title="기록 사진" onClose={close}>
          <p className="photo-place-name">{record.payload.title}</p>
          <figure className="photo-preview">
            <AssetImage
              repo={repo}
              tripId={record.tripId}
              assetId={open.original.entityId}
              alt={`${record.payload.title} 사진`}
            />
          </figure>
          {confirmRemove ? <p role="alert">이 사진을 기록에서 뺄까요?</p> : null}
          <div className="button-row dialog-actions">
            {editable && !confirmRemove ? (
              <button type="button" onClick={() => setConfirmRemove(true)}>
                사진 빼기
              </button>
            ) : null}
            {confirmRemove ? (
              <button
                type="button"
                className="danger"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await removeRecordPhoto(repo, open.original);
                    close();
                  })
                }
              >
                빼기
              </button>
            ) : null}
            {confirmRemove ? (
              <button type="button" onClick={() => setConfirmRemove(false)}>
                취소
              </button>
            ) : null}
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
