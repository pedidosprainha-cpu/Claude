// História #2 — "A maratona mais absurda da história" (St. Louis, 1904)
// Imagens de acervos de domínio público / CC0: Spalding's Official Athletic Almanac for 1905 (Internet Archive), The St. Louis
// Republic de 31/08/1904 e New-York Tribune de 20/04/1905 (Library of Congress, Chronicling America), estereografia da Exposição
// de 1904 (Library of Congress), A cesta de maçãs (Cézanne) e Homens jogando dados (Mestre PVL), do Art Institute of Chicago.
//   node src/render.js                   -> build/video.mp4
//   node src/render.js --preview 3,20    -> build/preview/*.png
//   node src/render.js --qc              -> build/qc_layout.json (textos fora das zonas seguras do TikTok)
//   node src/render.js --capa            -> output/capa.png
const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const TL = JSON.parse(fs.readFileSync(path.join(ROOT, 'build/timeline.json'), 'utf8'));
const W = 1080, H = 1920, FPS = TL.fps, N = TL.frames;
GlobalFonts.registerFromPath(path.join(ROOT, 'fonts/IBMPlexMono-Light.ttf'), 'Plex Light');
GlobalFonts.registerFromPath(path.join(ROOT, 'fonts/IBMPlexMono-Regular.ttf'), 'Plex');
GlobalFonts.registerFromPath(path.join(ROOT, 'fonts/IBMPlexMono-Medium.ttf'), 'Plex Medium');
GlobalFonts.registerFromPath(path.join(ROOT, 'fonts/CormorantGaramond.ttf'), 'Cormorant');
GlobalFonts.registerFromPath(path.join(ROOT, 'fonts/CormorantGaramond-Italic.ttf'), 'Cormorant Italic');
const FONT = '"Inter Display"', MONO = '"Plex"', MONO_L = '"Plex Light"', MONO_M = '"Plex Medium"', SERIF = '"Cormorant"', SERIF_I = '"Cormorant Italic"';
const C = { yellow: '#FFD23F', cyan: '#4FD1FF', ink: '#070A14', accent: [255, 150, 70], red: [255, 70, 60] };
const L = TL.lines, M = TL.marks, REW = TL.rew;
const Wt = (line, i, k = 't0') => L[line].words[i][k];

// ---------------------------------------------------------------- utilidades
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const easeOutCubic = p => 1 - Math.pow(1 - clamp(p), 3);
const easeInCubic = p => Math.pow(clamp(p), 3);
const easeInOutCubic = p => (p = clamp(p), p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
const easeOutBack = p => { p = clamp(p); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };
const win = (t, a, b, fi = 0.25, fo = 0.25) => Math.min(sstep(a, a + fi, t), 1 - sstep(b - fo, b, t));
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rgba = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const PERM = new Uint8Array(512);
{ const r = rng(1234), p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) PERM[i] = p[i & 255]; }
const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
function grad(h, x, y, z) { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : (h === 12 || h === 14 ? x : z); return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); }
function noise3(x, y, z) {
  const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
  x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
  const u = fade(x), v = fade(y), w = fade(z);
  const A = PERM[X] + Y, AA = PERM[A] + Z, AB = PERM[A + 1] + Z, B = PERM[X + 1] + Y, BA = PERM[B] + Z, BB = PERM[B + 1] + Z;
  return lerp(lerp(lerp(grad(PERM[AA], x, y, z), grad(PERM[BA], x - 1, y, z), u), lerp(grad(PERM[AB], x, y - 1, z), grad(PERM[BB], x - 1, y - 1, z), u), v),
    lerp(lerp(grad(PERM[AA + 1], x, y, z - 1), grad(PERM[BA + 1], x - 1, y, z - 1), u), lerp(grad(PERM[AB + 1], x, y - 1, z - 1), grad(PERM[BB + 1], x - 1, y - 1, z - 1), u), v), w);
}

