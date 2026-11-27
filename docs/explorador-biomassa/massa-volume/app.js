"use strict";

const CHAVE_TRANSFERENCIA = "carboncal:biomassa-massa-volume:v1";

// Valida estrutura e coerência, não autenticidade nem exatidão dos dados.
function validarSnapshot(s) {
  const texto = x => typeof x === "string" && x.trim().length > 0 && x.length <= 500;
  const opcional = x => x === null || texto(x);
  const numero = x => typeof x === "number" && Number.isFinite(x) && x >= 0;
  const ano = x => Number.isInteger(x) && x >= 1000 && x <= 9999;
  const proximo = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b), Number.MIN_VALUE);
  if (!s || typeof s !== "object" || s.versao !== 1 || s.tipo !== "carboncal-biomassa-massa-volume" || s.autenticado !== false ||
      typeof s.data !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s.data) ||
      !Number.isFinite(Date.parse(s.data)) || new Date(s.data).toISOString() !== s.data) return false;
  const f = s.fonte, r = s.recorte, a = s.areas, c = s.carbono;
  if (!f || !texto(f.id) || !texto(f.nome) || !["gt", "referencia"].includes(f.tipo) ||
      (f.id.startsWith("ref_") !== (f.tipo === "referencia")) ||
      !["AGB", "C"].includes(f.unidadeOriginal) || f.fatorCarbono !== (f.unidadeOriginal === "AGB" ? 0.47 : 1) ||
      !ano(s.ano) || !ano(s.anoSelecionado) || (f.tipo === "gt" && s.ano !== s.anoSelecionado)) return false;
  if (!r || !opcional(r.bioma) || !opcional(r.uf) || !r.cobertura ||
      !texto(r.cobertura.codigo) || !texto(r.cobertura.nome)) return false;
  const g = s.coberturaGeografica;
  const ufsValidas = xs => Array.isArray(xs) && xs.length > 0 && xs.length <= 27 &&
    xs.every(x => typeof x === "string" && /^[A-Z]{2}$/.test(x)) && new Set(xs).size === xs.length;
  if (!g || !ufsValidas(g.ufsCadastradas) || !ufsValidas(g.ufsComPixel) ||
      !g.ufsComPixel.every(u => g.ufsCadastradas.includes(u)) ||
      (r.uf !== null && (!g.ufsCadastradas.includes(r.uf) || g.ufsComPixel.some(u => u !== r.uf)))) return false;
  if (!a || a.unidade !== "ha" || !numero(a.classe) || !numero(a.comPixel) || a.comPixel <= 0 ||
      (a.comPixel > a.classe && !proximo(a.comPixel, a.classe))) return false;
  if (!c || c.unidadeEstoque !== "t C" || c.unidadeDensidade !== "t C/ha" ||
      c.compartimento !== "biomassa viva acima do solo" || !numero(c.estoque) || !numero(c.densidade) ||
      !Number.isFinite(c.estoque / a.comPixel) || !proximo(c.densidade, c.estoque / a.comPixel)) return false;
  return true;
}

