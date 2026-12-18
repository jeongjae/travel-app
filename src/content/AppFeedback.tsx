import { useState } from 'react';
import { feedbackText, readFeedback, writeFeedback, type FeedbackNote } from './app-feedback';
import { browserStorage } from '../guide-import/draft';
import { Modal } from './ui';

/**
 * 더보기 > 앱 불편 메모: 여행 중 앱이 불편했던 점을 한 줄씩 남기고, 여행 뒤 한 번에 복사한다.
 * 여행 기록·여행 메모와 섞지 않고 이 기기 설정값에만 저장한다.
 */
export function AppFeedback({ tripName, onClose }: { tripName?: string; onClose: () => void }) {
  const storage = browserStorage();
  const search = location.search;
  const [notes, setNotes] = useState<FeedbackNote[]>(() => readFeedback(storage, search));
  const [text, setText] = useState('');
  const [message, setMessage] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  function save(next: FeedbackNote[], done: string) {
    if (!writeFeedback(storage, search, next)) {
      setMessage('이 기기에 저장하지 못했습니다. 브라우저 저장 공간을 확인하세요.');
      return false;
    }
    setNotes(next);
    setMessage(done);
    return true;
  }
  return (
    <Modal title="앱 불편 메모" onClose={onClose}>
      <p className="muted">
        앱을 쓰다 불편했던 점을 남겨 두세요. 이 기기에만 저장되며 여행 기록·백업 파일에는 들어가지 않습니다.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const trimmed = text.trim();
          if (!trimmed) {
            return;
          }
          const note: FeedbackNote = { at: new Date().toISOString(), text: trimmed, tripName };
          if (save([...notes, note], '남겼습니다.')) {
            setText('');
          }
        }}
      >
        <label>
          불편했던 점
          <textarea rows={3} value={text} onChange={(event) => setText(event.target.value)} />
        </label>
        <div className="button-row dialog-actions">
          <button type="submit" className="primary" disabled={!text.trim()}>
            남기기
          </button>
          <button type="button" onClick={onClose}>
            닫기
          </button>
        </div>
      </form>
      {message ? <p role="status">{message}</p> : null}
      {notes.length ? (
        <section aria-label="남긴 불편 메모">
          <h3>남긴 메모 {notes.length}개</h3>
          <ol className="feedback-list">
            {notes.map((note, index) => (
              <li key={`${note.at}-${index}`}>{feedbackText([note])}</li>
            ))}
          </ol>
          <div className="button-row">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard
                  ?.writeText(feedbackText(notes))
                  .then(() => setMessage('모두 복사했습니다.'))
                  .catch(() => setMessage('복사하지 못했습니다. 목록을 길게 눌러 직접 복사하세요.'));
              }}
            >
              모두 복사
            </button>
            {confirmClear ? null : (
              <button type="button" onClick={() => setConfirmClear(true)}>
                모두 지우기
              </button>
            )}
          </div>
          {confirmClear ? (
            <div className="place-photo-confirm" role="group" aria-label="불편 메모 지우기 확인">
              <p>남긴 메모 {notes.length}개를 모두 지울까요? 되돌릴 수 없습니다.</p>
              <div className="button-row">
                <button type="button" onClick={() => setConfirmClear(false)}>
                  취소
                </button>
                <button
                  type="button"
                  className="danger"
                  onClick={() => {
                    setConfirmClear(false);
                    save([], '모두 지웠습니다.');
                  }}
                >
                  지우기
                </button>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}
    </Modal>
  );
}
