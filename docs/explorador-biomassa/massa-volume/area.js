"use strict";
/* area.js · lê a área em volta de um ponto a partir dos blocos de imagem (tiles XYZ do Earth Engine) que a
   plataforma MapBiomas já serve para desenhar o mapa: cobertura da Col. 11 e carbono do mapa integrado.
   Cada cor volta a ser classe (cobertura) ou faixa de t C/ha (carbono) pela cor mais próxima da legenda.
   Resultado: grade de células de 10 m com classe, carbono (meio da faixa) e distância até a borda.
   Os blocos vêm em JPEG; a cor mais próxima absorve a compressão. Sem consulta por pixel. */

// meio de cada faixa da legenda do carbono (t C/ha), na ordem dos valores 0…12
const MEIO_FAIXA = [0, 0.125, 0.375, 0.625, 0.875, 1.5, 3.5, 7.5, 17.5, 37.5, 75, 125, 175];
// vegetação nativa lenhosa (onde existe borda), nativa em geral e uso humano (Col. 11)
const LENHOSA = new Set([3, 4, 5, 6, 49]);
const NATIVA = new Set([3, 4, 5, 6, 49, 11, 12, 32, 29, 50, 13, 77, 84, 7]);
const HUMANO = new Set([15, 9, 21, 24, 39, 20, 40, 62, 41, 46, 47, 35, 48, 25, 30, 75, 31, 36, 18, 19, 14]);

