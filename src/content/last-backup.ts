import { reviewWorkspace } from '../storage/workspace-name';

type ReadableStorage = Pick<Storage, 'getItem'>;
type WritableStorage = Pick<Storage, 'setItem'>;

/** `unknown`은 이 기기의 설정값 저장소를 읽을 수 없다는 뜻이고, 백업한 적이 없다는 뜻이 아니다. */
export type LastBackup = { state: 'at'; at: Date } | { state: 'none' } | { state: 'unknown' };

/** 이 일수를 넘기면 다시 백업하라고 주의를 준다. */
const STALE_AFTER_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/** 평소 공간과 검토 공간은 여행이 다르므로 마지막 백업도 따로 적는다. */
export function lastBackupKey(search: string) {
  return `travel-app:last-backup:${reviewWorkspace(search) ?? 'normal'}`;
}

export function readLastBackup(storage: ReadableStorage | undefined, search: string): LastBackup {
  if (!storage) {
    return { state: 'unknown' };
  }
  try {
    const value = storage.getItem(lastBackupKey(search));
    const at = new Date(value ?? '');
    return Number.isNaN(at.getTime()) ? { state: 'none' } : { state: 'at', at };
  } catch {
    return { state: 'unknown' };
  }
}

/** 적지 못해도 백업 자체는 성공이므로 오류를 내지 않는다. */
export function writeLastBackup(storage: WritableStorage | undefined, search: string, at: Date) {
  try {
    storage?.setItem(lastBackupKey(search), at.toISOString());
  } catch {
    // 다음에 열었을 때 이전 날짜나 "기록 없음"으로 보일 뿐이다.
  }
}

/** 기기 시간대의 달력 날짜로 센 지난 일수. 기기 시계가 뒤로 바뀌었으면 오늘로 본다. */
function daysSince(at: Date, now: Date) {
  const calendarDay = (value: Date) => Date.UTC(value.getFullYear(), value.getMonth(), value.getDate());
  return Math.max(0, Math.round((calendarDay(now) - calendarDay(at)) / DAY_MS));
}

/** `12월 9일`. 올해가 아니면 연도를 붙인다. */
function formatDay(at: Date, now: Date) {
  const year = at.getFullYear() === now.getFullYear() ? '' : `${at.getFullYear()}년 `;
  return `${year}${at.getMonth() + 1}월 ${at.getDate()}일`;
}

/** `12월 9일 14:05`(기기 시간대). */
export function formatDayTime(at: Date, now: Date) {
  const twoDigits = (value: number) => String(value).padStart(2, '0');
  return `${formatDay(at, now)} ${twoDigits(at.getHours())}:${twoDigits(at.getMinutes())}`;
}

export function lastBackupText(last: LastBackup, now: Date) {
  if (last.state === 'unknown') {
    return '마지막 백업: 확인할 수 없음';
  }
  if (last.state === 'none') {
    return '아직 이 기기에서 백업한 적이 없습니다';
  }
  const days = daysSince(last.at, now);
  return `마지막 백업: ${formatDay(last.at, now)} (${days === 0 ? '오늘' : `${days}일 전`})`;
}

/** 백업한 적이 없거나 7일이 넘었으면 주의 색으로 보인다. 확인할 수 없을 때는 단정하지 않는다. */
export function needsBackup(last: LastBackup, now: Date) {
  return last.state === 'none' || (last.state === 'at' && daysSince(last.at, now) > STALE_AFTER_DAYS);
}

/** 여행 기간 중 백업이 없거나 7일이 넘었을 때 오늘 화면 아래에 보여 줄 한 줄 안내. */
export function staleBackupNotice(last: LastBackup, now: Date) {
  if (last.state === 'none') {
    return '아직 백업하지 않음 · 백업하기';
  }
  if (last.state === 'at') {
    const days = daysSince(last.at, now);
    if (days > STALE_AFTER_DAYS) {
      return `백업한 지 ${days}일 · 백업하기`;
    }
  }
  return undefined;
}
