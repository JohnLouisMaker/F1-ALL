// Desenho da pista no canvas: traçado, setores, carros, nomes e largada.
// Imperativo (fora do React): o loop da simulação chama draw() a cada frame.
// O canvas é ligado pelo componente TrackCanvas via bindCanvas().
import { SES_META } from "../data/teams";
import { S, clamp } from "../simulation/engine";
import { isCarOnTrack } from "../simulation/positions";
import type { Car } from "../types";

// Opções de desenho, controladas pelos checkboxes de "nomes" e "setores".
// selectedKey é a chave ("ti-di") do carro selecionado no modo de edição
// do mapa, para desenhar o anel de destaque ao redor da bolinha.
export const uiFlags = {
  showNames: true,
  showSectors: true,
  zoom: 1,
  selectedKey: null as string | null,
};

export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 8;

// Deslocamento da pista (em px de tela) aplicado depois do zoom.
const view = { panX: 0, panY: 0 };

type ViewState = { zoom: number; panned: boolean };
let viewListener: ((v: ViewState) => void) | null = null;

/** Notifica mudanças de zoom/panorama (a UI mostra o percentual). */
export function subscribeView(fn: ((v: ViewState) => void) | null): void {
  viewListener = fn;
}
function notifyView(): void {
  viewListener?.({
    zoom: uiFlags.zoom,
    panned: Math.abs(view.panX) > 0.5 || Math.abs(view.panY) > 0.5,
  });
}

let cv: HTMLCanvasElement | null = null;
let g: CanvasRenderingContext2D | null = null;

export function bindCanvas(el: HTMLCanvasElement | null): void {
  cv = el;
  g = el ? el.getContext("2d") : null;
}

export function resizeCanvas(): void {
  if (!cv || !g) return;
  const rect = cv.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  S.W = rect.width;
  S.H = rect.height;
  cv.width = Math.max(1, Math.round(rect.width * dpr));
  cv.height = Math.max(1, Math.round(rect.height * dpr));
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  draw();
}

type BaseMap = { sx: number; sy: number; ox: number; oy: number };
type Map = { sx: number; sy: number; ox: number; oy: number };

let map: Map = { sx: 1, sy: 1, ox: 0, oy: 0 };

/** Escala que faz a pista caber na tela (zoom = 1, sem deslocamento). */
function baseMap(): BaseMap {
  const t = S.track;
  const W = S.W;
  const H = S.H;
  const pad = clamp(Math.min(W, H) * (W < 600 ? 0.155 : 0.11), 16, 64);
  const aw = Math.max(10, W - pad * 2);
  const ah = Math.max(10, H - pad * 2);
  let sx = aw / t.w;
  let sy = ah / t.h;
  const m = Math.min(sx, sy);
  sx = Math.min(sx, m * 1.45);
  sy = Math.min(sy, m * 1.45);
  return { sx, sy, ox: (W - t.w * sx) / 2, oy: (H - t.h * sy) / 2 };
}

/** Map para um dado zoom/panorama (zoom ancorado no centro do canvas). */
function computeMap(zoom: number, panX: number, panY: number): Map {
  const b = baseMap();
  const cx = S.W / 2;
  const cy = S.H / 2;
  return {
    sx: b.sx * zoom,
    sy: b.sy * zoom,
    ox: cx + (b.ox - cx) * zoom + panX,
    oy: cy + (b.oy - cy) * zoom + panY,
  };
}

/** Limita o deslocamento: qualquer ponto da pista pode ser trazido ao centro
 * da tela (metade do traçado + folga), e a pista nunca some da tela. */
function clampPan(): void {
  const b = baseMap();
  const z = uiFlags.zoom;
  const tw = S.track.w * b.sx * z;
  const th = S.track.h * b.sy * z;
  const maxX = Math.max(24, tw / 2 + 60);
  const maxY = Math.max(24, th / 2 + 60);
  view.panX = clamp(view.panX, -maxX, maxX);
  view.panY = clamp(view.panY, -maxY, maxY);
}

export function fitTrack(): void {
  clampPan();
  map = computeMap(uiFlags.zoom, view.panX, view.panY);
}