// A mesma função serve aos dois modos; vazio nunca é interpretado como zero.
function calcular(entrada) {
  const erros = {};
  function numero(chave, nome, minimo, maximo, exclusivo) {
    const texto = String(entrada[chave] ?? "").trim();
    if (!texto) return null;
    const normalizado = texto.replace(",", ".");
    const n = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(normalizado) ? Number(normalizado) : NaN;
    if (!Number.isFinite(n) || (exclusivo ? n <= minimo : n < minimo) || n > maximo) {
      erros[chave] = nome;
      return null;
    }
    return n;
  }
  const porDensidade = entrada.origem === "densidade";
  let carbono;
  if (porDensidade) {
    const dc = numero("densidade-carbono", "Informe um número maior ou igual a zero.", 0, Infinity, false);
    const area = numero("area", "Informe uma área maior ou igual a zero.", 0, Infinity, false);
    carbono = dc === null || area === null ? null : dc * area;
    if (carbono !== null && !Number.isFinite(carbono)) {
      erros.area = "A combinação produz um resultado fora do intervalo calculável.";
      carbono = null;
    }
  } else {
    carbono = numero("carbono", "Informe um número maior ou igual a zero.", 0, Infinity, false);
  }
  const fc = numero("fracao-carbono", "Informe uma porcentagem maior que 0 e até 100.", 0, 100, true);
  const material = String(entrada.material ?? "").trim();
  const fm = numero("fracao-material", "Informe uma porcentagem entre 0 e 100.", 0, 100, false);
  const densidade = numero("densidade", "Informe uma densidade maior que zero.", 0, Infinity, true);
  const temVolume = ["material", "fracao-material", "densidade"].some(k => String(entrada[k] ?? "").trim() !== "");
  if (temVolume) {
    if (!material) erros.material = "Informe o material considerado.";
    if (fm === null && !erros["fracao-material"]) erros["fracao-material"] = "Informe a fração do material.";
    if (densidade === null && !erros.densidade) erros.densidade = "Informe a densidade do material.";
  }
  let biomassa = carbono !== null && fc !== null ? carbono / (fc / 100) : null;
  if (biomassa !== null && !Number.isFinite(biomassa)) {
    erros["fracao-carbono"] = "A combinação produz um resultado fora do intervalo calculável.";
    biomassa = null;
  }
  let volume = biomassa !== null && temVolume && !erros.material && fm !== null && densidade !== null ? biomassa * (fm / 100) / densidade : null;
  if (volume !== null && !Number.isFinite(volume)) {
    erros.densidade = "A combinação produz um resultado fora do intervalo calculável.";
    volume = null;
  }
  return { carbono, biomassa, volume, material, erros };
}

function proporcoes(r) {
  const massaDisponivel = r.biomassa !== null;
  const carbono = massaDisponivel && r.biomassa > 0 ? r.carbono / r.biomassa : 0;
  const escalaVolume = r.volume === null ? null : Math.max(1, r.volume);
  const escalaPeso = r.biomassa === null ? null : Math.max(1, r.biomassa);
  return { massaDisponivel, carbono, resto: massaDisponivel && r.biomassa > 0 ? 1 - carbono : 0,
    escalaVolume, volume: escalaVolume === null ? 0 : r.volume / escalaVolume,
    referencia: escalaVolume === null ? 0 : 1 / escalaVolume, escalaPeso,
    peso: escalaPeso === null ? 0 : r.biomassa / escalaPeso,
    referenciaPeso: escalaPeso === null ? 0 : 1 / escalaPeso };
}

