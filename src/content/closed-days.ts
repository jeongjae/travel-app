/** 장소의 휴무 글(`[휴무: …]`)과 날짜를 맞춘다. 글을 다 알아듣지 못할 수 있어 원문을 함께 보여 준다. */
const WEEKDAYS = '일월화수목금토';
/** '월요일', '월·화요일', '월~수요일'처럼 '요일' 앞에 붙은 요일 글자. */
const GROUP = /((?:[일월화수목금토](?:요일)?\s*[·,~\/\s]\s*)*[일월화수목금토])요일/g;
/** 매주가 아닌 휴무. 날짜만으로 단정하지 않는다. */
const NOT_WEEKLY = /매월|첫|둘째|셋째|넷째|마지막|격주|부정기/;

export function closedWeekdays(text: string): number[] {
  if (NOT_WEEKLY.test(text)) {
    return [];
  }
  const days = new Set<number>();
  for (const match of text.matchAll(GROUP)) {
    const letters = match[1].replaceAll('요일', '');
    const range = /([일월화수목금토])\s*~\s*([일월화수목금토])/.exec(letters);
    if (range) {
      const to = WEEKDAYS.indexOf(range[2]);
      for (let day = WEEKDAYS.indexOf(range[1]); day !== to; day = (day + 1) % 7) {
        days.add(day);
      }
      days.add(to);
    }
    for (const letter of letters.match(/[일월화수목금토]/g) ?? []) {
      days.add(WEEKDAYS.indexOf(letter));
    }
  }
  return [...days];
}

/** `YYYY-MM-DD`가 매주 쉬는 요일이면 경고 글을 돌려준다. */
export function closedWarning(closed: string | undefined, date: string): string | undefined {
  if (!closed || !date) {
    return undefined;
  }
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return closedWeekdays(closed).includes(weekday) ? `휴무일일 수 있습니다 (휴무: ${closed})` : undefined;
}