const hexRgb = (h) => { const n = parseInt(String(h).replace("#", ""), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

// paleta = [{v, cor}] → função (r,g,b) → v | null
function classificador(paleta, limite = 60) {
  const P = paleta.map((p) => ({ v: p.v, c: hexRgb(p.cor) })), lim2 = limite * limite;
  const memo = new Map();
  return (r, g, b) => {
    const k = (r << 16) | (g << 8) | b;
    if (memo.has(k)) return memo.get(k);
    let best = null, bd = Infinity;
    for (const p of P) { const d = (p.c[0] - r) ** 2 + (p.c[1] - g) ** 2 + (p.c[2] - b) ** 2; if (d < bd) { bd = d; best = p.v; } }
    const v = bd <= lim2 ? best : null;
    memo.set(k, v);
    return v;
  };
}

// distância (m) de cada célula até a célula de uso humano mais próxima (BFS em 8 vizinhos; diagonal = √2)
function distanciaBorda(cls, nx, nz, cel) {
  const D = new Float32Array(nx * nz).fill(Infinity), fila = [];
  for (let i = 0; i < cls.length; i++) if (HUMANO.has(cls[i])) { D[i] = 0; fila.push(i); }
  // Dijkstra simples com fila por camadas é suficiente para grades pequenas (≤ 160 × 160)
  for (let h = 0; h < fila.length; h++) {
    const i = fila[h], x = i % nx, z = (i / nx) | 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      const X = x + dx, Z = z + dz;
      if (X < 0 || Z < 0 || X >= nx || Z >= nz) continue;
      const j = Z * nx + X, d = D[i] + cel * (dx && dz ? Math.SQRT2 : 1);
      if (d < D[j] - 1e-6) { D[j] = d; fila.push(j); }
    }
  }
  return D;
}

// resumo da parte interna da grade: composição, carbono total e borda
function resumir(g) {
  const { cls, cmid, borda, cel } = g, a = (cel * cel) / 1e4, comp = new Map();
  let tC = 0, nC = 0, lenh = 0, b30 = 0, b100 = 0, b300 = 0, val = 0;
  for (let i = 0; i < cls.length; i++) {
    if (cls[i] != null) { comp.set(cls[i], (comp.get(cls[i]) || 0) + 1); val++; }
    if (cmid[i] != null) { tC += cmid[i] * a; nC++; }
    if (LENHOSA.has(cls[i])) { lenh++; if (borda[i] <= 30) b30++; if (borda[i] <= 100) b100++; if (borda[i] <= 300) b300++; }
  }
  const areaHa = cls.length * a;
  return {
    areaHa, tC, densMedia: nC ? tC / (nC * a) : null, cobertura: val / cls.length,
    composicao: [...comp.entries()].map(([v, n]) => ({ v, frac: n / val, ha: n * a })).sort((x, y) => y.frac - x.frac),
    borda: lenh ? { lenhosaHa: lenh * a, ate30: b30 / lenh, ate100: b100 / lenh, ate300: b300 / lenh } : null,
  };
}

// ---------- parte do navegador: mosaico de blocos e amostragem ----------
const lon2x = (lon, z) => ((lon + 180) / 360) * 2 ** z;
const lat2y = (lat, z) => { const r = (lat * Math.PI) / 180; return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z; };

function carregarImagem(url, ms = 30000) {
  return new Promise((ok) => {
    const im = new Image(); let feito = false;
    const fim = (v) => { if (!feito) { feito = true; ok(v); } };
    im.crossOrigin = "anonymous"; im.onload = () => fim(im); im.onerror = () => fim(null);
    setTimeout(() => fim(null), ms); im.src = url;
  });
}

// lê um mosaico de blocos que cobre a caixa e devolve amostrador (lat, lon) → [r,g,b] | null
async function mosaico(urlModelo, oeste, sul, leste, norte, z) {
  const x0 = Math.floor(lon2x(oeste, z)), x1 = Math.floor(lon2x(leste, z)), y0 = Math.floor(lat2y(norte, z)), y1 = Math.floor(lat2y(sul, z));
  const nx = x1 - x0 + 1, ny = y1 - y0 + 1;
  if (nx * ny > 16) throw new Error("área grande demais para ler de uma vez");
  const cv = document.createElement("canvas"); cv.width = nx * 256; cv.height = ny * 256;
  const ctx = cv.getContext("2d", { willReadFrequently: true });
  let algum = false;
  await Promise.all([...Array(nx * ny).keys()].map(async (k) => {
    const tx = x0 + (k % nx), ty = y0 + ((k / nx) | 0);
    const im = await carregarImagem(urlModelo.replace("{z}", z).replace("{x}", tx).replace("{y}", ty));
    if (im) { ctx.drawImage(im, (tx - x0) * 256, (ty - y0) * 256); algum = true; }
  }));
  if (!algum) throw new Error("blocos não carregaram");
  const dados = ctx.getImageData(0, 0, cv.width, cv.height).data;
  return (lat, lon) => {
    const px = Math.floor((lon2x(lon, z) - x0) * 256), py = Math.floor((lat2y(lat, z) - y0) * 256);
    if (px < 0 || py < 0 || px >= cv.width || py >= cv.height) return null;
    const i = (py * cv.width + px) * 4;
    return dados[i + 3] < 128 ? null : [dados[i], dados[i + 1], dados[i + 2]];
  };
}

/* ler({lat, lon, lx, wz, urlCob, urlC, palCob, palC})
   lx, wz: tamanho da área (m). Lê também uma margem de até 300 m, para a borda não ser cortada. */
async function ler(o) {
  const cel = 10, M = Math.min(300, Math.max(60, Math.max(o.lx, o.wz) * 0.6));
  const mLat = 111320, mLon = 111320 * Math.cos((o.lat * Math.PI) / 180);
  const Lx = o.lx + 2 * M, Lz = o.wz + 2 * M, nx = Math.round(Lx / cel), nz = Math.round(Lz / cel);
  const oeste = o.lon - Lx / 2 / mLon, leste = o.lon + Lx / 2 / mLon, norte = o.lat + Lz / 2 / mLat, sul = o.lat - Lz / 2 / mLat;
  const z = Math.max(o.lx, o.wz) > 300 ? 14 : 15; // ~9 m e ~4,6 m por pixel de bloco
  const [amCob, amC] = await Promise.all([mosaico(o.urlCob, oeste, sul, leste, norte, z), o.urlC ? mosaico(o.urlC, oeste, sul, leste, norte, z).catch(() => null) : null]);
  const kCob = classificador(o.palCob, 70), kC = classificador(o.palC, 60);
  const clsE = new Array(nx * nz), cE = new Array(nx * nz);
  for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
    const lat = norte - ((iz + 0.5) * cel) / mLat, lon = oeste + ((ix + 0.5) * cel) / mLon, i = iz * nx + ix;
    const a = amCob(lat, lon); clsE[i] = a ? kCob(a[0], a[1], a[2]) : null;
    const b = amC && amC(lat, lon); const f = b ? kC(b[0], b[1], b[2]) : null; cE[i] = f == null ? null : MEIO_FAIXA[f];
  }
  const bordaE = distanciaBorda(clsE, nx, nz, cel);
  // recorta a parte interna (a área escolhida); linha 0 = norte
  const mx = Math.round(M / cel), ix0 = mx, iz0 = mx, inx = Math.round(o.lx / cel), inz = Math.round(o.wz / cel);
  const cls = [], cmid = [], borda = [];
  for (let iz = 0; iz < inz; iz++) for (let ix = 0; ix < inx; ix++) { const i = (iz0 + iz) * nx + ix0 + ix; cls.push(clsE[i]); cmid.push(cE[i]); borda.push(bordaE[i]); }
  const g = { cel, nx: inx, nz: inz, cls, cmid, borda, lx: o.lx, wz: o.wz, temCarbono: !!amC };
  return { ...g, resumo: resumir(g) };
}

const AREA = { MEIO_FAIXA, LENHOSA, NATIVA, HUMANO, classificador, distanciaBorda, resumir, ler };
if (typeof module !== "undefined" && module.exports) module.exports = AREA;
if (typeof window !== "undefined") window.AREA = AREA;
