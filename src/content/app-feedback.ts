import { reviewWorkspace } from '../storage/workspace-name';

/** 앱을 쓰다 불편했던 점 한 줄. 여행 자료와 따로 이 기기 설정값에만 둔다(백업 파일에 들어가지 않음). */
export type FeedbackNote = { at: string; text: string; tripName?: string };

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>;

/** 평소 공간과 검토 공간은 따로 적는다. */
export function feedbackKey(search: string) {
  return `travel-app:feedback-notes:${reviewWorkspace(search) ?? 'normal'}`;
}

export function readFeedback(storage: Storage | undefined, search: string): FeedbackNote[] {
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(feedbackKey(search)) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isNote) : [];
  } catch {
    return [];
  }
}

/** 저장에 실패하면 false(기기 저장 공간이 꽉 찼거나 막혀 있음). */
export function writeFeedback(storage: Storage | undefined, search: string, notes: FeedbackNote[]) {
  try {
    if (!storage) {
      return false;
    }
    storage.setItem(feedbackKey(search), JSON.stringify(notes));
    return true;
  } catch {
    return false;
  }
}

/** 한 번에 복사할 글: 한 줄에 하나, `날짜 시각 · 여행 · 내용`. */
export function feedbackText(notes: FeedbackNote[]) {
  return notes
    .map((note) => {
      const at = new Date(note.at);
      const when = Number.isNaN(at.getTime())
        ? note.at
        : at.toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      return [when, note.tripName, note.text].filter(Boolean).join(' · ');
    })
    .join('\n');
}

function isNote(value: unknown): value is FeedbackNote {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const note = value as Record<string, unknown>;
  return typeof note.at === 'string' && typeof note.text === 'string';
}
