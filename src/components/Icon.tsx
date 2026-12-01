/** Small inline icon set (24×24, stroke-based) so icons inherit text colour and stay crisp. */
export type IconName =
  | 'pause'
  | 'play'
  | 'sound'
  | 'mute'
  | 'help'
  | 'undo'
  | 'plus'
  | 'minus'
  | 'drop'
  | 'check'
  | 'close'
  | 'skip'
  | 'hint'
  | 'bottle'
  | 'settings';

const PATHS: Record<IconName, string> = {
  pause: 'M8 5v14M16 5v14',
  play: 'M7 4.5v15l12-7.5z',
  sound: 'M4 9.5v5h4l5 4.5v-14L8 9.5zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12',
  mute: 'M4 9.5v5h4l5 4.5v-14L8 9.5zM17 9.5l5 5M22 9.5l-5 5',
  help: 'M9.2 9a3 3 0 1 1 4.3 2.7c-.9.4-1.5 1.2-1.5 2.2v.6M12 18.2v.1M12 2.8a9.2 9.2 0 1 0 0 18.4 9.2 9.2 0 0 0 0-18.4z',
  undo: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  drop: 'M12 3.5c3 4.2 6 7.6 6 10.8a6 6 0 0 1-12 0c0-3.2 3-6.6 6-10.8z',
  check: 'M5 12.5 10 17.5 19.5 7',
  close: 'M6 6l12 12M18 6 6 18',
  skip: 'M5 5.5v13l8.5-6.5zM14 5.5v13l8.5-6.5z',
  hint: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1.1 1.3 1.1 2.2h5c0-.9.5-1.7 1.1-2.2A6 6 0 0 0 12 3z',
  bottle: 'M9.5 3h5M10.5 3v5.2L6.2 15a4.5 4.5 0 0 0 3.8 6.8h4a4.5 4.5 0 0 0 3.8-6.8l-4.3-6.8V3M7.5 15.5h9',
  settings: 'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM19.4 13.5l1.6 1.2-1.8 3.2-1.9-.7a7.4 7.4 0 0 1-1.9 1.1l-.3 2h-3.7l-.3-2a7.4 7.4 0 0 1-1.9-1.1l-1.9.7-1.8-3.2 1.6-1.2a7.6 7.6 0 0 1 0-3l-1.6-1.2 1.8-3.2 1.9.7a7.4 7.4 0 0 1 1.9-1.1l.3-2h3.7l.3 2a7.4 7.4 0 0 1 1.9 1.1l1.9-.7 1.8 3.2-1.6 1.2a7.6 7.6 0 0 1 0 3z',
};

export function Icon({ name, size = 22, filled = false }: { readonly name: IconName; readonly size?: number; readonly filled?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
