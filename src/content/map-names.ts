type Target = { name: string; region: string };

/** 장소의 현지 표기를 챗봇에게 묻는 요청서. */
export function mapNamePrompt(places: readonly Target[]) {
  return `아래 여행 장소를 Google 지도에서 정확히 찾을 수 있는 현지어 검색어를 알려 주세요.

| 번호 | 이름 | 지도 검색어 |
|---|---|---|
${places.map((place, index) => `| ${index + 1} | ${[place.name, place.region && `(${place.region})`].filter(Boolean).join(' ')} |  |`).join('\n')}

규칙
- 지도 검색어는 그 나라에서 쓰는 공식 표기(일본어, 중국어, 영어 등)로, 필요하면 도시 이름을 붙입니다.
- 확실하지 않으면 지어내지 말고 빈칸으로 둡니다.
- 번호는 바꾸지 말고, 같은 표 하나로만 답해 주세요.
`;
}

/** 챗봇 답에서 번호별 검색어를 읽는다. 없는 번호와 빈칸은 뺀다. */
export function parseMapNames(text: string, count: number) {
  const found = new Map<number, string>();
  for (const line of text.split('\n')) {
    const cells = line
      .trim()
      .replace(/^\||\|$/g, '')
      .split('|')
      .map((cell) => cell.trim());
    const index = Number(cells[0]) - 1;
    const query = cells.length >= 3 ? cells[cells.length - 1].replace(/^\*\*|\*\*$/g, '') : '';
    if (line.trim().startsWith('|') && Number.isInteger(index) && index >= 0 && index < count && query) {
      found.set(index, query);
    }
  }
  return found;
}