// ---------------------------------------------------------------- controle de qualidade: zonas seguras do TikTok
// Abas do topo (y < 150), descrição/nome e barra inferior (y > 1490), botões da direita (x > 930 entre y 860 e 1500)
const QC = { ativo: true, t: 0, boxes: [] };
function qcBox(s, x0, y0, x1, y1) { if (QC.ativo) QC.boxes.push({ s: String(s), x0, y0, x1, y1 }); }
function qcBoxCtx(ctx, s, x0, y0, x1, y1) { // mapeia a caixa pela transformação atual do contexto
  if (!QC.ativo) return;
  const m = ctx.getTransform(), pts = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
  qcBox(s, Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[0])), Math.max(...pts.map(p => p[1])));
}
function zonaInsegura(b) {
  if (b.x0 < 40 || b.x1 > 1040) return 'sai pelas laterais';
  if (b.y0 < 150) return 'atrás das abas do topo';
  if (b.y1 > 1490) return 'atrás da descrição e da barra do TikTok';
  if (b.x1 > 930 && b.y1 > 860 && b.y0 < 1500) return 'atrás dos botões da direita';
  return null;
}
const CAP_Y = 1400; // legendas acima da zona da descrição do TikTok
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(ctx, s, x, y, { font, color = '#fff', align = 'left', base = 'alphabetic', stroke = 0, strokeColor = 'rgba(0,0,0,0.9)', spacing = 0, alpha = 1, shadow = 0 } = {}) {
  if (alpha <= 0) return;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.font = font; ctx.textAlign = align; ctx.textBaseline = base; ctx.letterSpacing = spacing + 'px';
  if (ctx.globalAlpha > 0.05 && QC.ativo) {
    const sz = +((font.match(/(\d+)px/) || [0, 40])[1]), w = ctx.measureText(s).width;
    const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    const y0 = base === 'middle' ? y - sz * 0.55 : y - sz * 0.8, y1 = base === 'middle' ? y + sz * 0.55 : y + sz * 0.25;
    qcBoxCtx(ctx, s, x0 - stroke / 2, y0 - stroke / 2, x0 + w + stroke / 2, y1 + stroke / 2);
  }
  if (shadow) { ctx.shadowColor = 'rgba(0,0,0,0.75)'; ctx.shadowBlur = shadow; ctx.shadowOffsetY = shadow / 4; }
  if (stroke) { ctx.lineJoin = 'round'; ctx.lineWidth = stroke; ctx.strokeStyle = strokeColor; ctx.strokeText(s, x, y); ctx.shadowBlur = 0; }
  ctx.fillStyle = color; ctx.fillText(s, x, y); ctx.restore();
}
function glowAt(ctx, x, y, r, col, a) {
  if (a <= 0 || r <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
}
const tracked = (s) => s.split('').join(' ');

// ---------------------------------------------------------------- tipografia e UI
function chip(ctx, s, x, y, a, { align = 'center', col = 'rgba(235,240,255,0.92)', size = 24, dot = null } = {}) {
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a; ctx.font = `${size}px ${MONO}`; ctx.letterSpacing = '5px';
  const w = ctx.measureText(s).width + (dot ? 30 : 0), px = 22, h = size + 26;
  const x0 = align === 'center' ? x - w / 2 - px : align === 'right' ? x - w - 2 * px : x;
  if (ctx.globalAlpha > 0.05) qcBoxCtx(ctx, s, x0, y - h / 2, x0 + w + 2 * px, y + h / 2);
  ctx.fillStyle = 'rgba(6,8,16,0.55)'; rr(ctx, x0, y - h / 2, w + 2 * px, h, h / 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 1.2; rr(ctx, x0, y - h / 2, w + 2 * px, h, h / 2); ctx.stroke();
  if (dot) { ctx.fillStyle = dot; ctx.beginPath(); ctx.arc(x0 + px + 7, y, 7, 0, 6.283); ctx.fill(); }
  ctx.fillStyle = col; ctx.textBaseline = 'middle'; ctx.fillText(s, x0 + px + (dot ? 30 : 0), y + 1); ctx.restore();
}
function leader(ctx, x0, y0, x1, y1, p, a) { // linha de anotação que se desenha
  if (a <= 0 || p <= 0) return;
  ctx.save(); ctx.globalAlpha *= a; ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2;
  const mx = lerp(x0, x1, 0.55);
  ctx.beginPath(); ctx.moveTo(x0, y0);
  const q = clamp(p * 2), q2 = clamp(p * 2 - 1);
  ctx.lineTo(lerp(x0, mx, q), y0); if (q2 > 0) ctx.lineTo(lerp(mx, x1, q2), lerp(y0, y1, q2)); ctx.stroke();
  if (p >= 1) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x1, y1, 6, 0, 6.283); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.arc(x1, y1, 14, 0, 6.283); ctx.stroke(); }
  ctx.restore();
}
function poem(ctx, lines, y, a, size = 84) {
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a; ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 40;
  lines.forEach((ln, k) => text(ctx, ln, 540, y + k * size * 1.12, { font: `italic 400 ${size}px ${SERIF_I}`, color: '#fff6ea', align: 'center' }));
  ctx.restore();
}
// ---------------------------------------------------------------- marca (padrão da série)
const STARS = Array.from({ length: 260 }, (_, i) => { const r = rng(900 + i); return { x: r() * W, y: r() * H, r: 0.4 + r() * r() * 2.2, a: 0.2 + r() * 0.7 }; });
function brandIcon(ctx, cx, cy, size, lt) {
  const ringRx = size * 0.62, ringRy = size * 0.17, tilt = -0.32 + Math.sin(lt * 1.2) * 0.05;
  const anel = (a0, a1) => { ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt); ctx.shadowColor = 'rgba(79,209,255,0.8)'; ctx.shadowBlur = size * 0.06;
    ctx.strokeStyle = C.cyan; ctx.lineWidth = size * 0.045; ctx.lineCap = 'round'; ctx.beginPath(); ctx.ellipse(0, 0, ringRx, ringRy, 0, a0, a1); ctx.stroke(); ctx.restore(); };
  glowAt(ctx, cx, cy, size * 0.8, [255, 210, 63], 0.3);
  anel(Math.PI, Math.PI * 2);
  ctx.save(); ctx.font = `900 ${size}px ${FONT}`; ctx.textAlign = 'center';
  const m = ctx.measureText('?'); const g = ctx.createLinearGradient(0, cy - size * 0.4, 0, cy + size * 0.4); g.addColorStop(0, '#FFE27A'); g.addColorStop(1, '#FFB81F');
  ctx.fillStyle = g; ctx.fillText('?', cx, cy + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2); ctx.restore();
  anel(0, Math.PI);
  const a = lt * 1.8; ctx.save(); ctx.translate(cx, cy); ctx.rotate(tilt); ctx.fillStyle = '#fff'; ctx.shadowColor = '#fff'; ctx.shadowBlur = size * 0.05;
  ctx.beginPath(); ctx.arc(ringRx * Math.cos(a), ringRy * Math.sin(a), size * 0.05, 0, 6.283); ctx.fill(); ctx.restore();
}
function ctaScene(ctx, t, lt) {
  const g = ctx.createRadialGradient(540, 860, 40, 540, 960, 1100); g.addColorStop(0, '#1d2d5c'); g.addColorStop(1, '#04060f');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (const s of STARS) { ctx.globalAlpha = s.a * 0.6; ctx.fillStyle = '#fff'; ctx.fillRect(s.x, s.y, s.r * 2, s.r * 2); }
  ctx.globalAlpha = 1;
  const p = easeOutBack(lt / 0.5);
  const kz = 0.93 * (0.85 + 0.15 * p); // um pouco menor: fica fora da coluna de botões do TikTok
  ctx.save(); ctx.translate(540, 900); ctx.scale(kz, kz);
  brandIcon(ctx, 0, -270, 300, lt);
  text(ctx, 'CURIOSIDADES', 0, -20, { font: `900 104px ${FONT}`, color: '#fff', align: 'center', stroke: 12 });
  text(ctx, 'ALEATÓRIAS', 0, 90, { font: `900 104px ${FONT}`, color: C.yellow, align: 'center', stroke: 12 });
  const tap = Wt('cta', 0) + 0.6, pressed = t > tap;
  const bp = pressed ? 1 - 0.08 * Math.sin(clamp((t - tap) / 0.18) * Math.PI) : 1 + 0.04 * Math.sin(t * 9);
  ctx.save(); ctx.translate(0, 260); ctx.scale(bp, bp);
  ctx.fillStyle = pressed ? 'rgba(255,255,255,0.12)' : C.yellow; rr(ctx, -230, -60, 460, 120, 60); ctx.fill();
  if (pressed) { ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3; rr(ctx, -230, -60, 460, 120, 60); ctx.stroke(); }
  text(ctx, pressed ? '✓ SEGUINDO' : '+ SEGUIR', 0, 20, { font: `900 56px ${FONT}`, color: pressed ? '#fff' : C.ink, align: 'center' });
  ctx.restore();
  const hp = clamp((t - (tap - 0.45)) / 0.45);
  if (hp > 0 && t < tap + 0.6) {
    ctx.globalAlpha = t < tap ? hp : 1 - clamp((t - tap) / 0.6);
    ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.beginPath(); ctx.arc(lerp(260, 120, easeOutCubic(hp)), lerp(430, 280, easeOutCubic(hp)), 30, 0, 6.283); ctx.fill();
    if (pressed) { ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(120, 280, 30 + (t - tap) * 160, 0, 6.283); ctx.stroke(); }
  }
  ctx.restore();
}
function drawCaptions(ctx, t) {
  const pg = TL.pages.find(p => t >= p.t0 && t < p.t1);
  if (!pg) return;
  let fs = 78; ctx.font = `900 ${fs}px ${FONT}`;
  const widths = () => pg.toks.map(k => ctx.measureText(k.txt).width);
  let ws = widths(), sp = fs * 0.3, total = ws.reduce((a, b) => a + b, 0) + sp * (ws.length - 1);
  while (total > 860 && fs > 50) { fs -= 4; ctx.font = `900 ${fs}px ${FONT}`; ws = widths(); sp = fs * 0.3; total = ws.reduce((a, b) => a + b, 0) + sp * (ws.length - 1); }
  const age = t - pg.t0, pin = easeOutBack(age / 0.2);
  const alpha = clamp(age / 0.08) * (1 - sstep(pg.t1 - 0.08, pg.t1, t));
  const cy = CAP_Y;
  if (alpha > 0.05) qcBox(pg.toks.map(k => k.txt).join(' '), W / 2 - total / 2 - fs * 0.15, cy - fs * 0.62, W / 2 + total / 2 + fs * 0.15, cy + fs * 0.62);
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(W / 2, cy); ctx.scale(0.88 + 0.12 * pin, 0.88 + 0.12 * pin); ctx.translate(-W / 2, -cy);
  let x = W / 2 - total / 2;
  pg.toks.forEach((k, j) => {
    const active = t >= k.t0 - 0.03 && (j === pg.toks.length - 1 || t < pg.toks[j + 1].t0 - 0.03);
    const s = active ? 1 + 0.06 * (1 - easeOutCubic((t - k.t0) / 0.18)) + 0.02 : 1;
    ctx.save(); ctx.translate(x + ws[j] / 2, cy); ctx.scale(s, s);
    ctx.font = `900 ${fs}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = fs * 0.2; ctx.strokeStyle = 'rgba(0,0,0,0.92)';
    ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
    ctx.strokeText(k.txt, 0, 0); ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.fillStyle = active ? C.yellow : '#fff'; ctx.fillText(k.txt, 0, 0);
    ctx.restore(); x += ws[j] + sp;
  });
  ctx.restore();
}



// Ken Burns por ponto focal: a e b = {x, y (frações da imagem), z (1 = cobrir a tela)}; devolve a transformação
function kb(ctx, img, p, a, b, { alpha = 1, ease = true } = {}) {
  const q = ease ? easeInOutCubic(p) : clamp(p);
  const x = lerp(a.x, b.x, q), y = lerp(a.y, b.y, q), z = lerp(a.z, b.z, q);
  const s = Math.max(W / img.width, H / img.height) * z, iw = img.width * s, ih = img.height * s;
  const ox = clamp(W / 2 - x * iw, W - iw, 0), oy = clamp(H / 2 - y * ih, H - ih, 0);
  ctx.save(); ctx.globalAlpha *= alpha; ctx.drawImage(img, ox, oy, iw, ih); ctx.restore();
  return { ox, oy, s };
}
// mesa escura de arquivo, para mostrar páginas como documentos
const TABLE = (() => {
  const c = createCanvas(W, H), x = c.getContext('2d');
  const g = x.createRadialGradient(540, 860, 100, 540, 960, 1200); g.addColorStop(0, '#2a2118'); g.addColorStop(1, '#0b0805');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  const im = x.getImageData(0, 0, W, H), r = rng(5);
  for (let i = 0; i < im.data.length; i += 4) { const n = (r() - 0.5) * 18; im.data[i] += n; im.data[i + 1] += n; im.data[i + 2] += n; }
  x.putImageData(im, 0, 0); return c;
})();
function docCard(ctx, img, p, { w = 820, cy = 880, rot = -0.015, z0 = 1, z1 = 1.12, fy0 = 0.5, fy1 = 0.5 } = {}) {
  ctx.drawImage(TABLE, 0, 0);
  const z = lerp(z0, z1, easeInOutCubic(p)), h = w * img.height / img.width;
  const fy = lerp(fy0, fy1, easeInOutCubic(p));
  ctx.save(); ctx.translate(540, cy); ctx.rotate(rot); ctx.scale(z, z); ctx.translate(0, (0.5 - fy) * h);
  ctx.shadowColor = 'rgba(0,0,0,0.75)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 18; ctx.fillStyle = '#d9c9a6'; ctx.fillRect(-w / 2, -h / 2, w, h); ctx.shadowBlur = 0;
  ctx.drawImage(img, -w / 2, -h / 2, w, h); ctx.restore();
}

const HAZE = (() => { // textura de névoa (enxofre) em baixa resolução
  const w = 270, h = 480, c = createCanvas(w, h), x = c.getContext('2d'), im = x.createImageData(w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const n = 0.5 + 0.5 * noise3(i * 0.03, j * 0.03, 2.7) + 0.25 * noise3(i * 0.08, j * 0.08, 5.1);
    const q = (j * w + i) * 4; im.data[q] = 140; im.data[q + 1] = 125; im.data[q + 2] = 95; im.data[q + 3] = clamp(n, 0, 1) * 255;
  }
  x.putImageData(im, 0, 0); return c;
})();
function museum(ctx, title, meta, a, y = 330) { // etiqueta de museu (também é o crédito)
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a;
  ctx.font = `italic 400 44px ${SERIF_I}`; const wt = ctx.measureText(title).width; ctx.font = `17px ${MONO}`; ctx.letterSpacing = '3px'; const wm = ctx.measureText(meta).width; ctx.letterSpacing = '0px';
  ctx.fillStyle = 'rgba(8,6,4,0.6)'; rr(ctx, 52, y - 58, Math.max(wt, wm) + 66, 108, 12); ctx.fill();
  ctx.fillStyle = 'rgba(255,240,215,0.85)'; ctx.fillRect(70, y - 46, 3, 74);
  text(ctx, title, 92, y, { font: `italic 400 44px ${SERIF_I}`, color: '#fff3e0', shadow: 16 });
  text(ctx, meta, 94, y + 34, { font: `17px ${MONO}`, color: 'rgba(240,228,205,0.85)', spacing: 3, shadow: 10 });
  ctx.restore();
}
function dateCard(ctx, big, small, a, y = 900) {
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a;
  text(ctx, big, 540, y, { font: `400 128px ${SERIF}`, color: '#f4e6c8', align: 'center', shadow: 30 });
  ctx.fillStyle = 'rgba(244,230,200,0.7)'; const w = 300 * easeOutCubic(a); ctx.fillRect(540 - w, y + 40, 2 * w, 2);
  text(ctx, small, 540, y + 92, { font: `22px ${MONO}`, color: 'rgba(240,228,205,0.85)', align: 'center', spacing: 6 });
  ctx.restore();
}
function tag(ctx, s, y, a, opts = {}) { chip(ctx, s, 540, y, a, Object.assign({ col: 'rgba(250,238,215,0.95)', size: 22 }, opts)); }


// ---------------------------------------------------------------- acervo (domínio público / CC0)
const IMG = {};
const ARQ = ['largada_1904', 'carro_1904', 'primeira_volta_1904', 'primeiros_1904', 'estrangeiros_1904', 'hicks_1904', 'sullivan_1904',
  'exposicao_1904', 'st_louis_republic_1904', 'st_louis_republic_cabecalho', 'tribune_1905_lorz', 'resultado_maratona_1904', 'cezanne_macas', 'jogo_de_dados'];
async function loadImages() { for (const k of ARQ) IMG[k] = await loadImage(path.join(ROOT, 'assets', k + '.jpg')); }
const SEPIA = [214, 186, 140];
const VERM = '#c0392b';
// corredores nas fotos (frações da imagem): número do peito
const PESSOAS = {
  largada: { hicks: [0.235, 0.6], lorz: [0.318, 0.63], carvajal: [0.505, 0.64] },
  estrangeiros: { carvajal: [0.285, 0.57] },
  primeiros: { lorz: [0.25, 0.38] },
};
const ponto = (T, img, fx, fy) => [T.ox + fx * img.width * T.s, T.oy + fy * img.height * T.s];
function anel(ctx, x, y, r, a, lt, col = '#fff3e0') { // marcação feita à mão sobre a foto
  if (a <= 0) return;
  const p = easeOutCubic(a);
  ctx.save(); ctx.globalAlpha *= Math.min(1, a * 1.5); ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 10;
  // atenção: o @napi-rs/canvas não desenha elipse com ângulo inicial negativo; o início do traço vai na rotação
  ctx.beginPath(); ctx.ellipse(x, y, r * (1.05 + 0.03 * Math.sin(lt * 4)), r * 1.25, -1.28, 0, Math.min(6.6, 6.6 * p)); ctx.stroke(); ctx.restore();
}
function rotulo(ctx, x, y, s, a, rot = -0.05) { // rótulo de farmácia de época, desenhado (ilustrativo)
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a; ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
  ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 14;
  ctx.fillStyle = '#efe3c4'; ctx.fillRect(-250, -150, 500, 300); ctx.shadowBlur = 0;
  ctx.strokeStyle = '#3a2a18'; ctx.lineWidth = 3; ctx.strokeRect(-235, -135, 470, 270); ctx.lineWidth = 1.2; ctx.strokeRect(-225, -125, 450, 250);
  text(ctx, 'SULPHATE OF', 0, -72, { font: `600 26px ${SERIF}`, color: '#3a2a18', align: 'center', spacing: 6 });
  text(ctx, 'STRYCHNINE', 0, -10, { font: `700 64px ${SERIF}`, color: '#2a1a0c', align: 'center', spacing: 3 });
  ctx.fillStyle = VERM; ctx.fillRect(-170, 22, 340, 62);
  text(ctx, 'POISON', 0, 70, { font: `900 50px ${FONT}`, color: '#fff3e0', align: 'center', spacing: 10 });
  text(ctx, 'ST. LOUIS · 1904', 0, 112, { font: `18px ${MONO}`, color: '#3a2a18', align: 'center', spacing: 5 });
  ctx.restore();
}
function foto(ctx, img, p, { w = 960, cy = 800, rot = -0.012, z0 = 1, z1 = 1.12, f0 = [0.5, 0.5], f1 = [0.5, 0.5], borda = 18 } = {}) {
  ctx.drawImage(TABLE, 0, 0);
  const q = easeInOutCubic(clamp(p)), z = lerp(z0, z1, q), fx = lerp(f0[0], f1[0], q), fy = lerp(f0[1], f1[1], q);
  const h = w * img.height / img.width;
  ctx.save(); ctx.translate(540, cy); ctx.rotate(rot); ctx.scale(z, z); ctx.translate((0.5 - fx) * w * (z - 1) / z * 1.6, (0.5 - fy) * h * (z - 1) / z * 1.6);
  ctx.shadowColor = 'rgba(0,0,0,0.75)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 18; ctx.fillStyle = '#e9dcc0';
  ctx.fillRect(-w / 2 - borda, -h / 2 - borda, w + 2 * borda, h + 2 * borda); ctx.shadowBlur = 0;
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  const m = ctx.getTransform(); ctx.restore();
  return (ufx, ufy) => { const x = -w / 2 + ufx * w, y = -h / 2 + ufy * h; return [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f, z]; };
}
function flashBranco(ctx, t, t0, dur = 0.35, forca = 0.85) { // flash de magnésio das câmeras da época
  const d = t - t0; if (d < 0 || d > dur) return;
  ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = `rgba(255,248,235,${forca * Math.pow(1 - d / dur, 2)})`; ctx.fillRect(0, 0, W, H); ctx.restore();
}
const POEIRA = Array.from({ length: 160 }, (_, i) => { const r = rng(400 + i); return { x: r() * W, y: r() * H, v: 30 + r() * 120, s: 1 + r() * 3.5, ph: r() * 6.28 }; });
function poeira(ctx, lt, a = 1) {
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a * 0.7;
  ctx.drawImage(HAZE, -80 + Math.sin(lt * 0.4) * 60, -40, W + 160, H + 80);
  ctx.globalAlpha = a; ctx.fillStyle = 'rgba(236,214,170,0.55)';
  for (const p of POEIRA) { const x = (p.x + lt * p.v) % (W + 40) - 20, y = p.y + Math.sin(lt * 1.5 + p.ph) * 20; ctx.beginPath(); ctx.arc(x, y, p.s, 0, 6.283); ctx.fill(); }
  ctx.restore();
}
function ondular(ctx, src, amp, freq, lt, { fase = 0, faixa = 12 } = {}) { // calor / alucinação: desloca faixas horizontais
  sctx.save(); sctx.setTransform(1, 0, 0, 1, 0, 0); sctx.clearRect(0, 0, W, H); sctx.drawImage(src, 0, 0); sctx.restore();
  for (let y = 0; y < H; y += faixa) { const dx = amp * Math.sin(y * freq + lt * 5 + fase); ctx.drawImage(scratch, 0, y, W, faixa, dx, y, W, faixa); }
}
// ---- percurso esquemático (fora de escala): 40 km, um ponto oficial de água (milha 12 ≈ km 19)
function percurso(ctx, t, { a = 1, agua = 0, carro = 0, carroPos = -1 } = {}) {
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a;
  const x0 = 200, x1 = 840, y = 980, km = k => lerp(x0, x1, k / 40);
  ctx.strokeStyle = 'rgba(60,40,22,0.9)'; ctx.lineWidth = 10; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
  for (let k = 0; k <= 40; k += 10) {
    ctx.fillStyle = '#3a2a18'; ctx.fillRect(km(k) - 2, y - 26, 4, 52);
    text(ctx, `${k} km`, km(k), y + 70, { font: `22px ${MONO}`, color: '#3a2a18', align: 'center', spacing: 2 });
  }
  text(ctx, 'LARGADA', x0, y - 52, { font: `600 20px ${MONO_M}`, color: '#3a2a18', align: 'center', spacing: 4 });
  text(ctx, 'CHEGADA', x1, y - 52, { font: `600 20px ${MONO_M}`, color: '#3a2a18', align: 'center', spacing: 4 });
  if (agua > 0) { // gota no km 19
    const gx = km(19.3), gy = y - 120 * easeOutBack(agua);
    ctx.save(); ctx.globalAlpha *= clamp(agua * 2); ctx.fillStyle = '#2f6f9f'; ctx.beginPath();
    ctx.moveTo(gx, gy - 46); ctx.bezierCurveTo(gx + 30, gy - 10, gx + 30, gy + 22, gx, gy + 22); ctx.bezierCurveTo(gx - 30, gy + 22, gx - 30, gy - 10, gx, gy - 46); ctx.fill();
    ctx.strokeStyle = '#2f6f9f'; ctx.lineWidth = 3; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(gx, gy + 26); ctx.lineTo(gx, y - 8); ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
    text(ctx, 'ÁGUA', gx, gy - 66, { font: `600 22px ${MONO_M}`, color: '#2f6f9f', align: 'center', spacing: 6, alpha: clamp(agua * 2) });
  }
  if (carro > 0) { // trecho de carona de Lorz: da milha 9 (km 14,5) a mais de 15 km adiante
    const k0 = 14.5, k1 = lerp(k0, 31, easeInOutCubic(carro));
    ctx.strokeStyle = VERM; ctx.lineWidth = 12; ctx.setLineDash([22, 14]); ctx.beginPath(); ctx.moveTo(km(k0), y); ctx.lineTo(km(k1), y); ctx.stroke(); ctx.setLineDash([]);
    const cx = km(k1), cy = y - 40;
    ctx.fillStyle = '#2a1a0c'; rr(ctx, cx - 34, cy - 18, 68, 26, 6); ctx.fill(); ctx.fillRect(cx - 14, cy - 34, 30, 18);
    for (const dx of [-20, 20]) { ctx.beginPath(); ctx.arc(cx + dx, cy + 10, 10, 0, 6.283); ctx.fill(); }
  }
  ctx.restore();
}
function papel(ctx) { ctx.drawImage(TABLE, 0, 0); ctx.save(); ctx.globalAlpha = 0.92; ctx.fillStyle = '#d9c9a6'; ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 50; ctx.fillRect(60, 640, 960, 560); ctx.restore(); }
// ---- os 32 que largaram: 14 terminaram (resultado oficial)
function placar(ctx, t, p, a) {
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha *= a;
  const r = rng(77), sair = new Set(); while (sair.size < 18) sair.add(Math.floor(r() * 32));
  for (let i = 0; i < 32; i++) {
    const cx = 210 + (i % 8) * 94, cy = 760 + Math.floor(i / 8) * 120, fora = sair.has(i), q = fora ? clamp(p * 1.6 - (i % 8) * 0.06) : 0;
    ctx.fillStyle = fora ? `rgba(${lerp(245, 90, q) | 0},${lerp(232, 80, q) | 0},${lerp(205, 70, q) | 0},${1 - 0.6 * q})` : '#f5e8cd';
    ctx.beginPath(); ctx.arc(cx, cy - 26, 13, 0, 6.283); ctx.fill(); rr(ctx, cx - 15, cy - 10, 30, 46, 10); ctx.fill();
    if (q > 0.6) { ctx.strokeStyle = VERM; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(cx - 20, cy - 34); ctx.lineTo(cx + 20, cy + 30); ctx.moveTo(cx + 20, cy - 34); ctx.lineTo(cx - 20, cy + 30); ctx.stroke(); }
  }
  ctx.restore();
}
function zzz(ctx, x, y, lt, a) {
  if (a <= 0) return;
  for (let k = 0; k < 3; k++) {
    const q = ((lt * 0.6 + k / 3) % 1);
    text(ctx, 'z', x + q * 70 + k * 14, y - q * 160, { font: `italic 400 ${54 + k * 18}px ${SERIF_I}`, color: '#fff3e0', alpha: a * Math.sin(Math.PI * q), shadow: 12 });
  }
}
function carimbo(ctx, s, x, y, a, rot = -0.12, size = 64) { // carimbo vermelho
  if (a <= 0) return;
  const p = easeOutBack(clamp(a * 1.4));
  ctx.save(); ctx.globalAlpha *= clamp(a * 2); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(1.6 - 0.6 * p, 1.6 - 0.6 * p);
  ctx.font = `900 ${size}px ${FONT}`; ctx.letterSpacing = '6px'; const w = ctx.measureText(s).width;
  ctx.strokeStyle = VERM; ctx.lineWidth = 7; rr(ctx, -w / 2 - 28, -size * 0.72, w + 56, size * 1.25, 14); ctx.stroke();
  ctx.fillStyle = VERM; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s, 0, 2);
  ctx.restore();
  qcBox(s, x - 300, y - size, x + 300, y + size); // aproximação conservadora para a checagem de zonas seguras
}

// ================================================================ cenas (bg recebe o acabamento; fg são os textos)
const S = {};
// ---- gancho: a largada → o carro → o campeão "envenenado"; "e isso nem foi o mais estranho"; rebobina
S.hook = {
  async bg(ctx, t, lt) {
    const tt = lt <= REW[0] ? lt : lerp(REW[0], 0, easeInOutCubic((lt - REW[0]) / (REW[1] - REW[0])));
    this.tt = tt;
    const c1 = M.carro_hook - 0.15, c2 = M.veneno_hook - 0.25, c3 = L.hook2.start - 0.1;
    if (tt < c1) foto(ctx, IMG.largada_1904, tt / c1, { cy: 800, z0: 1.55, z1: 1.9, f0: [0.45, 0.6], f1: [0.33, 0.6] });
    else if (tt < c2) foto(ctx, IMG.carro_1904, (tt - c1) / (c2 - c1), { w: 940, rot: 0.02, z0: 1.0, z1: 1.12, f0: [0.45, 0.5], f1: [0.5, 0.55] });
    else if (tt < c3) kb(ctx, IMG.hicks_1904, (tt - c2) / (c3 - c2), { x: 0.5, y: 0.3, z: 1.1 }, { x: 0.52, y: 0.26, z: 1.35 });
    else docCard(ctx, IMG.st_louis_republic_1904, (tt - c3) / 2.4, { w: 560, cy: 900, z0: 1.5, z1: 1.7, fy0: 0.14, fy1: 0.16, rot: -0.02 });
    flashBranco(ctx, tt, 0, 0.4, 0.6); flashBranco(ctx, tt, c1); flashBranco(ctx, tt, c2);
  },
  fg(ctx, t, lt) {
    const tt = this.tt || 0, c1 = M.carro_hook - 0.15, c2 = M.veneno_hook - 0.25, c3 = L.hook2.start - 0.1;
    if (tt >= c2 && tt < c3) carimbo(ctx, 'VENENO DE RATO', 540, 1150, sstep(M.veneno_hook, M.veneno_hook + 0.25, tt), -0.1, 70);
    if (tt < c1) tag(ctx, 'ST. LOUIS · 30 DE AGOSTO DE 1904', 330, sstep(0.3, 0.7, tt));
  },
};
// ---- Saint Louis, 1904: a Exposição, o calor e a poeira
S.contexto = {
  async bg(ctx, t, lt) {
    const t1 = M.calor - 0.15, t2 = M.poeira - 0.15, fim = SCN.agua.t0;
    if (t < t1) {
      kb(ctx, IMG.exposicao_1904, (t - SCN.contexto.t0) / (t1 - SCN.contexto.t0), { x: 0.5, y: 0.45, z: 1.0 }, { x: 0.5, y: 0.4, z: 1.18 });
      const g = ctx.createRadialGradient(540, 900, 40, 540, 900, 620); g.addColorStop(0, 'rgba(10,6,2,0.62)'); g.addColorStop(1, 'rgba(10,6,2,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 300, W, 1200);
    }
    else if (t < t2) {
      foto(ctx, IMG.primeira_volta_1904, (t - t1) / (t2 - t1), { cy: 800, rot: -0.015, z0: 1.15, z1: 1.35, f0: [0.4, 0.5], f1: [0.5, 0.5] });
      ondular(ctx, ctx.canvas, 3.5, 0.02, t, { faixa: 8 });
    } else { foto(ctx, IMG.carro_1904, (t - t2) / (fim - t2), { w: 940, rot: 0.02, z0: 1.0, z1: 1.12, f0: [0.4, 0.55], f1: [0.55, 0.55] }); poeira(ctx, t, 0.6 * sstep(t2, t2 + 0.6, t)); }
    flashBranco(ctx, t, t1); flashBranco(ctx, t, t2);
  },
  fg(ctx, t, lt) {
    const t1 = M.calor - 0.15, t2 = M.poeira - 0.15;
    dateCard(ctx, '30 de agosto', 'DE 1904 · OLIMPÍADAS · SAINT LOUIS, EUA', win(t, SCN.contexto.t0 + 0.1, t1 + 0.05, 0.35, 0.2), 880);
    if (t < t1) museum(ctx, 'Exposição Universal de 1904', 'ESTEREOGRAFIA · H. C. WHITE CO. · LIBRARY OF CONGRESS', sstep(SCN.contexto.t0 + 0.4, SCN.contexto.t0 + 0.8, t));
    tag(ctx, 'MAIS DE 30 °C', 470, win(t, t1 + 0.1, t2, 0.25, 0.2));
    tag(ctx, 'ESTRADAS DE TERRA', 530, win(t, Wt('contexto', 13), t2, 0.25, 0.2));
    if (t >= t1) museum(ctx, t < t2 ? 'Primeira volta no estádio, 1904' : 'Carro que acompanhava a prova, 1904', "SPALDING'S OFFICIAL ATHLETIC ALMANAC, 1905", sstep(t1 + 0.2, t1 + 0.6, t));
  },
};
// ---- Sullivan e o único ponto oficial de água
S.agua = {
  async bg(ctx, t, lt) {
    const t1 = Wt('agua', 7) - 0.2;
    if (t < t1) docCard(ctx, IMG.sullivan_1904, (t - SCN.agua.t0) / (t1 - SCN.agua.t0), { w: 640, cy: 880, z0: 1.0, z1: 1.1, fy0: 0.4, fy1: 0.35, rot: 0.01 });
    else { papel(ctx); percurso(ctx, t, { agua: sstep(M.agua, M.agua + 0.5, t) }); }
    flashBranco(ctx, t, SCN.agua.t0 + 0.02, 0.3, 0.5);
  },
  fg(ctx, t, lt) {
    const t1 = Wt('agua', 7) - 0.2;
    if (t < t1) { museum(ctx, 'James E. Sullivan', "DIRETOR DOS JOGOS DE 1904 · SPALDING'S ALMANAC, 1905", sstep(SCN.agua.t0 + 0.3, SCN.agua.t0 + 0.7, t)); tag(ctx, '"DESIDRATAÇÃO PROPOSITAL"', 1280, win(t, Wt('agua', 4), t1, 0.25, 0.15)); }
    else {
      tag(ctx, '40 km · UM SÓ PONTO OFICIAL DE ÁGUA', 470, sstep(t1 + 0.1, t1 + 0.4, t));
      text(ctx, 'ESQUEMA FORA DE ESCALA', 540, 1250, { font: `18px ${MONO}`, color: 'rgba(240,228,205,0.75)', align: 'center', spacing: 4, alpha: sstep(t1 + 0.3, t1 + 0.7, t) });
    }
  },
};
// ---- Fred Lorz: a cãibra, a carona, a chegada em primeiro
S.lorz = {
  async bg(ctx, t, lt) {
    const t0 = SCN.lorz.t0, t1 = M.carona - 0.15, t2 = M.desceu - 0.15, t3 = M.cruzou - 0.15, fim = SCN.lorz2.t0;
    if (t < t1) this.F = foto(ctx, IMG.largada_1904, (t - t0) / (t1 - t0), { cy: 800, z0: 1.5, z1: 1.95, f0: [0.36, 0.6], f1: [0.32, 0.6] });
    else if (t < t2) foto(ctx, IMG.carro_1904, (t - t1) / (t2 - t1), { w: 940, rot: -0.02, z0: 1.0, z1: 1.12, f0: [0.55, 0.5], f1: [0.42, 0.5] });
    else if (t < t3) { papel(ctx); percurso(ctx, t, { carro: clamp((t - t2) / (t3 - t2 - 0.2)) }); }
    else this.F3 = foto(ctx, IMG.primeiros_1904, (t - t3) / (fim - t3), { cy: 800, rot: 0.015, z0: 1.1, z1: 1.35, f0: [0.35, 0.45], f1: [0.28, 0.42] });
    this.fase = t < t1 ? 0 : t < t2 ? 1 : t < t3 ? 2 : 3;
    flashBranco(ctx, t, t1); flashBranco(ctx, t, t3);
  },
  fg(ctx, t, lt) {
    const t1 = M.carona - 0.15, t2 = M.desceu - 0.15;
    if (this.fase === 0 && this.F) {
      const [x, y, z] = this.F(...PESSOAS.largada.lorz);
      anel(ctx, x, y - 22 * z, 46 * z, sstep(M.lorz_nome - 0.1, M.lorz_nome + 0.5, t), t);
      chip(ctx, 'FRED LORZ · Nº 31', 540, 1240, sstep(M.lorz_nome, M.lorz_nome + 0.3, t), { size: 24 });
      museum(ctx, 'Largada da maratona, 1904', "SPALDING'S OFFICIAL ATHLETIC ALMANAC, 1905", sstep(SCN.lorz.t0 + 0.2, SCN.lorz.t0 + 0.6, t));
    }
    if (this.fase === 1) { museum(ctx, 'Carro que acompanhava a prova, 1904', "SPALDING'S OFFICIAL ATHLETIC ALMANAC, 1905", sstep(t1 + 0.2, t1 + 0.5, t)); tag(ctx, 'NA MILHA 9 (km 15), A CARONA', 470, sstep(t1 + 0.1, t1 + 0.4, t)); }
    if (this.fase === 2) { tag(ctx, 'MAIS DE 15 km DE CARONA', 470, sstep(t2 + 0.1, t2 + 0.4, t)); text(ctx, 'ESQUEMA FORA DE ESCALA', 540, 1250, { font: `18px ${MONO}`, color: 'rgba(240,228,205,0.75)', align: 'center', spacing: 4 }); }
    if (this.fase === 3 && this.F3) {
      const [x, y, z] = this.F3(...PESSOAS.primeiros.lorz);
      anel(ctx, x, y - 20 * z, 70 * z, sstep(M.cruzou, M.cruzou + 0.5, t), t);
      museum(ctx, 'Os primeiros a sair do estádio, 1904', "Nº 31: FRED LORZ · SPALDING'S ALMANAC, 1905", sstep(M.cruzou - 0.1, M.cruzou + 0.3, t));
    }
  },
};
// ---- aplaudido... até descobrirem a carona (o jornal do dia seguinte)
S.lorz2 = {
  async bg(ctx, t, lt) {
    const p = clamp((t - SCN.lorz2.t0) / (SCN.hicks.t0 - SCN.lorz2.t0));
    if (t < M.vaia - 0.1) foto(ctx, IMG.primeiros_1904, 0.6 + 0.4 * p, { cy: 800, rot: 0.015, z0: 1.1, z1: 1.35, f0: [0.35, 0.45], f1: [0.28, 0.42] });
    else docCard(ctx, IMG.st_louis_republic_1904, (t - M.vaia) / 3, { w: 560, cy: 860, z0: 1.55, z1: 1.75, fy0: 0.6, fy1: 0.62, rot: -0.02 });
    flashBranco(ctx, t, M.vaia - 0.1, 0.3, 0.7);
  },
  fg(ctx, t, lt) {
    if (t >= M.vaia - 0.1) {
      museum(ctx, 'The St. Louis Republic, 31/08/1904', 'PRIMEIRA PÁGINA · LIBRARY OF CONGRESS (CHRONICLING AMERICA)', sstep(M.vaia, M.vaia + 0.4, t), 260);
      carimbo(ctx, 'DESCLASSIFICADO', 540, 1180, sstep(M.vaia + 0.5, M.vaia + 0.8, t), -0.08, 58);
    } else tag(ctx, 'APLAUDIDO COMO CAMPEÃO', 470, sstep(M.aplauso - 0.1, M.aplauso + 0.3, t));
  },
};
// ---- Thomas Hicks: clara de ovo, conhaque e estricnina; chegou alucinando
S.hicks = {
  async bg(ctx, t, lt) {
    const t0 = SCN.hicks.t0, fim = SCN.carvajal.t0;
    kb(ctx, IMG.hicks_1904, (t - t0) / (fim - t0), { x: 0.5, y: 0.32, z: 1.05 }, { x: 0.52, y: 0.27, z: 1.45 });
    const al = sstep(M.aluc - 0.2, M.aluc + 0.6, t) * (1 - sstep(fim - 0.3, fim, t));
    if (al > 0) { // alucinação: imagem dupla, ondas e cor desviada
      ondular(ctx, ctx.canvas, 30 * al, 0.009, t, { faixa: 8 });
      ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.45 * al;
      ctx.drawImage(ctx.canvas, 34 * Math.sin(t * 2.3), 12 * Math.cos(t * 1.7)); ctx.restore();
      ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.4 * al; ctx.drawImage(ctx.canvas, -26 * Math.sin(t * 1.9), 0); ctx.restore();
      ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = `rgba(120,200,120,${0.35 * al})`; ctx.fillRect(0, 0, W, H); ctx.restore();
    }
    flashBranco(ctx, t, t0 + 0.02, 0.3, 0.6);
  },
  fg(ctx, t, lt) {
    museum(ctx, 'Thomas Hicks', "CAMPEÃO OLÍMPICO DA MARATONA, 1904 · SPALDING'S ALMANAC, 1905", sstep(SCN.hicks.t0 + 0.3, SCN.hicks.t0 + 0.7, t) * (1 - sstep(M.aluc - 0.3, M.aluc, t)));
    const fimI = M.aluc - 0.3;
    chip(ctx, 'CLARA DE OVO', 232, 1300, win(t, M.ovo - 0.05, fimI, 0.2, 0.3), { size: 24 });
    chip(ctx, 'CONHAQUE', 512, 1300, win(t, M.conhaque - 0.05, fimI, 0.2, 0.3), { size: 24 });
    chip(ctx, 'ESTRICNINA', 772, 1300, win(t, M.estricnina - 0.05, fimI, 0.2, 0.3), { size: 24, col: '#ffb4a8', dot: VERM });
    const ra = win(t, Wt('hicks', 16) - 0.1, fimI, 0.25, 0.3);
    rotulo(ctx, 540, 1040, 0.95, ra);
    if (ra > 0) text(ctx, 'RÓTULO ILUSTRATIVO', 540, 1222, { font: `17px ${MONO}`, color: 'rgba(240,228,205,0.8)', align: 'center', spacing: 4, alpha: ra });
    tag(ctx, 'EM DOSE PEQUENA, ERA USADA COMO ESTIMULANTE (E ERA LEGAL)', 470, win(t, Wt('hicks', 19), fimI, 0.25, 0.3), { size: 19 });
  },
};
// ---- Félix Carvajal
S.carvajal = {
  async bg(ctx, t, lt) {
    const t0 = SCN.carvajal.t0, t1 = M.dados - 0.15, t2 = M.calca - 0.15, t3 = M.macas - 0.15, t4 = M.quarto - 0.15, fim = SCN.resto.t0;
    if (t < t1) this.F = foto(ctx, IMG.estrangeiros_1904, (t - t0) / (t1 - t0), { cy: 800, rot: -0.012, z0: 1.4, z1: 1.85, f0: [0.35, 0.5], f1: [0.29, 0.47] });
    else if (t < t2) kb(ctx, IMG.jogo_de_dados, (t - t1) / (t2 - t1), { x: 0.5, y: 0.5, z: 1.25 }, { x: 0.47, y: 0.47, z: 1.45 });
    else if (t < t3) this.F2 = foto(ctx, IMG.largada_1904, (t - t2) / (t3 - t2), { cy: 800, rot: 0.012, z0: 1.7, z1: 2.0, f0: [0.5, 0.66], f1: [0.505, 0.7] });
    else if (t < t4) {
      kb(ctx, IMG.cezanne_macas, (t - t3) / (t4 - t3), { x: 0.3, y: 0.4, z: 1.2 }, { x: 0.26, y: 0.36, z: 1.5 });
      const podre = sstep(M.macas + 0.3, M.macas + 1.2, t);
      ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = `rgba(150,160,90,${0.55 * podre})`; ctx.fillRect(0, 0, W, H); ctx.restore();
      const sono = sstep(M.cochilo - 0.1, M.cochilo + 0.6, t); if (sono > 0) { ctx.fillStyle = `rgba(0,0,0,${0.55 * sono})`; ctx.fillRect(0, 0, W, H); }
    } else docCard(ctx, IMG.resultado_maratona_1904, (t - t4) / (fim - t4), { w: 940, cy: 900, z0: 1.0, z1: 1.08, rot: 0.0 });
    this.fase = t < t1 ? 0 : t < t2 ? 1 : t < t3 ? 2 : t < t4 ? 3 : 4;
    flashBranco(ctx, t, t1, 0.3, 0.5); flashBranco(ctx, t, t2, 0.3, 0.5); flashBranco(ctx, t, t3, 0.3, 0.5); flashBranco(ctx, t, t4);
  },
  fg(ctx, t, lt) {
    if (this.fase === 0 && this.F) {
      const [x, y, z] = this.F(...PESSOAS.estrangeiros.carvajal);
      anel(ctx, x, y - 52 * z, 62 * z, sstep(M.carvajal - 0.1, M.carvajal + 0.5, t), t);
      museum(ctx, 'Corredores estrangeiros, 1904', "Nº 3: FÉLIX CARVAJAL, CUBA · SPALDING'S ALMANAC, 1905", sstep(SCN.carvajal.t0 + 0.2, SCN.carvajal.t0 + 0.6, t));
    }
    if (this.fase === 1) museum(ctx, 'Homens jogando dados, c. 1520', 'ILUSTRATIVO · MESTRE PVL · ART INSTITUTE OF CHICAGO', sstep(M.dados, M.dados + 0.3, t));
    if (this.fase === 2 && this.F2) {
      const [x, y, z] = this.F2(...PESSOAS.largada.carvajal);
      anel(ctx, x, y + 40 * z, 60 * z, sstep(M.calca, M.calca + 0.5, t), t);
      tag(ctx, 'DE CALÇA COMPRIDA E SAPATO', 470, sstep(M.calca, M.calca + 0.3, t));
      museum(ctx, 'Carvajal (nº 3) na largada', "SPALDING'S OFFICIAL ATHLETIC ALMANAC, 1905", sstep(M.calca + 0.1, M.calca + 0.4, t), 1250);
    }
    if (this.fase === 3) {
      museum(ctx, 'A cesta de maçãs, c. 1893', 'ILUSTRATIVO · PAUL CÉZANNE · ART INSTITUTE OF CHICAGO', sstep(M.macas, M.macas + 0.3, t));
      tag(ctx, 'MAÇÃS PODRES DE UM POMAR', 470, win(t, M.macas + 0.2, M.cochilo, 0.25, 0.2));
      zzz(ctx, 600, 900, t, sstep(M.cochilo, M.cochilo + 0.4, t));
      tag(ctx, 'UM COCHILO NO MEIO DA PROVA', 470, sstep(M.cochilo + 0.1, M.cochilo + 0.4, t));
    }
    if (this.fase === 4) {
      carimbo(ctx, '4º LUGAR', 540, 1130, sstep(M.quarto + 0.1, M.quarto + 0.4, t), -0.1, 72);
      museum(ctx, 'Resultado oficial da maratona', "SPALDING'S OFFICIAL ATHLETIC ALMANAC, 1905, P. 167", sstep(M.quarto, M.quarto + 0.3, t));
    }
  },
};
// ---- o cachorro e quem não terminou
S.resto = {
  async bg(ctx, t, lt) {
    const t1 = M.metade - 0.2;
    if (t < t1) { foto(ctx, IMG.primeira_volta_1904, (t - SCN.resto.t0) / (t1 - SCN.resto.t0), { cy: 800, rot: 0.012, z0: 1.15, z1: 1.4, f0: [0.25, 0.5], f1: [0.15, 0.5] }); poeira(ctx, t, 0.3); }
    else { ctx.drawImage(TABLE, 0, 0); }
    flashBranco(ctx, t, t1, 0.3, 0.5);
  },
  fg(ctx, t, lt) {
    const t1 = M.metade - 0.2;
    if (t < t1) {
      museum(ctx, 'Primeira volta no estádio, 1904', "ILUSTRATIVO · SPALDING'S ALMANAC, 1905", sstep(SCN.resto.t0 + 0.2, SCN.resto.t0 + 0.6, t));
      tag(ctx, 'LEN TAU, DA ÁFRICA DO SUL', 470, sstep(Wt('resto', 1), Wt('resto', 1) + 0.3, t));
      tag(ctx, 'CERCA DE 1,6 km FORA DA ROTA, FUGINDO DE CACHORRO', 530, sstep(M.cachorro, M.cachorro + 0.3, t), { size: 19 });
    } else {
      placar(ctx, t, clamp((t - M.metade) / 0.9), sstep(t1, t1 + 0.25, t));
      tag(ctx, 'LARGARAM 32 · TERMINARAM 14', 470, sstep(M.metade + 0.15, M.metade + 0.45, t));
      text(ctx, 'RESULTADO OFICIAL (OLYMPEDIA)', 540, 1290, { font: `18px ${MONO}`, color: 'rgba(240,228,205,0.75)', align: 'center', spacing: 4, alpha: sstep(M.metade + 0.3, M.metade + 0.6, t) });
    }
  },
};
// ---- fecho: Boston, 1905
S.fecho = {
  async bg(ctx, t, lt) {
    const t1 = M.boston - 0.2, fim = SCN.cta.t0;
    if (t < t1) foto(ctx, IMG.primeiros_1904, (t - SCN.fecho.t0) / (t1 - SCN.fecho.t0), { cy: 800, rot: -0.015, z0: 1.25, z1: 1.45, f0: [0.28, 0.42], f1: [0.25, 0.4] });
    else docCard(ctx, IMG.tribune_1905_lorz, (t - t1) / (fim - t1), { w: 900, cy: 860, z0: 1.0, z1: 1.18, fy0: 0.3, fy1: 0.22, rot: 0.015 });
    flashBranco(ctx, t, t1);
  },
  fg(ctx, t, lt) {
    const t1 = M.boston - 0.2;
    if (t < t1) carimbo(ctx, 'BANIDO', 540, 1150, sstep(M.banido, M.banido + 0.3, t), -0.1, 80);
    else {
      museum(ctx, 'New-York Tribune, 20/04/1905', 'LIBRARY OF CONGRESS (CHRONICLING AMERICA)', sstep(t1 + 0.2, t1 + 0.5, t), 260);
      tag(ctx, 'BOSTON, 1905 · 2 h 38 min 25 s', 1305, sstep(t1 + 0.4, t1 + 0.8, t));
    }
  },
};
S.cta = { async bg(ctx, t, lt) { ctaScene(ctx, t, lt); }, fg() {} };

// ---------------------------------------------------------------- composição
const SCENES = [
  { name: 'hook', t0: -1, local0: 0 },
  { name: 'contexto', t0: REW[1] - 0.02, tr: 'cut' },
  { name: 'agua', t0: L.agua.start - 0.3, tr: 'dissolve' },
  { name: 'lorz', t0: L.lorz.start - 0.3, tr: 'dissolve' },
  { name: 'lorz2', t0: L.lorz2.start - 0.25, tr: 'cut' },
  { name: 'hicks', t0: L.hicks.start - 0.3, tr: 'dissolve' },
  { name: 'carvajal', t0: L.carvajal.start - 0.35, tr: 'dissolve' },
  { name: 'resto', t0: L.resto.start - 0.35, tr: 'dissolve' },
  { name: 'fecho', t0: L.fecho.start - 0.15, tr: 'dissolve' },
  { name: 'cta', t0: L.cta.start - 0.45, tr: 'dissolve' },
  { name: 'hook', t0: TL.total - 0.5, local0: TL.total, tr: 'dissolve' },
];
// a cena 'hicks' continua durante 'hicks2' (o rebobinar e a alucinação usam o mesmo retrato)
const SCN = {}; SCENES.forEach(s => { if (!SCN[s.name]) SCN[s.name] = s; });
const TR = { cut: 0, dissolve: 0.45 };
const vignette = (() => { const c = createCanvas(W, H), x = c.getContext('2d'); const g = x.createRadialGradient(W / 2, H * 0.47, H * 0.2, W / 2, H * 0.5, H * 0.75); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.78)'); x.fillStyle = g; x.fillRect(0, 0, W, H); return c; })();
const topVeil = (() => { const c = createCanvas(W, 700), x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, 700); g.addColorStop(0, 'rgba(0,0,0,0.6)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, 700); return c; })();
const botVeil = (() => { const c = createCanvas(W, 860), x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 0, 860); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.75)'); x.fillStyle = g; x.fillRect(0, 0, W, 860); return c; })();
const GRAIN = Array.from({ length: 4 }, (_, k) => { const c = createCanvas(540, 960), x = c.getContext('2d'), im = x.createImageData(540, 960), r = rng(60 + k); for (let q = 0; q < im.data.length; q += 4) { const v = r() * 255; im.data[q] = im.data[q + 1] = im.data[q + 2] = v; im.data[q + 3] = 15; } x.putImageData(im, 0, 0); return c; });
const canvas = createCanvas(W, H), ctx = canvas.getContext('2d');
const bufA = createCanvas(W, H), ctxA = bufA.getContext('2d');
const bufB = createCanvas(W, H), ctxB = bufB.getContext('2d');
const scratch = createCanvas(W, H), sctx = scratch.getContext('2d');
const lt = (sc, t) => t - (sc.local0 !== undefined ? sc.local0 : sc.t0);
async function renderBg(target, sc, t) {
  target.save(); target.setTransform(1, 0, 0, 1, 0, 0); target.globalAlpha = 1; target.globalCompositeOperation = 'source-over';
  target.fillStyle = '#000'; target.fillRect(0, 0, W, H);
  await S[sc.name].bg(target, t, lt(sc, t)); target.restore();
}
function filmLook(i, t, amount = 1) {
  const r = rng(i * 7919 + 13);
  ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = rgba(SEPIA, 0.32 * amount); ctx.fillRect(0, 0, W, H); ctx.restore();
  const fl = 0.035 * noise3(t * 9, 0.3, 0.7); ctx.fillStyle = fl > 0 ? `rgba(255,240,220,${fl})` : `rgba(0,0,0,${-fl})`; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.globalAlpha = amount;
  for (let k = 0; k < 10; k++) { const x = r() * W, y = r() * H, s = 0.8 + r() * r() * 4; ctx.fillStyle = r() < 0.7 ? 'rgba(20,12,6,0.5)' : 'rgba(255,245,225,0.45)'; ctx.beginPath(); ctx.arc(x, y, s, 0, 6.283); ctx.fill(); }
  const sr = rng(Math.floor(t * 2.3) * 31 + 7); if (sr() < 0.55) { const x = sr() * W; ctx.strokeStyle = 'rgba(255,245,225,0.16)'; ctx.lineWidth = 1 + sr(); ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + (sr() - 0.5) * 30, H); ctx.stroke(); }
  ctx.restore();
}
async function frame(i, opts = {}) {
  const t = i / FPS;
  QC.t = t; QC.boxes = [];
  let cur = 0; for (let k = 0; k < SCENES.length; k++) if (t >= SCENES[k].t0) cur = k;
  const sc = SCENES[cur], into = t - sc.t0, trd = TR[sc.tr || 'cut'] || 0, inTr = cur > 0 && into < trd;
  ctx.save(); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const wx = 1.2 * noise3(t * 3, 9.1, 0), wy = 1.2 * noise3(2.2, t * 3, 0); ctx.translate(wx, wy); // balanço de quadro
  if (inTr) {
    const p = easeInOutCubic(into / trd), prev = SCENES[cur - 1];
    await renderBg(ctxA, prev, t); await renderBg(ctxB, sc, t);
    ctx.drawImage(bufA, 0, 0); ctx.globalAlpha = p; ctx.drawImage(bufB, 0, 0); ctx.globalAlpha = 1;
  } else { await renderBg(ctxA, sc, t); ctx.drawImage(bufA, 0, 0); }
  ctx.restore();
  const ra = win(t, REW[0] - 0.05, REW[1] + 0.05, 0.08, 0.1);
  if (ra > 0) {
    sctx.clearRect(0, 0, W, H); sctx.drawImage(canvas, 0, 0);
    const r = rng(Math.floor(t * 60));
    for (let k = 0; k < 8; k++) { const yy = r() * H, hh = 20 + r() * 120, dx = (r() - 0.5) * 90 * ra; ctx.drawImage(scratch, 0, yy, W, hh, dx, yy, W, hh); }
    ctx.save(); ctx.globalAlpha = 0.18 * ra; ctx.fillStyle = '#000'; for (let yy = (t * 400) % 6; yy < H; yy += 6) ctx.fillRect(0, yy, W, 2); ctx.restore();
    text(ctx, '◀◀', 90, 560, { font: `900 72px ${FONT}`, color: '#fff', alpha: ra * (0.6 + 0.4 * Math.sin(t * 20)), stroke: 8 });
  }
  if (sc.name !== 'cta' || inTr) filmLook(i, t, sc.name === 'cta' ? 1 - clamp(into / trd) : 1);
  ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.drawImage(GRAIN[i % 4], 0, 0, W, H); ctx.restore();
  ctx.drawImage(vignette, 0, 0); ctx.drawImage(topVeil, 0, 0); ctx.drawImage(botVeil, 0, H - 860);
  if (inTr) { ctx.save(); ctx.globalAlpha = 1 - clamp(into / trd); S[SCENES[cur - 1].name].fg(ctx, t, lt(SCENES[cur - 1], t)); ctx.restore(); ctx.save(); ctx.globalAlpha = clamp(into / trd); S[sc.name].fg(ctx, t, lt(sc, t)); ctx.restore(); }
  else S[sc.name].fg(ctx, t, lt(sc, t));
  if (!opts.noCaptions) drawCaptions(ctx, t);
}

// ---------------------------------------------------------------- main
(async () => {
  await loadImages();
  const argv = process.argv.slice(2), pi = argv.indexOf('--preview');
  if (argv.includes('--capa')) {
    QC.ativo = false;
    foto(ctx, IMG.largada_1904, 0, { cy: 760, z0: 1.55, z1: 1.55, f0: [0.32, 0.6], f1: [0.32, 0.6] });
    filmLook(3, 1.3);
    ctx.drawImage(vignette, 0, 0);
    const g = ctx.createLinearGradient(0, 980, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.4, 'rgba(0,0,0,0.85)'); g.addColorStop(1, 'rgba(0,0,0,0.96)');
    ctx.fillStyle = g; ctx.fillRect(0, 980, W, H - 980);
    carimbo(ctx, 'FOI DE CARRO', 540, 560, 1, -0.12, 72);
    text(ctx, 'ST. LOUIS, 1904', W / 2, 1180, { font: `26px ${MONO_M}`, color: 'rgba(255,214,170,0.95)', align: 'center', spacing: 10 });
    text(ctx, 'A maratona mais', W / 2, 1300, { font: `italic 400 108px ${SERIF_I}`, color: '#fff3e0', align: 'center', shadow: 30 });
    text(ctx, 'absurda da história', W / 2, 1410, { font: `italic 400 108px ${SERIF_I}`, color: '#fff3e0', align: 'center', shadow: 30 });
    text(ctx, "Largada da maratona olímpica de 1904 · Spalding's Almanac, 1905", W - 60, 1780, { font: `500 18px ${FONT}`, color: 'rgba(240,228,205,0.6)', align: 'right' });
    const out = path.join(ROOT, 'output/capa.png'); fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, canvas.toBuffer('image/png')); console.log(out);
  } else if (argv.includes('--qc')) { // checagem de zonas seguras e textos em todos os quadros (a cada 3)
    const fora = [], textos = new Set();
    for (let i = 0; i < N; i += 3) {
      await frame(i);
      for (const b of QC.boxes) {
        textos.add(b.s);
        const prob = zonaInsegura(b); if (prob) fora.push({ t: +(i / FPS).toFixed(2), texto: b.s, problema: prob, caixa: [b.x0, b.y0, b.x1, b.y1].map(Math.round) });
      }
    }
    fs.writeFileSync(path.join(ROOT, 'build/qc_layout.json'), JSON.stringify({ fora, textos: [...textos].sort() }, null, 1));
    const uniq = {}; for (const f of fora) { const k = f.texto + '|' + f.problema; if (!uniq[k]) uniq[k] = f; }
    console.log(`textos distintos: ${textos.size}; ocorrências fora das zonas seguras: ${fora.length}`);
    for (const f of Object.values(uniq)) console.log('  ', f.t, 's', JSON.stringify(f.texto), '→', f.problema, f.caixa);
    process.exit(fora.length ? 1 : 0);
  } else if (pi >= 0) {
    const dir = path.join(ROOT, 'build/preview'); fs.mkdirSync(dir, { recursive: true });
    for (const s of argv[pi + 1].split(',')) {
      const i = clamp(Math.round(parseFloat(s) * FPS), 0, N - 1); const t0 = Date.now(); await frame(i);
      const out = path.join(dir, `t${(i / FPS).toFixed(2).padStart(6, '0')}.png`);
      fs.writeFileSync(out, canvas.toBuffer('image/png')); console.log(out, (Date.now() - t0) + 'ms');
    }
  } else {
    const out = path.join(ROOT, 'build/video.mp4');
    const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(FPS), '-i', '-',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '23', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
    const tr = Date.now();
    for (let i = 0; i < N; i++) {
      await frame(i);
      if (!ff.stdin.write(Buffer.from(canvas.data()))) await new Promise(r => ff.stdin.once('drain', r));
      if ((i + 1) % 150 === 0) console.log(`  quadro ${i + 1}/${N} (${((Date.now() - tr) / 1000).toFixed(0)}s)`);
    }
    ff.stdin.end();
    ff.on('close', code => { console.log('ffmpeg terminou:', code, out); process.exit(code); });
  }
})();