function iniciar(doc, obterStorage = () => doc.defaultView.sessionStorage) {
  const ids = ["carbono", "densidade-carbono", "area", "fracao-carbono", "material", "fracao-material", "densidade"];
  const errosIds = { carbono:"carbono-erro", "densidade-carbono":"dc-erro", area:"area-erro", "fracao-carbono":"fc-erro", material:"material-erro", "fracao-material":"fm-erro", densidade:"densidade-erro" };
  const el = id => doc.getElementById(id);
  const formato = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 4, maximumSignificantDigits: 6 });
  const exibir = (n, unidade) => n === null ? "—" : formato.format(n) + " " + unidade;
  let exemploAtivo = false;
  let snapshot = null;
  let avisoTransferencia = "Entrada manual. Nenhum snapshot recebido nesta sessão.";
  try {
    const storage = obterStorage();
    const bruto = storage.getItem(CHAVE_TRANSFERENCIA);
    if (bruto !== null) {
      storage.removeItem(CHAVE_TRANSFERENCIA);
      let recebido;
      try { recebido = JSON.parse(bruto); } catch (_) { recebido = null; }
      if (validarSnapshot(recebido)) {
        snapshot = recebido;
        el("origem").value = "massa";
        el("carbono").value = String(snapshot.carbono.estoque);
      } else avisoTransferencia = "Snapshot inválido ou incompleto; nenhum valor foi importado.";
    }
  } catch (_) {
    avisoTransferencia = "Armazenamento da sessão indisponível; use a entrada manual.";
  }
  function removerAtribuicao() {
    if (snapshot) {
      snapshot = null;
      avisoTransferencia = "Entrada alterada: atribuição do snapshot removida.";
    }
  }
  function removerSeCarbonoAlterado() {
    if (snapshot && (el("origem").value !== "massa" ||
        calcular({ origem:"massa", carbono:el("carbono").value }).carbono !== snapshot.carbono.estoque)) removerAtribuicao();
  }
  function render() {
    const entrada = Object.fromEntries(ids.map(id => [id, el(id).value]));
    entrada.origem = el("origem").value;
    const r = calcular(entrada);
    const p = proporcoes(r);
    el("entrada-massa").hidden = entrada.origem === "densidade";
    el("entrada-densidade").hidden = entrada.origem !== "densidade";
    ids.forEach(id => {
      el(errosIds[id]).textContent = r.erros[id] || "";
      el(id).setAttribute("aria-invalid", r.erros[id] ? "true" : "false");
    });
    el("resultado-carbono").textContent = exibir(r.carbono, "t C");
    el("resultado-biomassa").textContent = exibir(r.biomassa, "t");
    el("resultado-volume").textContent = exibir(r.volume, "m³");
    el("volume-nota").textContent = r.volume === null ? "Aguardando entradas válidas e hipótese completa de material, fração e densidade." : "Hipótese para o material: " + r.material + ".";
    el("origem-nota").textContent = snapshot ? "Estoque total · snapshot não autenticado" : entrada.origem === "densidade" ? "Densidade × área declarada · entradas manuais" : "Massa total · entrada manual";
    const informado = v => String(v).trim() || "não informado";
    const percentual = v => String(v).trim() ? String(v).trim() + "%" : "não informado";
    const recorte = snapshot ? [snapshot.recorte.bioma, snapshot.recorte.uf].filter(Boolean).join(" · ") || "todos disponíveis na base" : "";
    el("transferencia-estado").textContent = snapshot ? "Snapshot recebido nesta sessão, não autenticado e sem verificação independente. Os dados podem ter sido alterados; a cobertura real pode ser parcial." : avisoTransferencia;
    el("resumo-origem").textContent = snapshot
      ? "Snapshot não autenticado: fonte " + snapshot.fonte.nome + " (" + snapshot.fonte.id + ", " + snapshot.fonte.tipo + "); " + (snapshot.fonte.tipo === "referencia" ? "ano nominal " : "ano ") + snapshot.ano + " (ano selecionado " + snapshot.anoSelecionado + "); recorte: " + recorte + "; UFs com pixel no recorte: " + snapshot.coberturaGeografica.ufsComPixel.join(", ") + "; UFs cadastradas na base: " + snapshot.coberturaGeografica.ufsCadastradas.join(", ") + ". A lista de UFs cadastradas não comprova completude da cobertura; mesmo uma UF com pixels pode estar parcialmente coberta; cobertura: " + snapshot.recorte.cobertura.nome + " (" + snapshot.recorte.cobertura.codigo + "); área com pixel: " + exibir(snapshot.areas.comPixel, "ha") + "; área da classe: " + exibir(snapshot.areas.classe, "ha") + "; estoque: " + exibir(snapshot.carbono.estoque, "t C") + "; compartimento: " + snapshot.carbono.compartimento + "; unidade original: " + snapshot.fonte.unidadeOriginal + ", fator de carbono: " + snapshot.fonte.fatorCarbono + "."
      : (exemploAtivo ? "Exemplo fictício: " : "Entrada manual: ") + (entrada.origem === "densidade" ? "densidade " + informado(entrada["densidade-carbono"]) + " t C/ha × área declarada " + informado(entrada.area) + " ha." : "massa de carbono " + informado(entrada.carbono) + " t C.");
    el("resumo-fracao").textContent = "Fração de carbono na biomassa seca: " + percentual(entrada["fracao-carbono"]) + ". Hipótese inicial de 47%: IPCC 2006, conforme o explorador; confira a adequação da hipótese.";
    el("resumo-volume").textContent = "Hipótese de volume — material: " + informado(entrada.material) + "; fração da biomassa seca: " + percentual(entrada["fracao-material"]) + "; densidade: " + informado(entrada.densidade) + " t de matéria seca/m³. " + (r.volume === null ? "Volume não calculado." : "Volume calculado com estas hipóteses.");
    const largura = (id, proporcao) => { el(id).style.width = (proporcao * 100) + "%"; };
    largura("massa-carbono-bar", p.carbono); largura("massa-resto-bar", p.resto);
    largura("volume-bar", p.volume); largura("referencia-bar", p.referencia);
    largura("peso-bar", p.peso); largura("peso-referencia-bar", p.referenciaPeso);
    el("massa-escala").textContent = !p.massaDisponivel ? "Aguardando massa de carbono e fração de carbono válidas." : r.biomassa === 0 ? "Massa seca zero: não há comprimento a representar." : "Faixa completa = " + exibir(r.biomassa, "t de biomassa seca") + " (100%).";
    el("massa-descricao").textContent = !p.massaDisponivel ? "Sem dados suficientes para representar a composição." : "Carbono: " + exibir(r.carbono, "t C") + "; diferença de massa: " + exibir(Math.max(0, r.biomassa - r.carbono), "t") + ".";
    el("volume-escala").textContent = p.escalaVolume === null ? "Aguardando hipótese completa de volume." : "Comprimento total da escala = " + exibir(p.escalaVolume, "m³") + ".";
    el("volume-descricao").textContent = r.volume === null ? "Sem dados suficientes para comparar volumes." : "Material hipotético: " + exibir(r.volume, "m³") + "; referência: 1 m³.";
    el("peso-escala").textContent = p.escalaPeso === null ? "Aguardando biomassa seca válida." : "Comprimento total da escala = " + exibir(p.escalaPeso, "t") + ".";
    el("peso-descricao").textContent = r.biomassa === null ? "Sem dados suficientes para comparar massas." : "Biomassa seca: " + exibir(r.biomassa, "t") + "; referência: 1 t.";
  }
  doc.getElementById("form").addEventListener("input", e => {
    removerSeCarbonoAlterado();
    if (e && e.target && ["origem", "carbono", "densidade-carbono", "area"].includes(e.target.id)) exemploAtivo = false;
    render();
  });
  doc.getElementById("origem").addEventListener("change", () => { removerSeCarbonoAlterado(); exemploAtivo = false; render(); });
  doc.getElementById("form").addEventListener("submit", e => e.preventDefault());
  const botoes = doc.querySelectorAll("[data-mode]");
  botoes.forEach(botao => botao.addEventListener("click", () => {
    botoes.forEach(b => b.setAttribute("aria-pressed", String(b === botao)));
    el("cientifico").hidden = botao.dataset.mode !== "cientifico";
    el("opcoes-volume").hidden = botao.dataset.mode !== "cientifico";
    render();
  }));
  el("exemplo").addEventListener("click", () => {
    removerAtribuicao();
    exemploAtivo = true;
    el("origem").value = "densidade";
    el("densidade-carbono").value = "47";
    el("area").value = "1";
    render();
  });
  render();
}
if (typeof module !== "undefined" && module.exports) module.exports = { calcular, proporcoes, iniciar, validarSnapshot, CHAVE_TRANSFERENCIA };
if (typeof document !== "undefined") iniciar(document);
