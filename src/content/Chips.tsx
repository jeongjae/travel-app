type SingleProps = {
  label: string;
  options: readonly string[];
  value: string | undefined;
  onChange: (value: string | undefined) => void;
};

/** 단일 선택 칩. 기본으로 골라진 값은 없고, 다시 누르면 선택이 풀린다. */
export function SingleChips({ label, options, value, onChange }: SingleProps) {
  return (
    <fieldset className="chip-group">
      <legend>{label}</legend>
      {options.map((option) => (
        <button
          type="button"
          key={option}
          aria-pressed={value === option}
          className={value === option ? 'primary' : undefined}
          onClick={() => onChange(value === option ? undefined : option)}
        >
          {option}
        </button>
      ))}
    </fieldset>
  );
}

type MultiProps = {
  label: string;
  options: readonly string[];
  value: string[];
  onChange: (value: string[]) => void;
};

export function MultiChips({ label, options, value, onChange }: MultiProps) {
  function toggle(option: string) {
    onChange(value.includes(option) ? value.filter((item) => item !== option) : [...value, option]);
  }
  return (
    <fieldset className="chip-group">
      <legend>{label}</legend>
      {options.map((option) => (
        <button
          type="button"
          key={option}
          aria-pressed={value.includes(option)}
          className={value.includes(option) ? 'primary' : undefined}
          onClick={() => toggle(option)}
        >
          {option}
        </button>
      ))}
    </fieldset>
  );
}
