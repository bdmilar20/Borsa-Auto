/**
 * Squarified treemap (Bruls, Huizing, van Wijk): lays weighted items into a
 * rectangle so every tile is as close to square as the weights allow. Tile area
 * is proportional to `value`. Pure geometry, no DOM, so it is unit-tested.
 */

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function squarify<T extends { value: number }>(items: readonly T[], width: number, height: number): (T & Rect)[] {
  const data = items.filter((i) => i.value > 0).sort((a, b) => b.value - a.value);
  const total = data.reduce((s, i) => s + i.value, 0);
  if (data.length === 0 || total <= 0 || width <= 0 || height <= 0) return [];

  const scale = (width * height) / total;
  const out: (T & Rect)[] = [];
  let x = 0;
  let y = 0;
  let w = width;
  let h = height;
  let row: T[] = [];

  const rowArea = (r: T[]) => r.reduce((s, i) => s + i.value * scale, 0);
  /** Worst aspect ratio in `r` if laid along a side of length `side`. */
  const worst = (r: T[], side: number) => {
    const areas = r.map((i) => i.value * scale);
    const s = areas.reduce((a, b) => a + b, 0);
    const max = Math.max(...areas);
    const min = Math.min(...areas);
    return Math.max((side * side * max) / (s * s), (s * s) / (side * side * min));
  };

  const place = (r: T[]) => {
    const s = rowArea(r);
    if (w >= h) {
      // Column down the left edge.
      const colW = s / h;
      let cy = y;
      for (const item of r) {
        const ch = (item.value * scale) / colW;
        out.push({ ...item, x, y: cy, w: colW, h: ch });
        cy += ch;
      }
      x += colW;
      w -= colW;
    } else {
      // Row along the top edge.
      const rowH = s / w;
      let cx = x;
      for (const item of r) {
        const cw = (item.value * scale) / rowH;
        out.push({ ...item, x: cx, y, w: cw, h: rowH });
        cx += cw;
      }
      y += rowH;
      h -= rowH;
    }
  };

  for (const item of data) {
    const side = Math.min(w, h);
    if (row.length === 0 || worst([...row, item], side) <= worst(row, side)) {
      row.push(item);
    } else {
      place(row);
      row = [item];
    }
  }
  if (row.length > 0) place(row);
  return out;
}
