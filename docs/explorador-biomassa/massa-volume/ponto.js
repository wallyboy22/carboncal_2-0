"use strict";
/* ponto.js · inspeção do ponto na aba Massa e volume.
   Clique no mapa → a API da Plataforma MapBiomas devolve, para aquele pixel de 30 m:
     - o carbono acima do solo do mapa integrado (série 2013–2025, t C/ha) · projeto-ybyra-br (Meu MapBiomas)
     - bioma, estado e região                                             · projeto-ybyra-br
     - a classe de cobertura da Coleção 11                                · API pública da Plataforma (tenant mapbiomas)
   e a página inteira (números, desenhos e paisagem 3D) passa a mostrar esse ponto.

   Contrato usado (29/11/2026). Quem mantém as duas pontas somos nós; mudanças aqui acompanham mudanças lá.
     GET {PRJ}/themes/subthemes?page=1&pageSize=200            cabeçalho tenant-id  → descobre a chave da layer vigente
     GET {PRJ}/legends?subthemeKey=…  e  {PRJ}/legends/{id}    cabeçalho tenant-id  → legenda (classes e cores)
     GET {PRJ}/maps/pixel-history?subthemeKey&legendKey&pixelValue[]&latitude&longitude → {history:[{year,pixelValue,rawPixelValue}]}
     GET {PRJ}/territories/point?latitude&longitude             → {territories:[{category:{name}, name}]}
     GET {PRJ}/maps/map?subthemeKey&legendKey&pixelValue[]&year → {url: tiles XYZ do Earth Engine, temporária}
   As chaves têm sufixo aleatório; por isso a página procura a layer pelo começo da chave e nunca a fixa no código. */
