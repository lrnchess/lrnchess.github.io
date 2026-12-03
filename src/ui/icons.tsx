// Original line icons for lrnchess (24×24, 1.7 stroke). Several are drawn from chess shapes.
const paths: Record<string, string> = {
  feedback: 'M5 5h14v10H11l-4.5 4v-4H5zM8.5 9h7M8.5 12h4',
  home: 'M4 11 12 4l8 7M6 9.5V20h4.5v-5h3v5H18V9.5',
  // A pawn: the Play icon.
  play: 'M12 3.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM9.6 9.8 8.5 15h7l-1.1-5.2M7.5 15h9l1.5 5.5H6z',
  // A target with a spark: Train.
  train: 'M12 4a8 8 0 1 0 8 8M12 8a4 4 0 1 0 4 4M12 12l7-7M16 5h3v3',
  learn: 'M3.5 5.5c3-1.3 5.8-1.2 8.5.8 2.7-2 5.5-2.1 8.5-.8v13c-3-1.3-5.8-1.2-8.5.8-2.7-2-5.5-2.1-8.5-.8zM12 6.3v13',
  review: 'M4 18.5 9 13l3.5 3L20 7.5M15.5 7.5H20V12',
  analyze: 'M4 4h7v7H4zM13 13h7v7h-7zM13 4h7v7h-7zM4 13h7v7H4z',
  progress: 'M5 20V12M10 20V7M15 20v-5M20 20V4',
  library: 'M5 4h3v16H5zM10 4h3v16h-3zM15.2 4.6l2.9-.8 3.6 15.4-2.9.8z',
  settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4.9a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.5a7 7 0 0 0-2 1.2L5.1 5.8l-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-.9a7 7 0 0 0 2 1.2L10 21h4l.5-2.5a7 7 0 0 0 2-1.2l2.4.9 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z',
  brush: 'M14.5 4.5l5 5-8.5 8.5-5-5zM6 13l5 5c-1 2.5-3.5 3-6 2.5-.5-2.5 0-5 1-7.5z',
  flip: 'M7 4v14l-3-3M17 20V6l3 3',
  hint: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3z',
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  first: 'M17 5l-7 7 7 7M7 5v14',
  last: 'M7 5l7 7-7 7M17 5v14',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  sound: 'M4 9.5h3.5L12 5v14l-4.5-4.5H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11',
  muted: 'M4 9.5h3.5L12 5v14l-4.5-4.5H4zM16 9.5l5 5M21 9.5l-5 5',
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 20 20',
  undo: 'M9 7 4 12l5 5M4 12h10a6 6 0 0 1 0 12',
  bolt: 'M13 3 5 13.5h6L10 21l8-10.5h-6z',
  clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4.5l3 2',
  crown: 'M4 17.5 3 7.5l5 4 4-6.5 4 6.5 5-4-1 10zM5 20.5h14',
  star: 'M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.7L12 16.8l-5.1 2.7 1-5.7-4.1-4 5.7-.8z',
  flag: 'M5 21V4M5 4.5c4-2 7 2 11 0v8c-4 2-7-2-11 0',
  shield: 'M12 3.5l7 2.5v5.5c0 4.4-2.9 8-7 9.5-4.1-1.5-7-5.1-7-9.5V6z',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  download: 'M12 4v11M7 10.5l5 5 5-5M5 20h14',
  upload: 'M12 20V9M7 13.5l5-5 5 5M5 4h14',
  plus: 'M12 5v14M5 12h14',
  dna: 'M7 3c0 6 10 6 10 12s-10 6-10 6M17 3c0 6-10 6-10 12M8 7h8M8 17h8M9.5 12h5',
  route: 'M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 17h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7',
  sparkle: 'M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3',
  info: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 11v5M12 8h.01',
}

export type IconName = keyof typeof paths
export function Icon({ name, title }: { name: IconName; title?: string }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"
    aria-hidden={title ? undefined : true} role={title ? 'img' : undefined} aria-label={title}><path d={paths[name]} /></svg>
}