/** Aplica zoom mantendo fixo o ponto `anchor` (px do canvas), se houver. */
export function setZoom(next: number, anchor?: { x: number; y: number }): void {
  const zNext = clamp(next, MIN_ZOOM, MAX_ZOOM);
  stopZoomAnim();
  zoomTarget = zNext;
  if (Math.abs(zNext - uiFlags.zoom) < 0.0001) return;
  const zOld = uiFlags.zoom;
  const ax = anchor?.x ?? S.W / 2;
  const ay = anchor?.y ?? S.H / 2;
  const old = computeMap(zOld, view.panX, view.panY);
  const tx = (ax - old.ox) / old.sx;
  const ty = (ay - old.oy) / old.sy;
  const b = baseMap();
  const cx = S.W / 2;
  const cy = S.H / 2;
  uiFlags.zoom = zNext;
  view.panX = ax - tx * b.sx * zNext - cx - (b.ox - cx) * zNext;
  view.panY = ay - ty * b.sy * zNext - cy - (b.oy - cy) * zNext;
  clampPan();
  draw();
  notifyView();
}

export function zoomBy(factor: number, anchor?: { x: number; y: number }): void {
  setZoom(uiFlags.zoom * factor, anchor);
}

// --- Zoom suave (progressivo) ---
// O zoom pedido (alvo) e a animação que interpola o zoom atual até ele,
// mantendo fixo o ponto de ancoragem. Roda do mouse, botões e slider usam
// o caminho suave; pinch e reset continuam instantâneos (manipulação
// direta) e cancelam qualquer animação em curso.
let zoomTarget = 1;
let zoomAnim: {
  raf: number;
  anchor: { x: number; y: number };
  tx: number;
  ty: number;
  last: number;
} | null = null;

function stopZoomAnim(): void {
  if (zoomAnim) {
    cancelAnimationFrame(zoomAnim.raf);
    zoomAnim = null;
  }
}

/** Aplica um zoom mantendo fixo o ponto do traçado (tx, ty) na posição
 *  de tela (ax, ay). Mesma matemática do setZoom, sem tocar no alvo. */
function applyZoomAt(
  z: number,
  tx: number,
  ty: number,
  ax: number,
  ay: number,
): void {
  const b = baseMap();
  const cx = S.W / 2;
  const cy = S.H / 2;
  uiFlags.zoom = z;
  view.panX = ax - tx * b.sx * z - cx - (b.ox - cx) * z;
  view.panY = ay - ty * b.sy * z - cy - (b.oy - cy) * z;
  clampPan();
  draw();
  notifyView();
}

function zoomAnimFrame(now: number): void {
  if (!zoomAnim) return;
  const dt = Math.min(50, now - zoomAnim.last);
  zoomAnim.last = now;
  const cur = uiFlags.zoom;
  // Constante de tempo ~90 ms: suave sem parecer lento.
  const k = 1 - Math.exp(-dt / 90);
  const next = cur + (zoomTarget - cur) * k;
  const { anchor, tx, ty } = zoomAnim;
  if (Math.abs(zoomTarget - next) < 0.0015) {
    const target = zoomTarget;
    zoomAnim = null;
    applyZoomAt(target, tx, ty, anchor.x, anchor.y);
    return;
  }
  applyZoomAt(next, tx, ty, anchor.x, anchor.y);
  zoomAnim.raf = requestAnimationFrame(zoomAnimFrame);
}

/** Pede um zoom alvo (suave): o zoom atual interpola até ele, com o
 *  ponto `anchor` fixo na tela. Pedidos novos acumulam sobre o alvo
 *  atual (não sobre o zoom instantâneo), então rolar a roda várias
 *  vezes seguidas empilha o zoom de forma progressiva. */
export function requestZoom(
  next: number,
  anchor?: { x: number; y: number },
): void {
  const target = clamp(next, MIN_ZOOM, MAX_ZOOM);
  const ax = anchor?.x ?? S.W / 2;
  const ay = anchor?.y ?? S.H / 2;
  const old = computeMap(uiFlags.zoom, view.panX, view.panY);
  const tx = (ax - old.ox) / old.sx;
  const ty = (ay - old.oy) / old.sy;
  zoomTarget = target;
  if (Math.abs(target - uiFlags.zoom) < 0.0005) {
    stopZoomAnim();
    setZoom(target, anchor);
    return;
  }
  if (!zoomAnim) {
    zoomAnim = {
      raf: 0,
      anchor: { x: ax, y: ay },
      tx,
      ty,
      last: performance.now(),
    };
    zoomAnim.raf = requestAnimationFrame(zoomAnimFrame);
  } else {
    // Novo pedido no meio da animação: reancora no cursor atual.
    zoomAnim.anchor = { x: ax, y: ay };
    zoomAnim.tx = tx;
    zoomAnim.ty = ty;
  }
}