(function () {
  const PRJ = "https://prd.plataforma.mapbiomas.org/api/v1/projeto-ybyra-br";
  const TENANT = "ipam-caf86d56";
  const PUB = "https://plataforma.mapbiomas.org/api/v1/brazil";
  const COB = { subtema: "coverage_coverage-30m-droufo", legendaId: "5837836a-c21c-4109-b3ef-5d8eb4ac1dc7" }; // Col. 11 na API pública
  const FOGO = { subtema: "fogo-copia-1h7mac_annual-t5v51p", legenda: "total-burned-2yo2gt" };            // Fogo Col. 5.1, área queimada anual
  const BORDA = { subtema: "degradacao-copia-4bspsc_edge-are-7skmi1", legenda: "edge-area-j2yyny" };     // Degradação: distância da borda
  const BRASIL = [[-33.8, -74], [5.3, -34.7]];
  const $ = (id) => document.getElementById(id);
  const F = (n, d = 3) => new Intl.NumberFormat("pt-BR", { maximumSignificantDigits: d }).format(n);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  if (!$("mapa")) return;

  // ---------- rede ----------
  const cache = new Map();
  async function pedir(url, { prj = true, sinal, tempo = 40000 } = {}) {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), tempo);
    if (sinal) sinal.addEventListener("abort", () => ac.abort());
    try {
      const r = await fetch(url, { headers: prj ? { "tenant-id": TENANT } : {}, signal: ac.signal });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } finally { clearTimeout(t); }
  }
  const qs = (o) => Object.entries(o).flatMap(([k, v]) => (Array.isArray(v) ? v : [v]).map((x) => encodeURIComponent(k) + "=" + encodeURIComponent(x))).join("&");
  const folhas = (items) => items.flatMap((i) => (i.children && i.children.length ? folhas(i.children) : [i]));
  const nomePt = (n) => (typeof n === "string" ? n : (n && (n["pt-BR"] || n["en-US"])) || "");

  // camada de carbono vigente: maior etapa (alfa < beta < final) e maior versão entre as públicas "acima do solo"
  let camadaP = null;
  function camada() {
    if (!camadaP) camadaP = (async () => {
      const subs = (await pedir(PRJ + "/themes/subthemes?page=1&pageSize=200")).subthemes || [];
      const ordem = (k) => { const m = k.match(/(alfa|beta|final)?-?v(\d+)-(\d+)/) || []; return ({ alfa: 1, beta: 2, final: 3 }[m[1]] || 0) * 1e6 + (+m[2] || 0) * 1e3 + (+m[3] || 0); };
      const c = subs.filter((s) => s.key.startsWith("carbono_na_biomassa_") && /acima-do-solo/.test(s.key) && s.visibility === "public" && s.asset && s.asset.years)
        .sort((a, b) => ordem(b.key) - ordem(a.key))[0];
      if (!c) throw new Error("camada de carbono não encontrada");
      const leg = ((await pedir(PRJ + "/legends?" + qs({ page: 1, pageSize: 20, subthemeKey: c.key }))).legends || [])[0];
      const det = (await pedir(PRJ + "/legends/" + leg.id)).legend;
      const itens = folhas(det.items).map((i) => ({ v: i.pixelValue, cor: i.color, nome: nomePt(i.name) }));
      const m = c.key.match(/(alfa|beta|final)-v(\d+)-(\d+)/);
      return { chave: c.key, legenda: det.key, itens, anos: c.asset.years, versao: m ? `${m[1]} v${m[2]}_${m[3]}` : nomePt(c.name) };
    })().catch((e) => { camadaP = null; throw e; });
    return camadaP;
  }
  let coberturaP = null;
  function cobertura() {
    if (!coberturaP) coberturaP = pedir(PUB + "/legends/" + COB.legendaId + "?tenantId=mapbiomas", { prj: false })
      .then((r) => ({ legenda: r.legend.key, itens: folhas(r.legend.items).map((i) => ({ v: i.pixelValue, cor: i.color, nome: nomePt(i.name) })) }))
      .catch((e) => { coberturaP = null; throw e; });
    return coberturaP;
  }

  // ---------- classe + bioma → ecossistema da paisagem 3D ----------
  function ecoDe(classe, bioma) {
    if ([3, 6].includes(classe)) return bioma === "Amazônia" ? "amazonia" : bioma === "Mata Atlântica" || bioma === "Pampa" ? "mata" : bioma === "Caatinga" ? "caatinga" : "cerradao";
    if ([4, 7].includes(classe)) return bioma === "Caatinga" ? "caatinga" : bioma === "Pantanal" ? "pantanal" : "savana";
    if (classe === 9) return "silvi";
    if ([11, 12].includes(classe)) return bioma === "Pantanal" ? "pantanal" : bioma === "Pampa" ? "pampa" : bioma === "Caatinga" ? "caatinga" : "campo";
    if (classe === 15 || classe === 21) return "pastagem";
    if ([39, 40, 41, 46, 47, 48, 62, 20, 35].includes(classe)) return "soja";
    if (classe === 24) return "cidade";
    return "vazio";
  }

  // ---------- mapa ----------
  const map = L.map("mapa", { zoomControl: true, attributionControl: true, worldCopyJump: false }).fitBounds(BRASIL);
  L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 18, attribution: "Imagens © Esri" }).addTo(map);
  let sobre = null, anoCamada = null, marcador = null;
  const urlsCamada = new Map();
  async function mostrarCamada(ano) {
    if (!$("pt-camada").checked) { if (sobre) { map.removeLayer(sobre); sobre = null; } return; }
    try {
      const c = await camada(); ano = ano || c.anos[c.anos.length - 1];
      if (ano === anoCamada && sobre) return;
      if (!urlsCamada.has(ano)) urlsCamada.set(ano, (await pedir(PRJ + "/maps/map?" + qs({ subthemeKey: c.chave, legendKey: c.legenda, pixelValue: c.itens.map((i) => i.v), year: ano }))).url);
      if (sobre) map.removeLayer(sobre);
      sobre = L.tileLayer(urlsCamada.get(ano), { opacity: 0.75, maxZoom: 18, attribution: `Carbono acima do solo, integrado ${c.versao} (MapBiomas)` }).addTo(map);
      anoCamada = ano;
      $("pt-leg").innerHTML = `<span class="pt-leg-tit">t C/ha · ${ano}</span>` + c.itens.map((i) => `<i style="background:${i.cor}" title="${esc(i.nome)}"></i>`).join("") +
        `<span class="pt-leg-ext">0</span><span class="pt-leg-ext">&gt;150</span>`;
    } catch (e) { $("pt-leg").textContent = "A camada do mapa integrado não carregou; o clique no ponto continua funcionando."; }
  }
  $("pt-camada").addEventListener("change", () => mostrarCamada(anoCamada));

  // ---------- inspeção ----------
  let ctl = null, espera = null;
  function inspecionar(lat, lon, anoPedido) {
    clearTimeout(espera);
    espera = setTimeout(() => executar(lat, lon, anoPedido), 300); // segura cliques repetidos
  }
  async function executar(lat, lon, anoPedido) {
    if (ctl) ctl.abort();
    ctl = new AbortController(); const sinal = ctl.signal;
    if (marcador) marcador.setLatLng([lat, lon]); else marcador = L.circleMarker([lat, lon], { radius: 8, color: "#fff", weight: 3, fillColor: "#1a7f37", fillOpacity: 1 }).addTo(map);
    $("pt-status").textContent = `Lendo o pixel em ${F(lat, 6)}, ${F(lon, 6)}… (a plataforma calcula na hora, leva alguns segundos)`;
    $("pt-res").hidden = true;
    const k = lat.toFixed(4) + "," + lon.toFixed(4); // ~11 m: o mesmo pixel de 30 m não é pedido duas vezes
    try {
      if (!cache.has(k)) cache.set(k, (async () => {
        const [c, cob] = await Promise.all([camada(), cobertura().catch(() => null)]);
        const [hc, ter, hcob, hfogo, hborda] = await Promise.all([
          pedir(PRJ + "/maps/pixel-history?" + qs({ subthemeKey: c.chave, legendKey: c.legenda, pixelValue: c.itens.map((i) => i.v), latitude: lat, longitude: lon }), { sinal }).catch((e) => ({ erro: e })),
          pedir(PRJ + "/territories/point?" + qs({ latitude: lat, longitude: lon }), { sinal }).catch(() => null),
          cob ? pedir(PUB + "/maps/pixel-history?" + qs({ tenantId: "mapbiomas", subthemeKey: COB.subtema, legendKey: cob.legenda, pixelValue: cob.itens.map((i) => i.v), latitude: lat, longitude: lon }), { prj: false, sinal }).catch(() => null) : null,
          pedir(PUB + "/maps/pixel-history?" + qs({ tenantId: "mapbiomas", subthemeKey: FOGO.subtema, legendKey: FOGO.legenda, pixelValue: [1], latitude: lat, longitude: lon }), { prj: false, sinal }).catch(() => null),
          pedir(PUB + "/maps/pixel-history?" + qs({ tenantId: "mapbiomas", subthemeKey: BORDA.subtema, legendKey: BORDA.legenda, pixelValue: [1, 2, 3, 4, 5, 6, 7, 8], latitude: lat, longitude: lon }), { prj: false, sinal }).catch(() => null),
        ]);
        return { c, cob, hc, ter, hcob, hfogo, hborda };
      })().catch((e) => { cache.delete(k); throw e; }));
      const r = await cache.get(k);
      if (sinal.aborted) return;
      mostrar(lat, lon, r, anoPedido);
    } catch (e) {
      if (sinal.aborted) return;
      $("pt-status").textContent = "A plataforma não respondeu agora. Tente de novo em instantes.";
    }
  }

  function territorio(ter) {
    const ts = (ter && (ter.territories || ter)) || [], o = {};
    for (const t of Array.isArray(ts) ? ts : []) {
      const cat = nomePt(t.category && t.category.name) || nomePt(t.categoryName) || "", n = nomePt(t.name);
      if (/^bioma/i.test(cat)) o.bioma = n; else if (/^estado/i.test(cat)) o.uf = n; else if (/^regi/i.test(cat)) o.regiao = n; else if (/^munic/i.test(cat)) o.mun = n;
    }
    return o;
  }

  let atualR = null;
  function mostrar(lat, lon, r, anoPedido) {
    atualR = r;
    const T = territorio(r.ter);
    const serie = (r.hc && r.hc.history || []).map((h) => ({ ano: h.year, v: h.rawPixelValue != null ? +h.rawPixelValue : h.pixelValue === 0 ? 0 : null, cls: h.pixelValue })).filter((h) => h.ano).sort((a, b) => a.ano - b.ano);
    const cobH = (r.hcob && r.hcob.history || []);
    const classeEm = (ano) => { const h = cobH.find((x) => x.year === ano) || cobH[cobH.length - 1]; return h ? h.pixelValue : null; };
    const nomeClasse = (c) => { const i = r.cob && r.cob.itens.find((x) => x.v === c); return i ? i.nome : c != null ? "classe " + c : "classe desconhecida"; };
    const validos = serie.filter((h) => h.v != null);
    let ano = anoPedido && validos.some((h) => h.ano === anoPedido) ? anoPedido : validos.length ? validos[validos.length - 1].ano : (r.c.anos || []).slice(-1)[0];
    const pv = validos.find((h) => h.ano === ano);
    const classe = classeEm(ano), eco = ecoDe(classe, T.bioma);
    let dens = pv ? pv.v : null, media = false;
    if (dens == null) { dens = window.MV && window.MV.mediaClasse(T.bioma, classe); media = dens != null; }
    const local = [T.mun, T.uf, T.bioma].filter(Boolean).join(" · ");
    $("pt-status").textContent = "";
    $("pt-res").hidden = false;
    $("pt-local").innerHTML = `<b>${esc(local || "Fora dos limites do Brasil")}</b>${T.regiao ? ` <span>· ${esc(T.regiao)}</span>` : ""}`;
    $("pt-classe").innerHTML = classe != null ? `Cobertura em ${ano}: <b>${esc(nomeClasse(classe))}</b> (Coleção 11)` : "Cobertura: sem resposta da Coleção 11.";
    $("pt-valor").innerHTML = dens != null
      ? `<span class="pt-num">${F(dens)}</span> t C/ha em ${ano}` + (media ? ` <span class="aviso">média da classe: o pixel não respondeu</span>` : "")
      : `<span class="aviso">Sem valor de carbono neste ponto.</span>`;
    desenharSerie(serie, ano, r.c, (a) => mostrar(lat, lon, r, a));
    // saltos: queda forte num ano e volta no seguinte costuma ser troca de fonte ou de classe, não perda real
    const saltos = [];
    for (let i = 1; i < serie.length - 1; i++) {
      const a = serie[i - 1].v;
      if (!(a > 2) || serie[i].v == null || serie[i].v >= a * 0.4 || saltos.includes(serie[i].ano)) continue;
      for (let j = i + 1; j < Math.min(serie.length, i + 4); j++) { // volta em até 3 anos
        if (serie[j].v != null && serie[j].v > a * 0.6) { for (let x = i; x < j; x++) saltos.push(serie[x].ano); break; }
      }
    }
    $("pt-saltos").textContent = saltos.length ? `Atenção: em ${saltos.length > 1 ? saltos.slice(0, -1).join(", ") + " e " + saltos.slice(-1) : saltos[0]} o valor despenca e depois volta. Isso costuma ser troca de fonte ou de classe no mapa integrado, não perda real de vegetação.` : "";
    $("pt-saltos").hidden = !saltos.length;
    const at = atributos(r, cobH, ano);
    $("pt-attrs").innerHTML = textoAtributos(at, classe);
    const base = { lat, lon, ano, dens, densPixel: dens, eco, media, local, bioma: T.bioma, classePixel: classe, classe: nomeClasse(classe), versao: r.c.versao, attrs: at };
    if (dens != null && window.MV) window.MV.aplicarPonto(base);
    mostrarCamada(ano);
    lerArea(base, r);
  }

  // ---------- atributos do pixel: fogo, idade da vegetação secundária, borda ----------
  function atributos(r, cobH, ano) {
    const queimas = (r.hfogo && r.hfogo.history || []).filter((h) => h.pixelValue === 1 && h.year <= ano).map((h) => h.year);
    // idade da secundária: anos seguidos como vegetação nativa até `ano`, depois de algum uso humano
    const H = cobH.filter((h) => h.year <= ano).sort((a, b) => a.year - b.year);
    let idade = null, primaria = false;
    if (H.length && AREA.NATIVA.has(H[H.length - 1].pixelValue)) {
      let i = H.length - 1; while (i > 0 && AREA.NATIVA.has(H[i - 1].pixelValue)) i--;
      if (i > 0 && AREA.HUMANO.has(H[i - 1].pixelValue)) idade = ano - H[i].year + 1; else primaria = i === 0;
    }
    const hb = (r.hborda && r.hborda.history || []).filter((h) => h.rawPixelValue != null && h.year <= ano).sort((a, b) => a.year - b.year).pop();
    return { queimas, ultimaQueima: queimas.length ? queimas[queimas.length - 1] : null, idade, primaria, bordaPixel: hb ? +hb.rawPixelValue : null, anoBorda: hb ? hb.year : null };
  }
  function textoAtributos(a, classe) {
    const l = [];
    if (a.queimas.length) l.push(`🔥 Queimou <b>${a.queimas.length} ${a.queimas.length > 1 ? "vezes" : "vez"}</b> desde 1985; a última em <b>${a.ultimaQueima}</b> (MapBiomas Fogo).`);
    else l.push("🔥 Sem queima registrada neste pixel desde 1985 (MapBiomas Fogo).");
    if (a.idade != null) l.push(`🌱 Vegetação secundária com <b>${a.idade} ${a.idade > 1 ? "anos" : "ano"}</b>: voltou a ser nativa depois de um uso humano.`);
    else if (a.primaria) l.push("🌳 Vegetação nativa desde 1985, sem uso humano registrado.");
    if (a.bordaPixel != null) l.push(`↔️ A <b>${F(a.bordaPixel, 3)} m</b> da borda com uso humano em ${a.anoBorda} (MapBiomas Degradação).`);
    else if (AREA.LENHOSA.has(classe)) l.push("↔️ A mais de 1 km da borda, ou fora da camada de borda.");
    return l.map((t) => `<li>${t}</li>`).join("");
  }

  // ---------- a área em volta ----------
  const urlsCob = new Map();
  async function urlCobertura(ano) {
    const cob = await cobertura();
    if (!urlsCob.has(ano)) urlsCob.set(ano, pedir(PUB + "/maps/map?" + qs({ tenantId: "mapbiomas", region: "brazil", subthemeKey: COB.subtema, legendKey: cob.legenda, pixelValue: cob.itens.map((i) => i.v), year: ano }), { prj: false }).then((x) => x.url).catch((e) => { urlsCob.delete(ano); throw e; }));
    return urlsCob.get(ano);
  }
  async function urlCarbono(ano) {
    const c = await camada();
    if (!urlsCamada.has(ano)) urlsCamada.set(ano, (await pedir(PRJ + "/maps/map?" + qs({ subthemeKey: c.chave, legendKey: c.legenda, pixelValue: c.itens.map((i) => i.v), year: ano }))).url);
    return urlsCamada.get(ano);
  }
  let pedidoArea = 0;
  const cacheArea = new Map();
  async function lerArea(base, r) {
    const est = window.MV_ESTADO || {}, A = est.A || { lx: 100, wz: 100 }, areaKey = est.area || "ha";
    const chave = [base.lat.toFixed(4), base.lon.toFixed(4), base.ano, A.lx, A.wz].join("|");
    const meu = ++pedidoArea;
    $("pt-area").innerHTML = `<p class="sub">Lendo a área em volta (${F(A.lx)} × ${F(A.wz)} m) nos mapas de cobertura e de carbono…</p>`;
    try {
      if (!cacheArea.has(chave)) cacheArea.set(chave, (async () => {
        const [cob, c] = await Promise.all([cobertura(), camada()]);
        const [urlCob, urlC] = await Promise.all([urlCobertura(Math.min(base.ano, 2025)), urlCarbono(base.ano).catch(() => null)]);
        return AREA.ler({ lat: base.lat, lon: base.lon, lx: A.lx, wz: A.wz, urlCob, urlC, palCob: cob.itens, palC: c.itens });
      })().catch((e) => { cacheArea.delete(chave); throw e; }));
      const g = await cacheArea.get(chave);
      if (meu !== pedidoArea) return;
      const R = g.resumo, nomes = new Map((r.cob ? r.cob.itens : []).map((i) => [i.v, i]));
      const comp = R.composicao.filter((x) => x.frac >= 0.005);
      const cor = (v) => (nomes.get(v) || {}).cor || "#999", nome = (v) => (nomes.get(v) || {}).nome || "classe " + v;
      const barra = comp.map((x) => `<i style="flex:${x.frac};background:${cor(x.v)}" title="${esc(nome(x.v))} ${F(x.frac * 100, 2)}%"></i>`).join("");
      const lista = comp.slice(0, 6).map((x) => `<span><i class="sw" style="background:${cor(x.v)}"></i>${esc(nome(x.v))} ${F(x.frac * 100, 2)}%</span>`).join("");
      const B = R.borda;
      $("pt-area").innerHTML = `<p class="pt-area-tit">Na área em volta (${F(R.areaHa, 3)} ha)</p><div class="pt-comp">${barra}</div><div class="legend pt-comp-leg">${lista}</div>` +
        (R.densMedia != null ? `<p class="sub">Carbono pelas faixas do mapa: <b>${F(R.densMedia)} t C/ha</b> em média, ${F(R.tC)} t C no total. O pixel clicado tem ${base.densPixel != null ? F(base.densPixel) : "—"} t C/ha.</p>` : "") +
        (B ? (B.ate300 > 0 ? `<p class="sub">Borda: ${F(B.ate30 * 100, 2)}% da vegetação lenhosa está a até 30 m de uso humano, ${F(B.ate100 * 100, 2)}% a até 100 m e ${F(B.ate300 * 100, 2)}% a até 300 m.</p>` : `<p class="sub">Borda: nenhuma vegetação lenhosa da área está a menos de 300 m de uso humano.</p>`) : "");
      if (window.MV) {
        const usarArea = areaKey !== "pixel" && R.densMedia != null;
        window.MV.aplicarPonto({ ...base, dens: usarArea ? R.densMedia : base.dens != null ? base.dens : R.densMedia, deArea: usarArea, grade: g });
      }
    } catch (e) {
      if (meu !== pedidoArea) return;
      $("pt-area").innerHTML = `<p class="sub">Não deu para ler a área em volta agora; a paisagem usa só o pixel clicado.</p>`;
    }
  }
  // trocar a área (pixel, campo, ha, km²) com um ponto ativo relê a vizinhança
  let areaAnterior = null;
  window.addEventListener("mv:estado", (e) => {
    const d = e.detail, P = window.MV && window.MV.ponto();
    const k = d.A ? d.A.lx + "x" + d.A.wz : "";
    if (areaAnterior !== null && k !== areaAnterior && P && atualR) lerArea({ ...P, dens: P.densPixel }, atualR);
    areaAnterior = k;
  });


  function desenharSerie(serie, ano, c, escolher) {
    const W = 560, H = 120, b = 22, n = serie.length || 1, bw = (W - 10) / n, mx = Math.max(1, ...serie.map((h) => h.v || 0));
    const cor = (cls) => { const i = c.itens.find((x) => x.v === cls); return i ? i.cor : "#999"; };
    $("pt-serie").innerHTML = serie.map((h, i) => {
      const hh = h.v != null ? Math.max(2, ((H - b - 14) * h.v) / mx) : 0, x = 5 + i * bw;
      return `<g class="pt-barra${h.ano === ano ? " sel" : ""}" data-ano="${h.ano}" tabindex="0" role="button" aria-label="${h.ano}: ${h.v != null ? F(h.v) + " t C/ha" : "sem dado"}">` +
        `<rect x="${x + 2}" y="0" width="${bw - 4}" height="${H - b + 4}" class="pt-alvo"/>` +
        `<rect x="${x + 3}" y="${H - b - hh}" width="${bw - 6}" height="${hh}" rx="2" fill="${cor(h.cls)}"/>` +
        `<text x="${x + bw / 2}" y="${H - 6}" text-anchor="middle" class="pt-ano">${String(h.ano).slice(2)}</text>` +
        (h.ano === ano && h.v != null ? `<text x="${x + bw / 2}" y="${H - b - hh - 4}" text-anchor="middle" class="pt-rot">${F(h.v)}</text>` : "") + `</g>`;
    }).join("");
    $("pt-serie").querySelectorAll(".pt-barra").forEach((g) => {
      const ir = () => escolher(+g.dataset.ano);
      g.addEventListener("click", ir); g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ir(); } });
    });
  }

  // ---------- entradas ----------
  map.on("click", (e) => inspecionar(e.latlng.lat, e.latlng.lng));
  $("pt-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const m = $("pt-coord").value.replace(/;/g, " ").match(/(-?\d+(?:[.,]\d+)?)[\s,]+(-?\d+(?:[.,]\d+)?)/);
    if (!m) { $("pt-status").textContent = "Escreva latitude e longitude, por exemplo: -15.6, -47.7"; return; }
    const lat = +m[1].replace(",", "."), lon = +m[2].replace(",", ".");
    if (Math.abs(lat) > 90 || Math.abs(lon) > 180) { $("pt-status").textContent = "Coordenada fora do intervalo."; return; }
    map.setView([lat, lon], Math.max(map.getZoom(), 12)); inspecionar(lat, lon);
  });
  $("pt-gps").addEventListener("click", () => {
    if (!navigator.geolocation) { $("pt-status").textContent = "Este navegador não informa a localização."; return; }
    $("pt-status").textContent = "Pedindo sua localização ao navegador…";
    navigator.geolocation.getCurrentPosition((p) => { map.setView([p.coords.latitude, p.coords.longitude], 14); inspecionar(p.coords.latitude, p.coords.longitude); },
      () => { $("pt-status").textContent = "Localização não autorizada. Clique no mapa ou escreva a coordenada."; }, { timeout: 15000 });
  });
  document.querySelectorAll("[data-pt]").forEach((b) => b.addEventListener("click", () => {
    const [lat, lon] = b.dataset.pt.split(",").map(Number); map.setView([lat, lon], 13); inspecionar(lat, lon);
  }));
  window.addEventListener("mb:tema", () => map.invalidateSize());

  // ponto vindo da URL (?lat=…&lon=…&ano=…)
  const ini = window.MV_INICIO || {}, la = ini.lat, lo = ini.lon;
  if (Number.isFinite(la) && Number.isFinite(lo)) { map.setView([la, lo], 13); executar(la, lo, ini.ano); }
  mostrarCamada();
})();
