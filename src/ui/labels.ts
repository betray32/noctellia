export interface Label { x: number; y: number; text: string; kind: 'star' | 'body' | 'sun' | 'deep' | 'constellation' | 'cardinal' | 'hour' | 'solstice' | 'moonlet'; align?: 'left' | 'center'; dim?: number }

const BODY = `'Atkinson Hyperlegible Next Variable', sans-serif`, DISPLAY = `Caprasimo, serif`;
const STYLE: Record<Label['kind'], { font: string; color: string; size: number }> = {
  sun: { font: `400 17px ${DISPLAY}`, color: '#ffe3a0', size: 17 }, body: { font: `650 15px ${BODY}`, color: '#ffe3a0', size: 15 },
  cardinal: { font: `400 19px ${DISPLAY}`, color: '#e3d2ff', size: 19 }, star: { font: `450 13.5px ${BODY}`, color: '#eef0ff', size: 13.5 },
  moonlet: { font: `450 13px ${BODY}`, color: '#d9cdf5', size: 13 }, constellation: { font: `400 16px ${DISPLAY}`, color: '#b99aee', size: 16 },
  deep: { font: `450 13px ${BODY}`, color: '#ffb9cf', size: 13 }, hour: { font: `600 14px ${BODY}`, color: '#fff1c9', size: 14 }, solstice: { font: `500 13px ${BODY}`, color: '#ffd97a', size: 13 },
};

/** Dibuja etiquetas por orden de prioridad y omite las que chocan. */
export function drawLabels(ctx: CanvasRenderingContext2D, labels: Label[], w: number, h: number, dpr: number, cursor: { x: number; y: number; r: number } | null, now: number, bright = false) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
  ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const placed: number[][] = [];
  for (const l of labels) {
    const s = STYLE[l.kind]; ctx.font = s.font;
    const tw = ctx.measureText(l.text).width, x = l.align === 'center' ? l.x - tw / 2 : l.x + 11, y = l.y, box = [x - 5, y - s.size * 0.65, x + tw + 5, y + s.size * 0.65];
    if (placed.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
    placed.push(box);
    ctx.globalAlpha = l.dim ?? 1;
    ctx.strokeStyle = bright ? 'rgba(20, 16, 58, 0.95)' : 'rgba(14, 11, 43, 0.72)'; ctx.lineWidth = bright ? 5.5 : 3.5; ctx.strokeText(l.text, x, y);
    ctx.fillStyle = s.color; ctx.fillText(l.text, x, y);
  }
  ctx.globalAlpha = 1;
  if (cursor) {
    // Marca de selección: cuatro puntas que giran despacio.
    ctx.save(); ctx.translate(cursor.x, cursor.y); ctx.rotate(now / 5200); ctx.fillStyle = '#ffd97a'; ctx.strokeStyle = '#0e0b2b'; ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); const r = cursor.r; ctx.beginPath(); ctx.moveTo(r, 0); ctx.quadraticCurveTo(r + 4, 1, r + 12, 0); ctx.quadraticCurveTo(r + 5, -1.5, r + 4, -5); ctx.quadraticCurveTo(r + 4, -1, r, 0); ctx.quadraticCurveTo(r + 4, 1, r + 4, 5); ctx.quadraticCurveTo(r + 5, 1.5, r + 12, 0); ctx.stroke(); ctx.fill(); }
    ctx.restore();
  }
}
