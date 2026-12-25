/** On a phone the panels sit at the bottom: their handle sets how much of the map they cover. */
export const HEIGHTS = [0.2, 0.45, 0.82];

export const nearest = (share: number) => HEIGHTS.reduce((a, b) => (Math.abs(b - share) < Math.abs(a - share) ? b : a));

export function sheetHandle(grip: HTMLElement) {
  let share = nearest(Number(localStorage.getItem('sheet')) || HEIGHTS[1]);
  const show = (value: number) => {
    document.documentElement.style.setProperty('--sheet', `${Math.round(value * 100)}dvh`);
    // Little map is left above a tall panel: what floats on it steps aside.
    document.documentElement.classList.toggle('tall', value > 0.6);
  };
  const settle = (value: number) => {
    share = value;
    show(share);
    localStorage.setItem('sheet', String(share));
  };
  show(share);

  let start: { y: number; share: number; moved: boolean } | undefined;
  const at = (y: number) => Math.min(HEIGHTS.at(-1)!, Math.max(HEIGHTS[0], start!.share + (start!.y - y) / innerHeight));
  grip.addEventListener('pointerdown', (e) => {
    start = { y: e.clientY, share, moved: false };
    grip.setPointerCapture(e.pointerId);
  });
  grip.addEventListener('pointermove', (e) => {
    if (!start) return;
    start.moved ||= Math.abs(e.clientY - start.y) > 8;
    if (start.moved) show(at(e.clientY));
  });
  grip.addEventListener('pointerup', (e) => {
    if (!start) return;
    // A simple tap goes to the next height.
    settle(start.moved ? nearest(at(e.clientY)) : HEIGHTS[(HEIGHTS.indexOf(share) + 1) % HEIGHTS.length]);
    start = undefined;
  });
  grip.addEventListener('pointercancel', () => { start = undefined; show(share); });
  grip.addEventListener('keydown', (e) => {
    const step = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
    const next = HEIGHTS[HEIGHTS.indexOf(share) + step];
    if (step && next) { e.preventDefault(); settle(next); }
  });
}