/** Zoom suave relativo ao alvo atual (roda do mouse, botões). */
export function zoomBySmooth(
  factor: number,
  anchor?: { x: number; y: number },
): void {
  requestZoom(zoomTarget * factor, anchor);
}

/** Zoom suave absoluto (slider). */
export function setZoomSmooth(
  next: number,
  anchor?: { x: number; y: number },
): void {
  requestZoom(next, anchor);
}

/** Move a pista em px de tela (usado pelo arrastar do mouse/dedo). */
export function panBy(dx: number, dy: number): void {
  view.panX += dx;
  view.panY += dy;
  clampPan();
  draw();
  notifyView();
}

/** Volta ao enquadramento original: zoom 100% e pista centralizada. */
export function resetView(): void {
  stopZoomAnim();
  zoomTarget = 1;
  uiFlags.zoom = 1;
  view.panX = 0;
  view.panY = 0;
  draw();
  notifyView();
}

export function isViewReset(): boolean {
  return (
    Math.abs(uiFlags.zoom - 1) < 0.001 &&
    Math.abs(view.panX) < 0.5 &&
    Math.abs(view.panY) < 0.5
  );
}

export const px = (p: [number, number]): number => map.ox + p[0] * map.sx;
export const py = (p: [number, number]): number => map.oy + p[1] * map.sy;

export function ptAt(f: number): [number, number] {
  const pts = S.track.pts;
  const n = pts.length;
  const x = (((f % 1) + 1) % 1) * n;
  const i = Math.floor(x) % n;
  const a = pts[i];
  const b = pts[(i + 1) % n];
  const u = x - Math.floor(x);
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
}

export function tangentAt(f: number): [number, number] {
  const a = ptAt(f - 0.002);
  const b = ptAt(f + 0.002);
  const dx = (b[0] - a[0]) * map.sx;
  const dy = (b[1] - a[1]) * map.sy;
  const l = Math.hypot(dx, dy) || 1;
  return [dx / l, dy / l];
}

/** Converte px de tela para coordenadas do traçado (inverso de px/py). */
export function screenToTrack(x: number, y: number): [number, number] {
  return [(x - map.ox) / map.sx, (y - map.oy) / map.sy];
}

/** Fração de volta do ponto do traçado mais próximo de (x, y) em px de
 *  tela. O carro arrastado fica grudado no circuito, respeitando o
 *  traçado e o sentido — a fração vem da posição na polilinha, nunca
 *  fora dela. */
export function nearestFraction(x: number, y: number): number {
  const [tx, ty] = screenToTrack(x, y);
  const pts = S.track.pts;
  const n = pts.length;
  let best = Infinity;
  let bestF = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy || 1;
    let t = ((tx - a[0]) * dx + (ty - a[1]) * dy) / len2;
    t = clamp(t, 0, 1);
    const cx = a[0] + dx * t;
    const cy = a[1] + dy * t;
    const d2 = (tx - cx) * (tx - cx) + (ty - cy) * (ty - cy);
    if (d2 < best) {
      best = d2;
      bestF = (i + t) / n;
    }
  }
  return bestF;
}

/** Raio da bolinha em px de tela: fixo na largura do canvas, com um
 *  leve ganho com o zoom (teto 1,5x) para continuar selecionável
 *  mesmo ampliado. Usado pelo desenho e pelo acerto do clique. */
export function carRadius(): number {
  const lw = clamp(S.W / 78, 9, 18);
  const base = clamp(lw * 0.52, 4.5, 8.5);
  return base * clamp(Math.sqrt(uiFlags.zoom), 0.85, 1.5);
}

/** Posição na tela de um carro (px do canvas). Carro parado no grid da
 *  corrida (p < 0) é desenhado deslocado para o lado da sua vaga, pela
 *  normal da pista — a mesma conta vale para o desenho e para o acerto
 *  do clique (hitCar), para os dois nunca divergirem. Ao andar (p >= 0)
 *  o deslocamento some e o carro volta à linha central. */
export function carScreenPos(c: Car): { x: number; y: number } {
  let f = c.p;
  if (f < 0) f = f - Math.floor(f);
  const p = ptAt(f);
  let x = px(p);
  let y = py(p);
  if (S.type === "race" && c.p < 0 && !c.fin && !c.retired && c.gridLat) {
    const t = tangentAt(f);
    const n: [number, number] = [-t[1], t[0]];
    const lw = clamp(S.W / 78, 9, 18);
    x += n[0] * c.gridLat * lw;
    y += n[1] * c.gridLat * lw;
  }
  return { x, y };
}

