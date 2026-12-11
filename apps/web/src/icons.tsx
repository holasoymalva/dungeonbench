const paths = {
  keep: 'M2 3h4v4h3V3h6v4h3V3h4v8h-2v10h-6v-5h-4v5H4V11H2z',
  play: 'M6 3v18l14-9z',
  pause: 'M5 4h5v16H5z M14 4h5v16h-5z',
  next: 'M4 5v14l11-7z M16 5h3v14h-3z',
  prev: 'M20 5v14L9 12z M5 5h3v14H5z',
  eye: 'M1 10h3V7h3V5h10v2h3v3h3v4h-3v3h-3v2H7v-2H4v-3H1z M5 10v4h3v2h8v-2h3v-4h-3V8H8v2z M10 10h4v4h-4z',
  upload:
    'M10 2h4v3h3v3h3v3h-4V9h-2v7h-4V9H8v2H4V8h3V5h3z M3 16h3v3h12v-3h3v6H3z',
  heart:
    'M2 4h6v2h2v2h4V6h2V4h6v2h2v7h-2v3h-3v3h-3v3h-2v2h-4v-2H8v-3H5v-3H2v-3H0V6h2z',
  key: 'M2 4h8v2h2v4h10v4h-2v4h-3v-4h-3v2h-3v-2H4v-2H2z M5 7v4h4V7z',
  book: 'M2 4h8l2 2 2-2h8v15h-8l-2 2-2-2H2z M5 7v9h5V7z M14 7v9h5V7z',
  grid: 'M2 3h8v8H2z M14 3h8v8h-8z M2 15h8v7H2z M14 15h8v7h-8z',
  scroll: 'M3 2h17v3h2v4h-4v10h-2v3H4v-2H2v-5h4V5H3z M9 5v11H6v3h9V5z',
  arrow: 'M5 4h15v15h-3V9L6 20l-2-2L15 7H5z',
  expand:
    'M3 3h7v3H6v4H3z M14 3h7v7h-3V6h-4z M3 14h3v4h4v3H3z M18 14h3v7h-7v-3h4z',
  log: 'M2 4h3v3H2z M8 4h14v3H8z M2 11h3v3H2z M8 11h14v3H8z M2 18h3v3H2z M8 18h14v3H8z',
  sword: 'M18 2h4v4L10 18l3 3-2 2-4-4-4 4-2-2 4-4-3-3 2-2 3 3z',
  github:
    'M12 1a11 11 0 0 0-3.5 21.4c.6.1.8-.2.8-.5v-2c-3.3.7-4-1.4-4-1.4-.6-1.4-1.4-1.7-1.4-1.7-1.1-.8.1-.8.1-.8 1.2.1 1.8 1.3 1.8 1.3 1.1 1.8 2.9 1.3 3.6 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-6A5 5 0 0 1 6 7.5c-.1-.3-.6-1.6.2-3.2 0 0 1-.3 3.3 1.2a11 11 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.8 1.6.3 2.9.2 3.2a5 5 0 0 1 1.3 3.3c0 4.7-2.8 5.7-5.5 6 .4.4.8 1.1.8 2.2v2.9c0 .3.2.6.8.5A11 11 0 0 0 12 1z',
};
export function Icon({
  name,
  size = 16,
}: {
  name: keyof typeof paths;
  size?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
    >
      <path d={paths[name]} fillRule="evenodd" />
    </svg>
  );
}
