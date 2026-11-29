/* paisagem.js · cena 3D da aba Massa e volume. Escuta o evento "mv:estado" do app.js e monta a paisagem do lugar
   escolhido com a biblioteca flora.js. Ilustrativa: número e tamanho das plantas são típicos do ecossistema, não
   medidos naquele lugar. Os objetos de comparação (carros, vacas, ônibus…) aparecem estacionados ao lado, na
   quantidade que pesa o mesmo que a biomassa seca da área. */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { ESPECIES, moldes, instanciar, rng } from "./flora.js";

const caixa = document.getElementById("cena"), msg = document.getElementById("cena-msg");
const MAX_LOTE = 300;

// ---------- ecossistemas: plantas por hectare (valores indicativos) ----------
// [espécie, n por ha, opções] ; esc = fator de escala; cor/copa = cores
const PALHA = { cor: 0xc9b26a, cor2: 0xb89d55 }, VERDE = { cor: 0x8fae4a, cor2: 0x7a9a3e }, PAMPA = { cor: 0x7aa64e, cor2: 0x5e8a3e, esc: 0.7 };
const ECOS = {
  amazonia: { nome: "floresta amazônica de terra firme", solo: 0x4a3b2b, itens: [["amazonica", 70], ["arvoreta", 220], ["acai", 35], ["arbusto", 180, { copa: [0x2f5d2a, 0x3a6a2e] }]], fauna: [["onca", 1], ["anta", 1]] },
  mata: { nome: "floresta da Mata Atlântica", solo: 0x4d3d2c, itens: [["mata", 70], ["arvoreta", 160, { copa: [0x4d8a3c, 0x3e7b3a] }], ["embauba", 14], ["acai", 25], ["arbusto", 150]], fauna: [["capivara", 2]] },
  silvi: { nome: "plantio de eucalipto (espaçamento 3 × 2 m)", solo: 0x8a6a4a, linhas: { esp: "eucalipto", dx: 3, dz: 2 }, itens: [["capim", 300, VERDE]], fauna: [] },
  cerradao: { nome: "cerradão, a floresta do Cerrado", solo: 0x8e4f2e, itens: [["tortuosa", 260, { esc: 1.6 }], ["arvoreta", 60, { copa: [0x6f8a3a, 0x5f7d34] }], ["ipe", 8, { esc: 1.3 }], ["arbusto", 200, { copa: [0x6f8a3a, 0x7a9440] }], ["capim", 500, PALHA]], fauna: [["tamandua", 1]] },
  savana: { nome: "cerrado típico, a savana", solo: 0xb3a05e, itens: [["tortuosa", 220], ["ipe", 12], ["arbusto", 250, { copa: [0x7a9440, 0x6f8a3a] }], ["capim", 2200, PALHA], ["cupinzeiro", 6]], fauna: [["tamandua", 1], ["ema", 2]] },
  caatinga: { nome: "Caatinga na estação seca", solo: 0xbfae8e, itens: [["caatinga", 380], ["tortuosa", 40, { copa: [0x8f9a6a, 0x9aa070] }], ["mandacaru", 30], ["rocha", 40], ["capim", 300, { cor: 0xbfae86, cor2: 0xa99a76 }]], fauna: [] },
  soja: { nome: "lavoura de soja (linhas a cada 0,5 m)", solo: 0x8a5a38, soja: true, itens: [], fauna: [] },
  pantanal: { nome: "campo alagável do Pantanal", solo: 0x7f9a4a, agua: true, itens: [["capim", 2200, { cor: 0x88a84a, cor2: 0x6f9a3e }], ["buriti", 10]], fauna: [["tuiuiu", 4], ["jacare", 3, { agua: true }], ["capivara", 6]] },
  pastagem: { nome: "pastagem plantada", solo: 0x93a24e, itens: [["capim", 2600, VERDE], ["tortuosa", 3, { esc: 1.4 }], ["cupinzeiro", 10]], fauna: [["nelore", 2]] },
  pampa: { nome: "campo nativo do Pampa", solo: 0x6f8f45, itens: [["capim", 2800, PAMPA], ["rocha", 6], ["arvoreta", 8, { capao: true }]], fauna: [["ema", 2]] },
};
const ecoPorDensidade = (d) => (d >= 90 ? "amazonia" : d >= 45 ? "mata" : d >= 18 ? "cerradao" : d >= 6 ? "savana" : d >= 2 ? "caatinga" : d >= 0.6 ? "pastagem" : "pampa");