/** Carro desenhado mais próximo de (x, y) em px de tela (dentro do raio
 *  da bolinha + folga), ou null. Mesmos filtros do desenho: sem
 *  abandonados, finalizados nem carros nos boxes no treino. */
export function hitCar(x: number, y: number): Car | null {
  const W = S.W;
  const H = S.H;
  if (!W) return null;
  const tol = carRadius() + 6;
  let best: Car | null = null;
  let bestD = Infinity;
  for (const c of S.cars) {
    if (!isCarOnTrack(c)) continue;
    const { x: sx, y: sy } = carScreenPos(c);
    if (sx < -20 || sy < -20 || sx > W + 20 || sy > H + 20) continue;
    const d = Math.hypot(sx - x, sy - y);
    if (d < tol && d < bestD) {
      bestD = d;
      best = c;
    }
  }
  return best;
}

export function strokePath(ctx: CanvasRenderingContext2D): void {
  const pts = S.track.pts;
  ctx.beginPath();
  ctx.moveTo(px(pts[0]), py(pts[0]));
  for (let i = 1; i < pts.length; i++) ctx.lineTo(px(pts[i]), py(pts[i]));
  ctx.closePath();
}

export function draw(): void {
  if (!cv || !g) return;
  const ctx = g;
  const W = S.W;
  const H = S.H;
  if (!W) return;
  fitTrack();
  ctx.clearRect(0, 0, W, H);

  const cssv = getComputedStyle(document.documentElement);
  const cTrack = cssv.getPropertyValue("--track").trim();
  const cEdge = cssv.getPropertyValue("--edge").trim();
  const cTxt = cssv.getPropertyValue("--tx").trim();
  const cAc = cssv.getPropertyValue("--ac").trim();
  const cMu = cssv.getPropertyValue("--mu").trim();

  const lw = clamp(W / 78, 9, 18);

  // grid de fundo
  ctx.save();
  ctx.strokeStyle = cssv.getPropertyValue("--grid").trim();
  ctx.lineWidth = 1;
  const step = 34;
  ctx.beginPath();
  for (let x = step; x < W; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
  }
  for (let y = step; y < H; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
  }
  ctx.stroke();
  ctx.restore();

  // pista
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  strokePath(ctx);
  ctx.strokeStyle = cEdge;
  ctx.lineWidth = lw * 1.62;
  ctx.globalAlpha = 0.55;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = cTrack;
  ctx.lineWidth = lw;
  ctx.stroke();
  ctx.strokeStyle = cEdge;
  ctx.lineWidth = Math.max(1, lw * 0.14);
  ctx.globalAlpha = 0.35;
  ctx.stroke();
  ctx.globalAlpha = 1;

  // setores
  if (uiFlags.showSectors) {
    [1 / 3, 2 / 3].forEach((f) => {
      const p = ptAt(f);
      const t = tangentAt(f);
      const n: [number, number] = [-t[1], t[0]];
      const L = lw * 0.85;
      ctx.beginPath();
      ctx.moveTo(px(p) - n[0] * L, py(p) - n[1] * L);
      ctx.lineTo(px(p) + n[0] * L, py(p) + n[1] * L);
      ctx.strokeStyle = cMu;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.globalAlpha = 1;
    });
  }

  // setas de sentido
  [0.12, 0.37, 0.62, 0.87].forEach((f) => {
    const p = ptAt(f);
    const t = tangentAt(f);
    const x = px(p);
    const y = py(p);
    const a = Math.atan2(t[1], t[0]);
    const s = lw * 0.62;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(s, 0);
    ctx.lineTo(-s * 0.6, s * 0.55);
    ctx.lineTo(-s * 0.6, -s * 0.55);
    ctx.closePath();
    ctx.fillStyle = cTxt;
    ctx.globalAlpha = 0.28;
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  });

  // linha de largada / chegada (xadrez)
  {
    const p = ptAt(0);
    const t = tangentAt(0);
    const a = Math.atan2(t[1], t[0]);
    const cell = lw * 0.34;
    const cols = 4;
    const rows = 2;
    ctx.save();
    ctx.translate(px(p), py(p));
    ctx.rotate(a);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? "#f4f4f8" : "#16161e";
        ctx.fillRect((r - rows / 2) * cell, (c - cols / 2) * cell, cell, cell);
      }
    ctx.restore();
  }

  // carros
  const showNames = uiFlags.showNames;
  const r = carRadius();
  const center: [number, number] = [W / 2, H / 2];
  const labelRects: number[][] = [];
  // carros que já terminaram ficam estacionados lado a lado na linha de chegada
  const fins = S.cars
    .filter((c) => c.fin)
    .sort((a, b) => (a.finishTime ?? 0) - (b.finishTime ?? 0));
  const sfP = ptAt(0);
  const sfT = tangentAt(0);
  const sfN: [number, number] = [-sfT[1], sfT[0]];
  const finPos = new Map<Car, number>();
  fins.forEach((c, i) => finPos.set(c, (i - (fins.length - 1) / 2) * 3.4));
  const cars = [...S.cars].sort((a, b) => {
    if (a.fin && !b.fin) return -1;
    if (b.fin && !a.fin) return 1;
    return a.p - b.p;
  });
  for (const c of cars) {
    if (c.retired) continue;
    // Treino livre: carro nos boxes não aparece na pista.
    if (S.type === "practice" && c.pr?.pit === "in") continue;
    if (c.p < 0 && S.type !== "race") continue;
    let f = c.p;
    if (f < 0) f = f - Math.floor(f);
    let x: number;
    let y: number;
    if (c.fin && finPos.has(c)) {
      x = px(sfP) + sfN[0] * (finPos.get(c) ?? 0) * 3.4;
      y = py(sfP) + sfN[1] * (finPos.get(c) ?? 0) * 3.4;
    } else {
      // Parado no grid, a bolinha sai da linha central para o lado da
      // vaga (carScreenPos); andando, volta à linha central.
      const pos = carScreenPos(c);
      x = pos.x;
      y = pos.y;
    }
    if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
    const isLeader =
      !c.fin &&
      S.cars.some((o) => o !== c && !o.retired && !o.fin && o.p > c.p) ===
        false;

    // halo
    ctx.beginPath();
    ctx.arc(x, y, r + 2.6, 0, 7);
    ctx.fillStyle = "rgba(0,0,0,.45)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fillStyle = c.col;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = isLeader ? "#ffffff" : "rgba(0,0,0,.55)";
    ctx.stroke();
    if (isLeader && S.type === "race") {
      ctx.beginPath();
      ctx.arc(x, y, r + 4.5, 0, 7);
      ctx.strokeStyle = c.col;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // Carro selecionado no modo de edição do mapa: anel branco ao redor
    // da bolinha (por cima de qualquer outro anel).
    if (uiFlags.selectedKey === `${c.ti}-${c.di}`) {
      ctx.beginPath();
      ctx.arc(x, y, r + 6, 0, 7);
      ctx.strokeStyle = "#ffffff";
      ctx.globalAlpha = 0.95;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (showNames && !(c.fin && finPos.has(c))) {
      const t = tangentAt(f);
      let n: [number, number] = [-t[1], t[0]];
      if ((x - center[0]) * n[0] + (y - center[1]) * n[1] < 0)
        n = [-n[0], -n[1]];
      const off = r + 9;
      const lx = x + n[0] * off;
      const ly = y + n[1] * off;
      ctx.font = "700 9.5px ui-monospace,monospace";
      const w = ctx.measureText(c.code).width + 8;
      const bx = clamp(n[0] >= 0 ? lx : lx - w, 3, W - w - 3);
      const by = clamp(ly, 10, H - 10);
      const rect = [bx - 1, by - 8.5, w + 2, 17];
      const hit = labelRects.some(
        (rr) =>
          !(
            rect[0] + rect[2] < rr[0] ||
            rect[0] > rr[0] + rr[2] ||
            rect[1] + rect[3] < rr[1] ||
            rect[1] > rr[1] + rr[3]
          ),
      );
      if (!hit) {
        labelRects.push(rect);
        ctx.fillStyle = "rgba(8,8,14,.78)";
        ctx.beginPath();
        ctx.roundRect(bx, by - 7.5, w, 15, 4);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(c.code, bx + 4, by + 0.5);
      }
    }
  }

  // marca d'água da sessão
  ctx.font = "800 11px ui-monospace,monospace";
  ctx.fillStyle = cAc;
  ctx.globalAlpha = 0.5;
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  ctx.fillText(SES_META[S.session].badge, W - 12, H - 12);
  ctx.globalAlpha = 1;
}
