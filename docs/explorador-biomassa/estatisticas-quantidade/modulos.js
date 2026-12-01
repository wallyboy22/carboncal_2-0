// Outros módulos no mesmo mockup: Cobertura e Agricultura ganham a opção de ligar o carbono (pílulas Área · Carbono total · t C/ha).
// O carbono vem desligado; o módulo Carbono continua sendo o tema próprio da página (mockup.js).
(() => {
const D = window.DADOS, ANOS = D.anos;
const $ = (id) => document.getElementById(id);
const nf = (x, d = 0) => x.toLocaleString('pt-BR', {minimumFractionDigits: d, maximumFractionDigits: d});
const AG = [['Soja', '#f5b3c8'], ['Cana', '#db7093'], ['Arroz', '#c71585'], ['Algodão', '#ff69b4'], ['Outras lavouras temporárias', '#f54ca9'],
            ['Café', '#d68fe2'], ['Citrus', '#9932cc'], ['Dendê', '#9065d0'], ['Outras lavouras perenes', '#e6ccff']];
const fmtT = (x) => x >= 1e9 ? nf(x / 1e9, 2) + ' Gt C' : x >= 1e6 ? nf(x / 1e6, 1) + ' Mt C' : nf(x / 1e3, 0) + ' mil t C';
const curT = (x) => x >= 1e9 ? nf(x / 1e9, 1) + ' Gt' : x >= 1e6 ? nf(x / 1e6, 0) + ' Mt' : nf(x / 1e3, 0) + ' mil';
// linha = [carbono (t C), área com dado (ha), área da classe (ha)]
const M = {
  area: {nome: 'Área', cor: 'var(--area-m)', v: (r) => r[2], fmt: (x) => x >= 1e6 ? nf(x / 1e6, 1) + ' Mha' : nf(x / 1e3, 0) + ' mil ha', curto: (x) => x >= 1e6 ? nf(x / 1e6, 0) + ' Mha' : nf(x / 1e3, 0) + ' mil', soma: true},
  carb: {nome: 'Carbono total', cor: 'var(--carb-m)', v: (r) => r[0], fmt: fmtT, curto: curT, soma: true},
  dens: {nome: 't C/ha', cor: 'var(--dens-m)', v: (r) => r[1] > 0 ? r[0] / r[1] : 0, fmt: (x) => nf(x, 1) + ' t C/ha', curto: (x) => nf(x, 0), soma: false},
};
const ORDEM = ['area', 'carb', 'dens'];
const MOD = {};
let atual = null, grpSel = null, painel = new Set(['area']);   // carbono desligado por padrão
const cards = {mDonut: null, mSerie: null, mRank: null};

MOD.cobertura = {nome: 'Cobertura', tit: 'Cobertura por classe', stit: 'Série temporal por classe', grupos: D.grupos,
  linhas: (t, i) => D.serie[t][i].map((r) => [r[0], r[1], r[2]]), terr: (t) => !!D.serie[t],
  fonte: 'área da classe (Col. 11, 30 m); carbono da pré-integração alfa v0_2_pre, 30 m.'};
fetch('agricultura_v0_2_pre.json').then((r) => r.json()).then((a) => {
  const ia = ANOS.map((x) => a.anos.indexOf(x));
  MOD.agricultura = {nome: 'Agricultura', tit: 'Uso agrícola por cultura', stit: 'Série temporal por cultura',
    grupos: a.classes.map((c, i) => ({id: 'c' + c, nome: AG[i][0], cor: AG[i][1]})),
    linhas: (t, i) => (a.serie[t] ? a.serie[t][ia[i]] : a.classes.map(() => [0, 0, 0])).map((r) => [r[0], r[1], r[2]]), terr: (t) => !!a.serie[t],
    aviso: 'As lavouras ainda recebem fatores fixos de carbono (temporárias 4,7 t C/ha, cana 9,9, perenes 30). Com o carbono ligado, o t C/ha de cada cultura fica quase constante e o total acompanha a área.',
    fonte: 'área das culturas (Col. 11, 30 m); carbono da pré-integração alfa v0_2_pre (entrega do GT agricultura), 30 m.'};
}).catch(() => {});

const css = `
.mod{--area-m:#a3abaf;--carb-m:#4f7f31;--dens-m:#b7791f;--pil:#eef2ef;--pil-on:#3d7888;--lin:#e3e8e9;--fg2:#5d6b64;--fg3:#8a968f}
.mod h2{font-size:15px;margin:0}.mod .sub{color:var(--muted,#6f777b);font-size:12px;margin:2px 0 8px}
.mod .barra{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:6px 0}
.mod .barra>span{font-size:11px;color:var(--fg3);text-transform:uppercase;letter-spacing:.06em}
.mod .pilulas{display:inline-flex;gap:4px;flex-wrap:wrap}
.mod .pil{font:700 11px inherit;font-family:inherit;border:1px solid transparent;background:var(--pil);color:var(--fg2);border-radius:12px;padding:3px 9px;cursor:pointer;display:inline-flex;align-items:center;gap:5px}
.mod .pil::before{content:"";width:7px;height:7px;border-radius:50%;background:var(--c)}
.mod .pil[aria-pressed="true"]{background:var(--pil-on);color:#fff}.mod .pil[aria-pressed="true"]::before{background:#fff}
.mod .pil.peq{font-size:10px;padding:2px 7px}
.mod .dica{font-size:11px;color:var(--fg3);margin:2px 0 8px}
.mod .aviso{font-size:11px;color:var(--fg2);border:1px dashed var(--lin);border-radius:6px;padding:7px 9px;margin:0 0 10px}
.mod .card{border:1px solid var(--lin);border-radius:8px;padding:10px 12px;margin-bottom:10px;background:#fff}
.mod .card-topo{display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap}
.mod h3{font-size:13px;margin:0}.mod h3 small{display:block;font-weight:400;color:var(--fg2);font-size:11px;margin-top:2px}
.mod svg{display:block;max-width:100%;height:auto}.mod svg text{fill:var(--fg2);font:10px inherit;font-family:inherit}
.mod .lg{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:5px 10px;margin-top:6px}
.mod .lg div{display:grid;grid-template-columns:10px 1fr;gap:6px;cursor:pointer;border-radius:4px;padding:2px}
.mod .lg div.sel{background:#eef5f0}.mod .lg i{width:10px;height:10px;border-radius:50%;margin-top:2px}
.mod .lg b{font-size:11px;display:block}.mod .lg em{font-style:normal;color:var(--fg3);font-size:10.5px;display:block}
.mod .rank{display:grid;gap:6px}.mod .rank .nome{font-size:11px;font-weight:700;color:var(--fg2)}
.mod .rank .bar{display:grid;grid-template-columns:minmax(0,1fr) 110px;align-items:center;gap:8px}
.mod .rank .bar div{height:9px;border-radius:2px;min-width:2px}.mod .rank .bar span{font-size:11px;text-align:right}
.mod .rodape{color:var(--fg3);font-size:10.5px;line-height:1.45}
.tema.mod-t{cursor:pointer}.tema.mod-t .tema-h small{margin-left:4px;font-weight:500;color:#8a968f;font-size:10px}`;
document.head.insertAdjacentHTML('beforeend', `<style>${css}</style>`);

const mod = () => MOD[atual];
const ativos = (id) => cards[id] || painel;
const ordenar = (s) => { const o = ORDEM.filter((k) => s.has(k)); return o.length ? o : ['area']; };
const T = () => $('selTerr').value;
const yi = () => Math.max(0, ANOS.indexOf(+$('ano').value));
const linhas = (t, i) => mod().linhas(t, i);
const tot = (t, i) => linhas(t, i).reduce((a, r) => [a[0] + r[0], a[1] + r[1], a[2] + r[2]], [0, 0, 0]);
const curto = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;

function pilulas(el, ativo, aoMudar, peq) {
  el.innerHTML = '';
  ORDEM.forEach((k) => {
    const b = document.createElement('button'); b.className = 'pil' + (peq ? ' peq' : ''); b.type = 'button';
    b.style.setProperty('--c', M[k].cor); b.textContent = M[k].nome; b.setAttribute('aria-pressed', ativo.has(k));
    b.onclick = () => { const s = new Set(ativo); s.has(k) ? s.delete(k) : s.add(k); if (s.size) aoMudar(s); };
    el.appendChild(b);
  });
}
function arco(cx, cy, r0, r1, a0, a1) {
  const p = (r, a) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
  const g = a1 - a0 > Math.PI ? 1 : 0, [x0, y0] = p(r1, a0), [x1, y1] = p(r1, a1), [x2, y2] = p(r0, a1), [x3, y3] = p(r0, a0);
  return `M${x0},${y0}A${r1},${r1} 0 ${g} 1 ${x1},${y1}L${x2},${y2}A${r0},${r0} 0 ${g} 0 ${x3},${y3}Z`;
}
function donut() {
  const G = mod().grupos, s = ordenar(ativos('mDonut')), r = linhas(T(), yi()), tt = tot(T(), yi());
  $('mdTit').textContent = mod().tit; $('mdSub').textContent = ANOS[yi()] + ' · ' + s.map((k) => M[k].nome).join(' + ');
  let svg = '';
  const aneis = s.filter((k) => M[k].soma);
  if (aneis.length) {
    let b = '';
    aneis.forEach((k, j) => {
      const vals = r.map(M[k].v), soma = vals.reduce((a, x) => a + x, 0) || 1, r1 = 100 - j * 30, r0 = r1 - 25; let a = 0;
      vals.forEach((v, gi) => { const e = a + 2 * Math.PI * v / soma;
        if (v > 0) b += `<path d="${arco(110, 105, r0, r1, a, Math.max(a + 0.002, e - 0.004))}" fill="${G[gi].cor}" opacity="${G[gi].id === grpSel ? 1 : 0.8}"><title>${G[gi].nome}: ${M[k].fmt(v)}</title></path>`;
        a = e; });
      b += `<circle cx="238" cy="${40 + j * 22}" r="5" fill="${M[k].cor}"/><text x="248" y="${44 + j * 22}">${['anel externo', 'anel interno'][j]}: ${M[k].nome}</text>`;
    });
    svg += `<svg viewBox="0 0 400 210" role="img" aria-label="Rosca por classe">${b}</svg>`;
  }
  if (s.includes('dens')) {
    const dv = r.map(M.dens.v), mx = Math.max(...dv, 1), h = 22 * G.length + 30;
    let b = `<text x="0" y="12" font-weight="700">t C/ha por classe</text>`;
    G.forEach((g, gi) => { const y = 24 + gi * 22, l = 200 * dv[gi] / mx;
      b += `<text x="0" y="${y + 11}">${curto(g.nome, 24)}</text><rect x="150" y="${y + 2}" width="${Math.max(1, l)}" height="12" rx="2" fill="${g.cor}"/><text x="${156 + l}" y="${y + 11}">${nf(dv[gi], 1)}</text>`; });
    svg += `<svg viewBox="0 0 400 ${h}" role="img" aria-label="t C/ha por classe">${b}</svg>`;
  }
  $('mdGraf').innerHTML = svg;
  $('mdLeg').innerHTML = G.map((g, gi) => {
    const p = s.map((k) => { const v = M[k].v(r[gi]), base = k === 'area' ? tt[2] : k === 'carb' ? tt[0] : 0;
      return `<em>${M[k].fmt(v)}${base ? ' (' + nf(100 * v / base, 1) + '%)' : ''}</em>`; }).join('');
    return `<div class="${g.id === grpSel ? 'sel' : ''}" data-g="${g.id}" title="Usar no ranking e na série"><i style="background:${g.cor}"></i><span><b>${g.nome}</b>${p}</span></div>`;
  }).join('');
  $('mdLeg').querySelectorAll('div').forEach((d) => d.onclick = () => { grpSel = d.dataset.g; desenhar(); });
}
function serie() {
  const G = mod().grupos, s = ordenar(ativos('mSerie')), gi = Math.max(0, G.findIndex((g) => g.id === grpSel)), t = T(), y = yi();
  $('msTit').textContent = mod().stit; $('msSub').textContent = ANOS.length + ' anos: ' + ANOS[0] + '–' + ANOS.at(-1);
  const W = 400, H = 120, L = 48, R = 8, top = 8, bw = (W - L - R) / ANOS.length;
  let out = '';
  s.forEach((k) => {
    const m = M[k]; let b = `<text x="0" y="10" font-weight="700">${m.nome}</text>`;
    if (m.soma) {
      const tots = ANOS.map((_, i) => linhas(t, i).reduce((a, x) => a + m.v(x), 0)), mx = Math.max(...tots) || 1;
      [0, .5, 1].forEach((f) => { const yy = top + 12 + (H - 30) * (1 - f); b += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" stroke="#e3e8e9"/><text x="${L - 4}" y="${yy + 3}" text-anchor="end">${m.curto(mx * f)}</text>`; });
      ANOS.forEach((a, i) => { let yy = top + 12 + (H - 30);
        linhas(t, i).forEach((x, g) => { const h = (H - 30) * m.v(x) / mx; yy -= h;
          b += `<rect x="${L + i * bw + 2}" y="${yy}" width="${bw - 4}" height="${Math.max(0, h)}" fill="${G[g].cor}" opacity="${i === y ? 1 : .72}"><title>${a} · ${G[g].nome}: ${m.fmt(m.v(x))}</title></rect>`; }); });
    } else {
      const v = ANOS.map((_, i) => { const q = tot(t, i); return q[1] > 0 ? q[0] / q[1] : 0; }), vg = ANOS.map((_, i) => m.v(linhas(t, i)[gi]));
      const mx = Math.max(...v, ...vg, 1) * 1.1, Y = (x) => top + 12 + (H - 30) * (1 - x / mx), X = (i) => L + i * bw + bw / 2;
      [0, .5, 1].forEach((f) => { const yy = Y(mx * f); b += `<line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}" stroke="#e3e8e9"/><text x="${L - 4}" y="${yy + 3}" text-anchor="end">${nf(mx * f, 0)}</text>`; });
      const pl = (arr) => arr.map((x, i) => `${X(i)},${Y(x)}`).join(' ');
      b += `<polyline points="${pl(v)}" fill="none" stroke="var(--dens-m)" stroke-width="2"/><polyline points="${pl(vg)}" fill="none" stroke="${G[gi].cor}" stroke-width="2" stroke-dasharray="4 3"/>`;
      b += `<text x="${W - R}" y="10" text-anchor="end">— território · - - ${curto(G[gi].nome, 20)}</text>`;
    }
    ANOS.forEach((a, i) => { if (i % 2 === 0 || i === ANOS.length - 1) b += `<text x="${L + i * bw + bw / 2}" y="${H + 2}" text-anchor="middle">${a}</text>`; });
    out += `<svg viewBox="0 0 ${W} ${H + 6}" role="img" aria-label="Série de ${m.nome}">${b}</svg>`;
  });
  $('msGraf').innerHTML = out;
}
function ranking() {
  const G = mod().grupos, s = ordenar(ativos('mRank')), gi = Math.max(0, G.findIndex((g) => g.id === grpSel)), y = yi();
  $('mrSub').textContent = G[gi].nome + ' · ' + ANOS[y];
  const bio = D.territorios.filter((t) => t.tipo === 'Bioma' && mod().terr(t.id)), chave = s[0];
  const L = bio.map((t) => ({t, r: linhas(t.id, y)[gi]})).filter((x) => x.r[2] > 0).sort((a, b) => M[chave].v(b.r) - M[chave].v(a.r));
  const mx = Object.fromEntries(s.map((k) => [k, Math.max(...L.map((x) => M[k].v(x.r)), 1e-9)]));
  const cor = (k) => k === 'dens' ? 'var(--dens-m)' : k === 'carb' ? G[gi].cor : 'var(--area-m)';
  $('mrLista').innerHTML = (L.length ? L.map((x, i) => `<div><span class="nome">${i + 1}º ${x.t.nome}</span>` +
    s.map((k) => `<div class="bar"><div style="width:${100 * M[k].v(x.r) / mx[k]}%;background:${cor(k)}"></div><span>${M[k].fmt(M[k].v(x.r))}</span></div>`).join('') + '</div>').join('')
    : '<span class="dica">Sem área desta classe nos biomas neste ano.</span>') + `<span class="dica">Ordenado por ${M[chave].nome}. Clique numa classe da legenda para trocar.</span>`;
}
function desenhar() {
  if (!atual || !mod()) return;
  ['tC', 'tA'].forEach((id) => $(id).classList.remove('ativo'));
  if (!mod().terr(T())) { $('pMod').querySelector('.sub').textContent = 'Este módulo não tem dado para o território escolhido.'; return; }
  const tnome = $('selTerr').options[$('selTerr').selectedIndex].text, tt = tot(T(), yi()), comC = painel.has('carb') || painel.has('dens');
  $('mNome').textContent = mod().nome;
  $('crumb').textContent = `${tnome === 'Brasil' ? 'Brasil' : 'Brasil › ' + tnome} · ${mod().nome}` + (comC ? ' + carbono ligado' : '');
  $('mSub').textContent = `${tnome} · ${ANOS[yi()]} · área ${nf(tt[2] / 1e6, 1)} Mha` + (comC ? ` · carbono ${fmtT(tt[0])} · ${nf(tt[1] > 0 ? tt[0] / tt[1] : 0, 1)} t C/ha` : '');
  $('mAviso').textContent = mod().aviso || ''; $('mAviso').style.display = mod().aviso && comC ? '' : 'none';
  $('mRod').textContent = 'Área = área da classe. Carbono total = Σ carbono dos pixels da classe (Σq). t C/ha = Σq ÷ Σ área com dado. Fonte: ' + mod().fonte;
  pilulas($('mPil'), painel, (s) => { painel = s; for (const k in cards) cards[k] = null; desenhar(); });
  for (const id in cards) pilulas(document.querySelector('#' + id + ' .pilulas'), ativos(id), (s) => { cards[id] = s; desenhar(); }, true);
  donut(); serie(); ranking();
}

// painel do módulo, ao lado do painel do Carbono
const pc = document.querySelector('aside.painel');
pc.insertAdjacentHTML('beforeend', `<div class="mod" id="pMod" hidden>
  <h2 id="mNome"></h2><p class="sub" id="mSub"></p>
  <div class="barra"><span>Mostrar</span><div class="pilulas" id="mPil"></div></div>
  <p class="dica">O carbono vem desligado. Ligue <b>Carbono total</b> ou <b>t C/ha</b> para ver o estoque e a densidade de cada classe deste módulo. As pílulas daqui valem para todos os cards; as de cada card, só para ele.</p>
  <p class="aviso" id="mAviso"></p>
  <article class="card" id="mDonut"><div class="card-topo"><h3><span id="mdTit"></span> <small id="mdSub"></small></h3><div class="pilulas"></div></div><div id="mdGraf"></div><div class="lg" id="mdLeg"></div></article>
  <article class="card" id="mSerie"><div class="card-topo"><h3><span id="msTit"></span> <small id="msSub"></small></h3><div class="pilulas"></div></div><div id="msGraf"></div></article>
  <article class="card" id="mRank"><div class="card-topo"><h3>Ranking dos biomas <small id="mrSub"></small></h3><div class="pilulas"></div></div><div class="rank" id="mrLista"></div></article>
  <p class="rodape" id="mRod"></p></div>`);
fetch('cores_classes.json?v=1').then((r) => r.json()).then((c) => { window.COR_CL = c; }).catch(() => {});
const filhosCarbono = [...pc.children].filter((e) => e.id !== 'pMod');

function trocar(k) {
  atual = k; const ehMod = !!k;
  window.MODO_MOD = k || null;
  if (ehMod) {
    const ag = k === 'agricultura', AGRI = ['9', '20', '35', '39', '40', '41', '46', '47', '48', '62'];
    $('imgMapa').src = (ag ? 'mapa_agricultura_2024.png' : 'mapa_cobertura_2024.png') + '?v=1';
    $('legTit').textContent = ag ? 'Agricultura' : 'Cobertura e uso da terra'; $('legSub').textContent = 'Coleção 11 · 2024';
    const cl = Object.entries(window.COR_CL || {}).filter(([c]) => !ag || AGRI.includes(c));
    Object.assign($('legItens').style, {display: 'grid', gridTemplateColumns: ag ? '1fr' : '1fr 1fr', columnGap: '8px', fontSize: '10.5px'}); $('legItens').closest('.leg').style.maxWidth = ag ? '' : '320px';
    $('legItens').innerHTML = cl.map(([, [n, cor]]) => `<div><i style="background:${cor}"></i>${n}</div>`).join('');
  } else { $('legItens').removeAttribute('style'); $('legItens').closest('.leg').style.maxWidth = ''; if (typeof render === 'function') render(); }
  filhosCarbono.forEach((e) => { e.style.display = ehMod ? 'none' : ''; }); $('pMod').hidden = !ehMod;
  document.querySelectorAll('.tema.mod-t').forEach((t) => t.classList.toggle('ativo', t.dataset.m === k));
  ['tC', 'tA'].forEach((id) => { if (ehMod) $(id).classList.remove('ativo'); });
  if (ehMod) { grpSel = mod().grupos[0].id; for (const c in cards) cards[c] = null; desenhar(); }
}
// temas Cobertura e Agricultura na lateral (o carbono vira uma opção dentro deles)
const cob = [...document.querySelectorAll('.tema')].find((t) => /COBERTURA/.test(t.textContent) && !t.id);
const novo = (m, rot) => `<div class="tema mod-t" data-m="${m}" role="button" tabindex="0"><div class="tema-h">${rot}<small>carbono: ligar no painel</small></div></div>`;
if (cob) cob.remove();
document.querySelector('aside.side .tabs').insertAdjacentHTML('afterend', novo('cobertura', '▦ COBERTURA') + novo('agricultura', '✿ AGRICULTURA'));
document.querySelectorAll('.tema.mod-t').forEach((t) => {
  const ir = () => { if (MOD[t.dataset.m]) trocar(t.dataset.m); };
  t.addEventListener('click', ir); t.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ir(); } });
});
// voltar ao Carbono: qualquer camada do tema Carbono ou Atmosfera
document.querySelectorAll('input[name=cam]').forEach((i) => i.addEventListener('change', () => trocar(null)));
$('tC').addEventListener('click', () => { if (atual) trocar(null); });
$('selTerr').addEventListener('change', desenhar); $('ano').addEventListener('input', desenhar);
window.addEventListener('resize', () => { if (atual) desenhar(); });
})();
