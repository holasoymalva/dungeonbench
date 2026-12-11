// Original pixel matrices. The same helmet appears on the map and in the inspector.
type Palette = Record<string, string>;
export const knight = [
  '       rr       ',
  '      rRr       ',
  '     rrR        ',
  '    .ssSS.      ',
  '   .sSSSHS.     ',
  '   sSHHHSSs     ',
  '  .ssSSsssS.    ',
  '   s.aa..a.     ',
  '   ssSSsss.   h ',
  '   .sSSS..    H ',
  '  rrggGgss.   H ',
  ' rRrgGGgssS.  H ',
  ' rRrggGg.ss. hHh',
  ' rr.ogggo..   o ',
  '  .ss..ss.      ',
  '  .ss. .sS.     ',
  '  ...  ....     ',
];
export const knightColors: Palette = {
  '.': '#202029',
  r: '#803b34',
  R: '#e36443',
  s: '#596678',
  S: '#a6afad',
  H: '#e6e5c7',
  a: '#f1ae52',
  g: '#965b2d',
  G: '#d39945',
  h: '#cdb16c',
  o: '#5e3f2e',
};
export const flame = [
  '   a  ',
  '   A  ',
  '  AF a',
  ' aFf A',
  ' AFFFA',
  '  FfF ',
  '   f  ',
];
export const fireColors: Palette = {
  a: '#ad4624',
  A: '#eb6724',
  F: '#ffac3b',
  f: '#ffea99',
};
export function sprite(
  ctx: CanvasRenderingContext2D,
  rows: readonly string[],
  colors: Palette,
  x: number,
  y: number,
) {
  for (let j = 0; j < rows.length; j++)
    for (let i = 0; i < rows[j]!.length; i++) {
      const color = colors[rows[j]![i]!];
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(x + i, y + j, 1, 1);
      }
    }
}
export function cloakColor(model: string | null) {
  if (!model) return knightColors;
  const colors = [
    ['#343b77', '#7f8bd5'],
    ['#2d6255', '#6abf95'],
    ['#78394d', '#dc7792'],
    ['#694e30', '#d6a452'],
  ];
  let hash = 0;
  for (const c of model) hash = (31 * hash + c.charCodeAt(0)) >>> 0;
  const [r, R] = colors[hash % colors.length]!;
  return { ...knightColors, r: r!, R: R! };
}