// ---------- cena ----------
let renderer, scene, camera, controls, sol, mundo, pedido = false, ultimo = null, camModo = "iso", ext = 60;
const cacheMoldes = new Map();
const molde = (id, o) => { const k = id + JSON.stringify(o || {}); if (!cacheMoldes.has(k)) cacheMoldes.set(k, moldes(THREE, id, id === "capim" || id === "soja" ? 3 : 4, 11, o)); return cacheMoldes.get(k); };
const escuro = () => document.documentElement.dataset.theme === "dark";

function iniciar() {
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  } catch (e) { msg.textContent = "Seu navegador não abriu o 3D (WebGL). Os desenhos abaixo continuam valendo."; return false; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  caixa.appendChild(renderer.domElement);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(45, 1, 0.1, 5000);
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxPolarAngle = Math.PI / 2 - 0.02; controls.minDistance = 2;
  controls.addEventListener("change", pedir);
  scene.add(new THREE.HemisphereLight(0xeaf2ff, 0x5a4a35, 0.9));
  sol = new THREE.DirectionalLight(0xfff1d6, 2.2); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.04;
  scene.add(sol, sol.target);
  aplicarTema();
  new ResizeObserver(redimensionar).observe(caixa);
  redimensionar();
  msg.remove();
  return true;
}
function aplicarTema() {
  const c = new THREE.Color(escuro() ? 0x2a3440 : 0xcfe2ec);
  scene.background = c; scene.fog = new THREE.Fog(c, ext * 2.2, ext * 6);
  pedir();
}
function redimensionar() {
  const w = caixa.clientWidth, h = caixa.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); pedir();
}
function pedir() { if (!pedido) { pedido = true; requestAnimationFrame(quadro); } }
function quadro() { pedido = false; if (controls.update()) pedir(); renderer.render(scene, camera); }

// distribui n pontos num retângulo lx × wz centrado, com grade tremida
function espalhar(n, lx, wz, r, filtro) {
  const out = [], cel = Math.sqrt((lx * wz) / Math.max(n, 1)), nx = Math.max(1, Math.round(lx / cel)), nz = Math.max(1, Math.ceil(n / nx));
  for (let i = 0; i < n; i++) {
    const cx = i % nx, cz = Math.floor(i / nx);
    const p = { x: -lx / 2 + (cx + r()) * (lx / nx), z: -wz / 2 + (cz + r()) * (wz / nz), rot: r() * 6.28 };
    if (!filtro || filtro(p)) out.push(p);
  }
  return out;
}

