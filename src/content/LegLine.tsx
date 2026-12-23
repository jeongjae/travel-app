import { useId } from 'react';

/** 타임라인의 이동 줄. 고칠 수 있는 화면에서는 줄 전체가 수정 단추다. */
export function LegLine({
  label,
  adjacent,
  summary,
  onEdit,
}: {
  label: string;
  /** 바로 이어지는 두 활동 사이면 화면에 이름을 쓰지 않는다. */
  adjacent: boolean;
  summary: string;
  onEdit?: () => void;
}) {
  const textId = useId();
  const text = adjacent ? (
    <span id={textId}>
      <span aria-hidden="true">↓ </span>
      <span className="sr-only">다음 활동까지 </span>
      {summary}
    </span>
  ) : (
    <span id={textId}>
      이동 {label} · {summary}
    </span>
  );
  if (!onEdit) {
    return <p>{text}</p>;
  }
  return (
    <button
      type="button"
      className="timeline-leg-edit"
      aria-label={`이동 ${label} 수정`}
      aria-describedby={textId}
      onClick={onEdit}
    >
      {text}
      <span aria-hidden="true">›</span>
    </button>
  );
}
