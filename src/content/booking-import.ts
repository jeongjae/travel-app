import { BOOKING_TYPES, bookingClock, type BookingContent, type BookingFields } from './prep-items';

const COLUMNS = ['종류', '이름', '날짜', '시각', '예약 번호', '링크', '메모'] as const;

/** 예약 메일 글이나 캡처를 챗봇에 함께 붙일 요청서. */
export const BOOKING_PROMPT = `아래 예약 확인 메일(또는 첨부한 캡처)에서 여행 예약만 뽑아 표 하나로 답해 주세요.

| ${COLUMNS.join(' | ')} |
|${COLUMNS.map(() => '---').join('|')}|

규칙
- 종류는 ${BOOKING_TYPES.join(', ')} 가운데 하나입니다.
- 날짜는 YYYY-MM-DD, 시각은 현지 시각 HH:MM(24시간)입니다.
- 왕복 항공편처럼 따로 쓰는 예약은 행을 나눕니다.
- 글에 없는 값은 지어내지 말고 빈칸으로 둡니다.
- 카드 번호, 여권 번호, 생년월일은 적지 않습니다.
- 표 밖의 설명은 쓰지 않습니다.

예약 메일:
`;

export type ImportRow = { fields: BookingFields; problem?: string; duplicate: boolean };

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split(/(?<!\\)\|/)
    .map((cell) => cell.replaceAll('\\|', '|').trim());

const key = (title: string, date: string, time: string, code: string) => [title, date, time, code].join('\n');

function problemOf(fields: BookingFields) {
  if (!fields.title) {
    return '이름이 없습니다';
  }
  if (fields.date && !/^\d{4}-\d{2}-\d{2}$/.test(fields.date)) {
    return '날짜는 YYYY-MM-DD로 적어야 합니다';
  }
  if (fields.date && Number.isNaN(Date.parse(fields.date))) {
    return '없는 날짜입니다';
  }
  if (fields.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(fields.time)) {
    return '시각은 HH:MM으로 적어야 합니다';
  }
  if (fields.officialUrl && !/^https?:\/\//i.test(fields.officialUrl)) {
    return '링크는 http:// 또는 https://로 시작해야 합니다';
  }
  return undefined;
}

/** 챗봇 답의 표를 읽는다. 머리 행에 `이름` 칸이 있는 첫 표만 본다. */
export function parseBookingTable(text: string, existing: readonly BookingContent[] = []): ImportRow[] {
  const lines = text.split('\n');
  const head = lines.findIndex((line) => line.trim().startsWith('|') && cells(line).includes('이름'));
  if (head < 0) {
    return [];
  }
  const names = cells(lines[head]);
  const seen = new Set(
    existing.map(({ payload }) =>
      key(
        payload.title,
        payload.time.start.date ?? '',
        bookingClock(payload),
        payload.privateDetails?.confirmationCode ?? '',
      ),
    ),
  );
  const rows: ImportRow[] = [];
  for (const line of lines.slice(head + 1)) {
    if (!line.trim().startsWith('|')) {
      break;
    }
    const values = cells(line);
    if (values.every((value) => /^:?-*:?$/.test(value))) {
      continue;
    }
    const value = (column: (typeof COLUMNS)[number]) => values[names.indexOf(column)] ?? '';
    const type = value('종류');
    const fields: BookingFields = {
      type: (BOOKING_TYPES as readonly string[]).includes(type) ? type : '기타',
      title: value('이름'),
      date: value('날짜'),
      time: value('시각').replace(/^(\d):/, '0$1:'),
      status: 'needs-review',
      confirmationCode: value('예약 번호'),
      officialUrl: value('링크').replace(/^<|>$/g, ''),
      note: value('메모'),
    };
    const id = key(fields.title, fields.date, fields.time, fields.confirmationCode);
    rows.push({ fields, problem: problemOf(fields), duplicate: seen.has(id) });
    seen.add(id);
  }
  return rows;
}
