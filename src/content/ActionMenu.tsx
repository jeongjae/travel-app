import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

/** 패널과 단추 사이 간격(`action-menu-panel`의 4px). */
const PANEL_GAP = 4;

/** 메뉴가 내려올 수 있는 아래 끝: 보이는 하단 탭 줄의 위쪽, 없으면 창 아래 끝. */
function bottomLimit() {
  const nav = document.querySelector('.journey-bottomnav');
  const navTop = nav?.getBoundingClientRect().top;
  if (navTop !== undefined && navTop > 0 && navTop < window.innerHeight) {
    return navTop;
  }
  return window.innerHeight;
}

/** 아래에 들어가지 않고 위에는 들어가면 위로 연다. 위·아래 모두 모자라면 아래로 연다. */
export function shouldOpenUp(toggle: { top: number; bottom: number }, panelHeight: number, limit: number) {
  const below = limit - toggle.bottom - PANEL_GAP;
  const above = toggle.top - PANEL_GAP;
  return panelHeight > below && panelHeight <= above;
}

export type MenuAction = {
  label: string;
  /** 화면낭독기용 이름. 같은 화면에 같은 메뉴가 여러 개이므로 대상 이름을 포함한다. */
  ariaLabel?: string;
  disabled?: boolean;
  danger?: boolean;
  /** 항목 옆의 작은 설명(쓸 수 없는 이유, 대상 이름 등). */
  hint?: string;
  /** 이 항목 위에 구분선을 긋는다. */
  divider?: boolean;
} & ({ href: string; onSelect?: undefined } | { href?: undefined; onSelect: () => void });

/**
 * 드문 동작을 한 단계 안에 모으는 `⋯` 메뉴. 열고 닫는 단추(aria-expanded)와 일반 단추 목록으로 구성한다.
 * 바깥을 누르거나 Esc를 누르면 닫히고 초점은 `⋯` 단추로 돌아간다.
 * `sheet`를 주면 좁은 화면에서는 목록이 화면 아래에서 올라온다.
 */
export function ActionMenu({
  label,
  icon = 'more',
  text,
  sheet,
  actions,
}: {
  label: string;
  icon?: 'more' | 'plus';
  /** 아이콘 대신 단추에 보일 글. */
  text?: string;
  /** 좁은 화면에서 아래 시트로 열 때의 제목. */
  sheet?: string;
  actions: MenuAction[];
}) {
  const [open, setOpen] = useState(false);
  const [opensUp, setOpensUp] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  // 그리기 전에 방향을 정한다. 아래 공간(하단 탭 줄 또는 창 아래 끝까지)이 모자라고 위에는 들어가면 위로 연다.
  useLayoutEffect(() => {
    if (!open) {
      setOpensUp(false);
      return;
    }
    const toggle = toggleRef.current;
    const panel = panelRef.current;
    if (!toggle || !panel) {
      return;
    }
    setOpensUp(shouldOpenUp(toggle.getBoundingClientRect(), panel.offsetHeight, bottomLimit()));
  }, [open]);
  useEffect(() => {
    if (!open) {
      return;
    }
    panelRef.current?.scrollIntoView?.({ block: 'nearest' });
    const closeOnOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        // 대화상자 안의 메뉴라면 Esc가 대화상자까지 닫지 않도록 기본 동작(닫기 요청)을 막는다.
        event.preventDefault();
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', closeOnOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);
  const panelClass = ['action-menu-panel', opensUp ? 'opens-up' : '', sheet ? 'sheet' : ''].filter(Boolean).join(' ');
  return (
    <div className="action-menu" ref={rootRef}>
      <button
        ref={toggleRef}
        type="button"
        className={text ? 'menu-toggle menu-toggle-text' : 'menu-toggle'}
        aria-label={label}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        {text ?? <span aria-hidden="true">{icon === 'plus' ? '+' : '⋯'}</span>}
      </button>
      {open && sheet ? (
        <div className="action-sheet-backdrop" aria-hidden="true" onClick={() => setOpen(false)} />
      ) : null}
      {open ? (
        <div className={panelClass} id={panelId} ref={panelRef}>
          {sheet ? <p className="action-sheet-title">{sheet}</p> : null}
          {actions.map((action, index) => (
            <MenuItem
              key={action.ariaLabel ?? action.label}
              action={action}
              separateDanger={Boolean(action.danger && index > 0 && !actions[index - 1]?.danger)}
              onDone={() => setOpen(false)}
            />
          ))}
          {sheet ? (
            <button
              type="button"
              className="action-sheet-cancel"
              onClick={() => {
                setOpen(false);
                toggleRef.current?.focus();
              }}
            >
              취소
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function MenuItem({
  action,
  separateDanger,
  onDone,
}: {
  action: MenuAction;
  separateDanger: boolean;
  onDone: () => void;
}) {
  const className =
    [action.danger ? 'danger' : '', action.divider ? 'menu-divider' : '', separateDanger ? 'menu-danger-group' : '']
      .filter(Boolean)
      .join(' ') || undefined;
  if (action.href !== undefined) {
    return (
      <a className="journey-map-link" href={action.href} target="_blank" rel="noreferrer" onClick={onDone}>
        {action.label}
      </a>
    );
  }
  return (
    <button
      type="button"
      className={className}
      aria-label={action.ariaLabel}
      disabled={action.disabled}
      onClick={() => {
        onDone();
        action.onSelect();
      }}
    >
      {action.label}
      {action.hint ? <small>{action.hint}</small> : null}
    </button>
  );
}
