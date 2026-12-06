import { Switch, Match } from 'solid-js';

export type IconName =
  | 'overview'
  | 'skills'
  | 'items'
  | 'locations'
  | 'sidebar'
  | 'upload'
  | 'search'
  | 'grid'
  | 'list'
  | 'lock'
  | 'unlock'
  | 'sparkle'
  | 'flame'
  | 'frost'
  | 'bolt'
  | 'skull'
  | 'clock'
  | 'close'
  | 'check'
  | 'warning'
  | 'history'
  | 'trash'
  | 'edit'
  | 'chevronRight'
  | 'zoomIn'
  | 'zoomOut'
  | 'maximize';

export function Icon(props: { name: IconName; class?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.85"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      class={props.class ?? 'h-4 w-4 shrink-0'}
    >
      <Switch>
        <Match when={props.name === 'overview'}>
          <>
            <rect x="3" y="3" width="7" height="9" rx="1.5" />
            <rect x="14" y="3" width="7" height="5" rx="1.5" />
            <rect x="14" y="12" width="7" height="9" rx="1.5" />
            <rect x="3" y="16" width="7" height="5" rx="1.5" />
          </>
        </Match>
        <Match when={props.name === 'skills'}>
          <>
            <path d="M12 2L14.8 8.2L21.5 9L16.5 13.6L17.9 20.2L12 16.8L6.1 20.2L7.5 13.6L2.5 9L9.2 8.2L12 2Z" />
          </>
        </Match>
        <Match when={props.name === 'items'}>
          <>
            <path d="M12 2L21 7V17L12 22L3 17V7L12 2Z" />
            <path d="M12 22V12" />
            <path d="M21 7L12 12L3 7" />
          </>
        </Match>
        <Match when={props.name === 'locations'}>
          <>
            <polygon points="12 2 20.66 7 20.66 17 12 22 3.34 17 3.34 7 12 2" />
            <circle cx="12" cy="12" r="3" />
          </>
        </Match>
        <Match when={props.name === 'sidebar'}>
          <>
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <path d="M9 3V21" />
          </>
        </Match>
        <Match when={props.name === 'upload'}>
          <>
            <path d="M21 15V19A2 2 0 0 1 19 21H5A2 2 0 0 1 3 19V15" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </>
        </Match>
        <Match when={props.name === 'search'}>
          <>
            <circle cx="11" cy="11" r="7" />
            <line x1="20" y1="20" x2="16.2" y2="16.2" />
          </>
        </Match>
        <Match when={props.name === 'grid'}>
          <>
            <rect x="3" y="3" width="7" height="7" rx="1" />
            <rect x="14" y="3" width="7" height="7" rx="1" />
            <rect x="3" y="14" width="7" height="7" rx="1" />
            <rect x="14" y="14" width="7" height="7" rx="1" />
          </>
        </Match>
        <Match when={props.name === 'list'}>
          <>
            <line x1="8" y1="6" x2="21" y2="6" />
            <line x1="8" y1="12" x2="21" y2="12" />
            <line x1="8" y1="18" x2="21" y2="18" />
            <circle cx="4" cy="6" r="1" />
            <circle cx="4" cy="12" r="1" />
            <circle cx="4" cy="18" r="1" />
          </>
        </Match>
        <Match when={props.name === 'lock'}>
          <>
            <rect x="4" y="11" width="16" height="10" rx="2" />
            <path d="M8 11V7A4 4 0 0 1 16 7V11" />
          </>
        </Match>
        <Match when={props.name === 'unlock'}>
          <>
            <rect x="4" y="11" width="16" height="10" rx="2" />
            <path d="M8 11V7A4 4 0 0 1 15.6 5.3" />
          </>
        </Match>
        <Match when={props.name === 'sparkle'}>
          <>
            <path d="M12 3L14.2 9.8L21 12L14.2 14.2L12 21L9.8 14.2L3 12L9.8 9.8L12 3Z" />
          </>
        </Match>
        <Match when={props.name === 'flame'}>
          <>
            <path d="M12 2C12 7 7 8.5 7 13.5A5 5 0 0 0 17 13.5C17 9.5 14 7 12 2Z" />
          </>
        </Match>
        <Match when={props.name === 'frost'}>
          <>
            <line x1="12" y1="2" x2="12" y2="22" />
            <line x1="3.5" y1="7" x2="20.5" y2="17" />
            <line x1="20.5" y1="7" x2="3.5" y2="17" />
          </>
        </Match>
        <Match when={props.name === 'bolt'}>
          <>
            <polygon points="13 2 4 14 11 14 10 22 20 10 13 10 13 2" />
          </>
        </Match>
        <Match when={props.name === 'skull'}>
          <>
            <circle cx="12" cy="10" r="7" />
            <path d="M9 17V21H15V17" />
            <circle cx="9.5" cy="10" r="1" />
            <circle cx="14.5" cy="10" r="1" />
          </>
        </Match>
        <Match when={props.name === 'clock'}>
          <>
            <circle cx="12" cy="12" r="9" />
            <polyline points="12 7 12 12 15.5 14" />
          </>
        </Match>
        <Match when={props.name === 'close'}>
          <>
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </>
        </Match>
        <Match when={props.name === 'check'}>
          <>
            <polyline points="20 6 9 17 4 12" />
          </>
        </Match>
        <Match when={props.name === 'warning'}>
          <>
            <path d="M10.3 3.9L1.8 18A2 2 0 0 0 3.5 21H20.5A2 2 0 0 0 22.2 18L13.7 3.9A2 2 0 0 0 10.3 3.9Z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <circle cx="12" cy="17" r="0.6" />
          </>
        </Match>
        <Match when={props.name === 'history'}>
          <>
            <path d="M3 12A9 9 0 1 0 6 5.3L3 8" />
            <polyline points="3 3 3 8 8 8" />
            <polyline points="12 7 12 12 15 14" />
          </>
        </Match>
        <Match when={props.name === 'trash'}>
          <>
            <polyline points="3 6 5 6 21 6" />
            <path d="M19 6L18.1 19.1A2 2 0 0 1 16.1 21H7.9A2 2 0 0 1 5.9 19.1L5 6" />
            <path d="M10 11V17" />
            <path d="M14 11V17" />
          </>
        </Match>
        <Match when={props.name === 'edit'}>
          <>
            <path d="M12 20H21" />
            <path d="M16.5 3.5A2.1 2.1 0 0 1 19.5 6.5L7 19L3 20L4 16L16.5 3.5Z" />
          </>
        </Match>
        <Match when={props.name === 'chevronRight'}>
          <>
            <polyline points="9 18 15 12 9 6" />
          </>
        </Match>
        <Match when={props.name === 'zoomIn'}>
          <>
            <circle cx="11" cy="11" r="7" />
            <line x1="20" y1="20" x2="16.2" y2="16.2" />
            <line x1="11" y1="8" x2="11" y2="14" />
            <line x1="8" y1="11" x2="14" y2="11" />
          </>
        </Match>
        <Match when={props.name === 'zoomOut'}>
          <>
            <circle cx="11" cy="11" r="7" />
            <line x1="20" y1="20" x2="16.2" y2="16.2" />
            <line x1="8" y1="11" x2="14" y2="11" />
          </>
        </Match>
        <Match when={props.name === 'maximize'}>
          <>
            <polyline points="15 3 21 3 21 9" />
            <polyline points="9 21 3 21 3 15" />
            <line x1="21" y1="3" x2="14" y2="10" />
            <line x1="3" y1="21" x2="10" y2="14" />
          </>
        </Match>
      </Switch>
    </svg>
  );
}
