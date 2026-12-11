import { describe, expect, it } from 'vitest';
import {
  formatDayTime,
  lastBackupKey,
  lastBackupText,
  needsBackup,
  readLastBackup,
  writeLastBackup,
} from '../src/content/last-backup';

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
}
const blockedStorage = {
  getItem: (): string | null => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('QuotaExceededError');
  },
};
const NORMAL = '?workspace=content';
const REVIEW = '?workspace=content&review=trip-a';
// 기기 시간대의 12월 11일 00:30. 24시간이 지나지 않아도 날짜가 바뀌면 하루 전으로 센다.
const NOW = new Date(2026, 11, 11, 0, 30);
const at = (month: number, day: number, hour = 14, year = 2026) => ({
  state: 'at' as const,
  at: new Date(year, month - 1, day, hour, 5),
});

describe('마지막 백업 읽기·쓰기', () => {
  it('공간별 키에 ISO 시각으로 적고 다른 공간에는 보이지 않는다', () => {
    const storage = memoryStorage();
    const moment = new Date('2026-12-09T05:05:00.000Z');
    writeLastBackup(storage, REVIEW, moment);
    expect(storage.getItem('travel-app:last-backup:trip-a')).toBe('2026-12-09T05:05:00.000Z');
    expect(readLastBackup(storage, REVIEW)).toEqual({ state: 'at', at: moment });
    expect(readLastBackup(storage, NORMAL)).toEqual({ state: 'none' });
    expect(lastBackupKey(NORMAL)).toBe('travel-app:last-backup:normal');
  });

  it('읽을 수 없는 값은 기록 없음으로 본다', () => {
    const storage = memoryStorage();
    storage.setItem(lastBackupKey(NORMAL), '날짜 아님');
    expect(readLastBackup(storage, NORMAL)).toEqual({ state: 'none' });
  });

  it('localStorage를 쓸 수 없어도 오류를 내지 않고 확인할 수 없음으로 보인다', () => {
    for (const storage of [blockedStorage, undefined]) {
      expect(() => writeLastBackup(storage, NORMAL, NOW)).not.toThrow();
      const last = readLastBackup(storage, NORMAL);
      expect(last).toEqual({ state: 'unknown' });
      expect(lastBackupText(last, NOW)).toBe('마지막 백업: 확인할 수 없음');
      expect(needsBackup(last, NOW)).toBe(false);
    }
  });
});

describe('마지막 백업 표시', () => {
  it('오늘·N일 전을 기기 시간대의 달력 날짜로 센다', () => {
    expect(lastBackupText(at(12, 11, 0), NOW)).toBe('마지막 백업: 12월 11일 (오늘)');
    expect(lastBackupText(at(12, 10, 23), NOW)).toBe('마지막 백업: 12월 10일 (1일 전)');
    expect(lastBackupText(at(12, 9), NOW)).toBe('마지막 백업: 12월 9일 (2일 전)');
  });

  it('기록이 없으면 백업한 적이 없다고 적고 주의 색을 쓴다', () => {
    expect(lastBackupText({ state: 'none' }, NOW)).toBe('아직 이 기기에서 백업한 적이 없습니다');
    expect(needsBackup({ state: 'none' }, NOW)).toBe(true);
  });

  it('7일까지는 그대로, 8일째부터 주의 색을 쓴다', () => {
    expect(needsBackup(at(12, 4, 0), NOW)).toBe(false);
    expect(needsBackup(at(12, 3, 23), NOW)).toBe(true);
  });

  it('기기 시계가 뒤로 바뀌어 미래 시각이면 오늘로 보인다', () => {
    expect(lastBackupText(at(12, 13), NOW)).toBe('마지막 백업: 12월 13일 (오늘)');
  });

  it('지난해 백업에는 연도를 붙이고, 만든 시각은 두 자리로 적는다', () => {
    expect(lastBackupText(at(12, 31, 9, 2025), NOW)).toBe('마지막 백업: 2025년 12월 31일 (345일 전)');
    expect(formatDayTime(at(12, 9, 9).at, NOW)).toBe('12월 9일 09:05');
  });
});
