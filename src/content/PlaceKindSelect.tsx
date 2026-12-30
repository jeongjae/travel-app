import { parsePlaceKind, PLACE_KIND_LABEL, PLACE_KINDS } from '../plan-update/place-categories';

/** 장소 분류 고르기. 목록에 없는 예전 값은 맨 앞 선택지로 남겨, 바꾸지 않으면 그대로 저장한다. */
export function PlaceKindSelect({
  value,
  initial,
  onChange,
}: {
  value: string;
  initial?: string;
  onChange: (next: string) => void;
}) {
  const legacy = initial !== undefined && !PLACE_KINDS.some((kind) => kind === initial) ? initial : undefined;
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)}>
      {legacy === undefined ? null : (
        <option value={legacy}>
          {parsePlaceKind(legacy) ? PLACE_KIND_LABEL[parsePlaceKind(legacy)!] : legacy} (지금 값)
        </option>
      )}
      {PLACE_KINDS.map((kind) => (
        <option key={kind} value={kind}>
          {PLACE_KIND_LABEL[kind]}
        </option>
      ))}
    </select>
  );
}