function montar(est) {
  if (mundo) { mundo.traverse((o) => { if (o.isInstancedMesh) o.dispose(); }); scene.remove(mundo); }
  mundo = new THREE.Group(); scene.add(mundo);
  const r = rng(29);
  const ecoId = est.lugar && ECOS[est.lugar] ? est.lugar : ecoPorDensidade(est.dens), eco = ECOS[ecoId];
  const km = est.area === "km2", lx = km ? 100 : est.A.lx, wz = km ? 100 : est.A.wz, ha = (lx * wz) / 1e4;
  const legenda = new Set();

  // chão: entorno neutro e a área com a cor do solo do ecossistema
  const entorno = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ color: escuro() ? 0x3b4034 : 0xb9b59c, roughness: 1 }));
  entorno.rotation.x = -Math.PI / 2; entorno.position.y = -0.05; entorno.receiveShadow = true; mundo.add(entorno);
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(lx, wz), new THREE.MeshStandardMaterial({ color: eco.solo, roughness: 1 }));
  chao.rotation.x = -Math.PI / 2; chao.receiveShadow = true; mundo.add(chao);
  const borda = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(lx, 0.01, wz)), new THREE.LineDashedMaterial({ color: 0xf5f0e6, dashSize: 2, gapSize: 1.2 }));
  borda.computeLineDistances(); borda.position.y = 0.06; mundo.add(borda);

  // água (Pantanal)
  const lagoas = [];
  if (eco.agua) {
    for (let i = 0; i < 3; i++) lagoas.push({ x: (r() - 0.5) * lx * 0.6, z: (r() - 0.5) * wz * 0.6, rr: Math.min(lx, wz) * (0.08 + r() * 0.08) });
    for (const l of lagoas) { const m = new THREE.Mesh(new THREE.CircleGeometry(l.rr, 24), new THREE.MeshStandardMaterial({ color: 0x3f7fa6, roughness: 0.25, metalness: 0.1 })); m.rotation.x = -Math.PI / 2; m.position.set(l.x, 0.03, l.z); mundo.add(m); }
    legenda.add("Água");
  }
  const naAgua = (p) => lagoas.some((l) => Math.hypot(p.x - l.x, p.z - l.z) < l.rr);

  const por = (id, ps, o) => { if (!ps.length) return; mundo.add(instanciar(THREE, molde(id, o && (o.copa || o.cor) ? { copa: o.copa, cor: o.cor, cor2: o.cor2 } : undefined), ps.map((p) => ({ ...p, esc: (o && o.esc || 1) * (0.85 + r() * 0.3) })), id !== "capim")); legenda.add(ESPECIES[id].nome); };

  if (eco.linhas) { // plantio em linhas
    const ps = []; for (let x = -lx / 2 + eco.linhas.dx / 2; x < lx / 2; x += eco.linhas.dx) for (let z = -wz / 2 + eco.linhas.dz / 2; z < wz / 2; z += eco.linhas.dz) ps.push({ x: x + (r() - 0.5) * 0.3, z: z + (r() - 0.5) * 0.3, rot: r() * 6.28 });
    por(eco.linhas.esp, ps);
  }
  if (eco.soja) { // linhas de soja a cada 0,5 m, trechos de 2 m
    const ps = []; for (let z = -wz / 2 + 0.25; z < wz / 2; z += 0.5) for (let x = -lx / 2 + 1; x < lx / 2; x += 2) ps.push({ x, z, rot: (r() - 0.5) * 0.1 });
    por("soja", ps);
  }
  for (const [id, n, o] of eco.itens) {
    const qtd = Math.max(id === "capim" ? 0 : 1, Math.round(n * ha));
    let ps;
    if (o && o.capao) { const c = { x: lx * 0.25, z: -wz * 0.2 }; ps = espalhar(qtd, Math.min(14, lx * 0.4), Math.min(14, wz * 0.4), r).map((p) => ({ ...p, x: p.x + c.x, z: p.z + c.z })); }
    else ps = espalhar(qtd, lx, wz, r, (p) => !naAgua(p));
    por(id, ps, o);
  }
  for (const [id, n, o] of eco.fauna) {
    if (ha < 0.3 && n < 2) continue;
    let ps = espalhar(Math.max(1, Math.round(n * Math.max(ha, 0.5))), lx * 0.7, wz * 0.7, r, (p) => (o && o.agua ? true : !naAgua(p)));
    if (o && o.agua && lagoas.length) ps = ps.map((p, i) => { const l = lagoas[i % lagoas.length], a = r() * 6.28; return { x: l.x + Math.cos(a) * l.rr * 1.05, z: l.z + Math.sin(a) * l.rr * 1.05, rot: a + 1.57 }; });
    por(id, ps);
  }

  // objetos de comparação estacionados ao lado
  let nota = "";
  const nArea = km ? est.n / 100 : est.n;
  let lote = { x0: 0, x1: 0, z1: wz / 2 };
  if (est.m3d && nArea > 0) {
    const esp = ESPECIES[est.m3d], mostrar = Math.max(1, Math.min(MAX_LOTE, Math.round(nArea)));
    const dim = { pessoa: [0.9, 0.9], moto: [2.4, 1.2], carro: [5, 2.6], onibus: [13, 3.6], cegonha: [24, 3.8], nelore: [2.8, 1.4], onca: [2.3, 1], capivara: [1.5, 0.9] }[est.m3d] || [3, 2];
    const porFila = Math.max(1, Math.floor(Math.max(lx, 40) / dim[0])), cols = Math.min(porFila, mostrar), x0 = (-cols * dim[0]) / 2, ps = [];
    for (let i = 0; i < mostrar; i++) ps.push({ x: x0 + (i % porFila + 0.5) * dim[0], z: wz / 2 + 4 + (Math.floor(i / porFila) + 0.5) * dim[1], rot: 0 });
    mundo.add(instanciar(THREE, molde(est.m3d), ps));
    lote = { x0, x1: -x0, z1: wz / 2 + 4 + Math.ceil(mostrar / porFila) * dim[1] };
    nota = nArea < 0.995 ? `Ao lado, 1 ${est.objUm}: a biomassa seca da área pesa só ${(nArea * 100).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}% dele.`
      : `Ao lado, estacionados: ${mostrar.toLocaleString("pt-BR")} ${est.objNome}, que pesam o mesmo que a biomassa seca da área${mostrar < Math.round(nArea) ? ` (mostrando ${MAX_LOTE} de ${Math.round(nArea).toLocaleString("pt-BR")})` : ""}.`;
    legenda.add(esp.nome + " (comparação)");
  } else if (nArea > 0) nota = `${est.objNome[0].toUpperCase() + est.objNome.slice(1)} não têm modelo 3D; veja o desenho visto de cima.`;

  // luz, sombra e câmera para o tamanho da cena
  ext = Math.max(lx, wz, lote.z1 - -wz / 2, lote.x1 - lote.x0) * 0.6 + 10;
  const cz = (lote.z1 - wz / 2) / 2;
  sol.position.set(ext * 0.8, ext * 1.6, -ext * 0.4 + cz); sol.target.position.set(0, 0, cz);
  Object.assign(sol.shadow.camera, { left: -ext * 1.3, right: ext * 1.3, top: ext * 1.3, bottom: -ext * 1.3, near: 1, far: ext * 5 });
  sol.shadow.camera.updateProjectionMatrix();
  controls.maxDistance = ext * 5;
  aplicarTema();
  irCamera(camModo, { lx, wz, cz });

  // textos
  const leg = document.querySelector(".cena-leg") || caixa.insertAdjacentElement("afterend", Object.assign(document.createElement("div"), { className: "cena-leg" }));
  leg.innerHTML = [...legenda].map((t) => `<span>${t}</span>`).join("");
  document.getElementById("pais-sub").textContent = `${est.nome ? "" : "Valor livre: "}${eco.nome[0].toUpperCase() + eco.nome.slice(1)}${km ? ", mostrando 1 hectare do km²" : ""}. Arraste para girar, use a roda ou dois dedos para aproximar.`;
  document.getElementById("pais-nota").textContent = (nota ? nota + " " : "") + "Ilustração: número e tamanho das plantas são típicos do ecossistema, não medidos neste lugar.";
}

function irCamera(modo, d) {
  d = d || irCamera.ult; irCamera.ult = d;
  camModo = modo;
  if (modo === "rente") { camera.position.set(-d.lx / 2 + 2, 1.7, d.wz / 2 - 2); controls.target.set(0, 4, 0); }
  else { const L = ext; camera.position.set(L * 1.05, L * 0.8, L * 1.05 + d.cz); controls.target.set(0, 0, d.cz); }
  controls.update(); pedir();
  document.querySelectorAll("[data-cam]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.cam === modo)));
}

function receber(est) {
  if (!est || !renderer) return;
  const chave = [est.lugar || ecoPorDensidade(est.dens), est.area, est.m3d, Math.round(est.n * 1000)].join("|");
  if (chave === ultimo) return;
  ultimo = chave;
  montar(est);
}

if (iniciar()) {
  document.querySelectorAll("[data-cam]").forEach((b) => (b.onclick = () => irCamera(b.dataset.cam)));
  window.addEventListener("mv:estado", (e) => receber(e.detail));
  window.addEventListener("mb:tema", () => { ultimo = null; receber(window.MV_ESTADO); });
  receber(window.MV_ESTADO);
}
