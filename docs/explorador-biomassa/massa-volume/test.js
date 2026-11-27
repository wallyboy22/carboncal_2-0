"use strict";
const assert = require("node:assert/strict");
const { calcular, proporcoes, iniciar, validarSnapshot, CHAVE_TRANSFERENCIA } = require("./app.js");
const fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
let r = calcular({ carbono:"47", "fracao-carbono":"47", material:"madeira hipotética", "fracao-material":"50", densidade:"0,5" });
assert.equal(r.biomassa, 100); assert.equal(r.volume, 100);
assert.equal(calcular({ carbono:"", "fracao-carbono":"47" }).biomassa, null);
assert.equal(calcular({ carbono:"0", "fracao-carbono":"50", material:"x", "fracao-material":"0", densidade:"1" }).volume, 0);
for (const [key, val] of [["carbono","-1"],["carbono","Infinity"],["fracao-carbono","0"],["fracao-carbono","101"],["fracao-material","-1"],["fracao-material","101"],["densidade","0"],["densidade","abc"]]) {
  assert.ok(calcular({ [key]:val }).erros[key], key + "=" + val);
}
assert.ok(calcular({ material:"x" }).erros.densidade);
assert.equal(calcular({ carbono:"1", "fracao-carbono":"50", material:"x" }).volume, null);
const dens = { origem:"densidade", "densidade-carbono":"2,5", area:"20", "fracao-carbono":"50", material:"x", "fracao-material":"50", densidade:"0,5" };
r = calcular(dens);
assert.equal(r.carbono,50); assert.equal(r.biomassa,100); assert.equal(r.volume,100);
assert.equal(calcular({ ...dens, area:"" }).carbono,null);
assert.equal(calcular({ ...dens, area:"0" }).carbono,0);
assert.ok(calcular({ ...dens, area:"-1" }).erros.area);
assert.ok(calcular({ ...dens, "densidade-carbono":"abc" }).erros["densidade-carbono"]);
assert.equal(calcular({ ...dens, origem:"massa", carbono:"3" }).carbono,3);
let p = proporcoes(r);
assert.equal(p.carbono,0.5); assert.equal(p.resto,0.5); assert.equal(p.volume,1); assert.equal(p.referencia,0.01); assert.equal(p.escalaVolume,100);
assert.equal(p.escalaPeso,100); assert.equal(p.peso,1); assert.equal(p.referenciaPeso,0.01);
p = proporcoes(calcular({ carbono:"0", "fracao-carbono":"50", material:"x", "fracao-material":"0", densidade:"1" }));
assert.equal(p.massaDisponivel,true); assert.equal(p.carbono,0); assert.equal(p.volume,0); assert.equal(p.referencia,1); assert.equal(p.peso,0); assert.equal(p.referenciaPeso,1);
assert.equal(proporcoes(calcular({})).massaDisponivel,false);
// DOM mínimo exercita os mesmos ouvintes usados pela página.
function element() { return { value:"", textContent:"", hidden:false, dataset:{}, style:{}, attrs:{}, handlers:{}, setAttribute(k,v) { this.attrs[k]=v; }, addEventListener(k,f) { this.handlers[k]=f; } }; }
const ids = ["form","exemplo","origem","entrada-massa","entrada-densidade","opcoes-volume","carbono","densidade-carbono","area","fracao-carbono","material","fracao-material","densidade","carbono-erro","dc-erro","area-erro","fc-erro","material-erro","fm-erro","densidade-erro","resultado-carbono","resultado-biomassa","resultado-volume","volume-nota","origem-nota","resumo-origem","resumo-fracao","resumo-volume","massa-carbono-bar","massa-resto-bar","volume-bar","referencia-bar","peso-bar","peso-referencia-bar","peso-escala","peso-descricao","massa-escala","massa-descricao","volume-escala","volume-descricao","cientifico","transferencia-estado"];
const nodes = Object.fromEntries(ids.map(id => [id, element()]));
const buttons = [element(), element()]; buttons[0].dataset.mode="padrao"; buttons[1].dataset.mode="cientifico";
const doc = { getElementById:id => nodes[id], querySelectorAll:() => buttons };
nodes.origem.value="massa";
nodes["fracao-carbono"].value="47"; nodes["opcoes-volume"].hidden=true;
iniciar(doc);
nodes.exemplo.handlers.click();
assert.equal(nodes.area.value,"1"); assert.equal(nodes["resultado-biomassa"].textContent,"100 t");
assert.equal(nodes["resultado-volume"].textContent,"—"); assert.match(nodes["resumo-origem"].textContent,/Exemplo fictício/);
assert.match(nodes["resumo-volume"].textContent,/fração da biomassa seca: não informado;/);
assert.doesNotMatch(nodes["resumo-volume"].textContent,/não informado%/);
assert.equal(nodes["peso-referencia-bar"].style.width,"1%");
nodes.origem.value="massa"; nodes.origem.handlers.change();
nodes.carbono.value="47"; nodes["fracao-carbono"].value="47"; nodes.material.value="x"; nodes["fracao-material"].value="50"; nodes.densidade.value="0,5";
nodes.form.handlers.input();
const antes = nodes["resultado-volume"].textContent;
buttons[1].handlers.click();
assert.equal(nodes.cientifico.hidden,false); assert.equal(buttons[1].attrs["aria-pressed"],"true");
assert.equal(nodes["resultado-volume"].textContent,antes); assert.equal(nodes.carbono.value,"47");
buttons[0].handlers.click(); assert.equal(nodes.cientifico.hidden,true); assert.equal(nodes["opcoes-volume"].hidden,true); assert.match(nodes["resumo-volume"].textContent,/x/); assert.equal(nodes["resultado-volume"].textContent,antes);
nodes.area.value=""; nodes.origem.value="densidade"; nodes.origem.handlers.change();
assert.equal(nodes["resultado-carbono"].textContent,"—"); assert.equal(nodes["entrada-densidade"].hidden,false);
nodes["densidade-carbono"].value="2,5"; nodes.area.value="20"; nodes.form.handlers.input();
assert.equal(nodes["resultado-carbono"].textContent,"50 t C");
assert.equal(nodes["massa-carbono-bar"].style.width,"47%");
const volumeDensidade = nodes["resultado-volume"].textContent;
buttons[1].handlers.click(); assert.equal(nodes["resultado-volume"].textContent, volumeDensidade);
nodes.origem.value="massa"; nodes.origem.handlers.change(); assert.equal(nodes.carbono.value,"47"); assert.equal(nodes["resultado-volume"].textContent,antes);
// O exemplo mantém hipóteses anteriores, que continuam explicitadas no resumo.
buttons[0].handlers.click();
nodes["fracao-carbono"].value="25";
nodes.exemplo.handlers.click();
assert.equal(nodes["fracao-carbono"].value,"25");
assert.equal(nodes.material.value,"x");
assert.equal(nodes["resultado-biomassa"].textContent,"188 t");
assert.match(nodes["resumo-volume"].textContent,/material: x; fração da biomassa seca: 50%/);
buttons[1].handlers.click();
assert.equal(nodes["opcoes-volume"].hidden,false);
assert.equal(nodes["resultado-volume"].textContent,"188 m³");

// Contrato produzido pelo código real do emissor, sem duplicar sua implementação.
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const codigo = html.match(/function criarSnapshotTransferencia\([\s\S]*?\n}\n(?=function snapshotAtual)/)[0];
const criar = vm.runInNewContext(`(${codigo.trim()})`);
const dados = { ufs:["DF"], fontes:["gt","ref_x"], unidade:{gt:"AGB",ref_x:"C"}, anos:{gt:[2020],ref_x:[2018]} };
const estado = { ano:2020, nomeFonte:"Fonte", bioma:"Cerrado", uf:"DF", cobertura:{codigo:"todas",nome:"Todas"}, linhas:[[0,2020,0,0,3,10,5,100],[1,2018,0,0,3,10,5,100]] };
const gerar = (fonte, e=estado) => criar(dados,e,fonte,"2026-01-01T00:00:00.000Z");
const gt = gerar("gt"), ref = gerar("ref_x");
assert.ok(validarSnapshot(gt)); assert.ok(validarSnapshot(ref));
const zero = gerar("gt", {...estado, linhas:[[0,2020,0,0,3,10,5,0]]});
assert.ok(validarSnapshot(zero));
for (const alterar of [
  s => delete s.fonte, s => delete s.recorte.cobertura.nome, s => delete s.anoSelecionado,
  s => s.versao=2, s => s.tipo="outro", s => s.autenticado=true, s => s.data="inválida",
  s => s.fonte.tipo="referencia", s => s.fonte.unidadeOriginal="kg", s => s.fonte.fatorCarbono=1,
  s => s.ano=2019, s => s.anoSelecionado=NaN, s => s.areas.unidade="m2",
  s => s.areas.comPixel=0, s => s.areas.classe=1, s => s.areas.comPixel=Infinity,
  s => s.carbono.estoque=-1, s => s.carbono.estoque="47", s => s.carbono.densidade=1,
  s => s.carbono.unidadeEstoque="t", s => s.carbono.unidadeDensidade="kg/ha",
  s => s.carbono.compartimento="solo"
  , s => delete s.coberturaGeografica, s => s.coberturaGeografica.ufsCadastradas=[],
  s => s.coberturaGeografica.ufsComPixel=[], s => s.coberturaGeografica.ufsComPixel=["GO"],
  s => s.coberturaGeografica.ufsCadastradas=["DF","DF"], s => s.coberturaGeografica.ufsComPixel=["df"],
  s => s.recorte.uf="GO"
]) {
  const adulterado = structuredClone(gt); alterar(adulterado); assert.equal(validarSnapshot(adulterado),false);
}
function pagina(bruto, falha=false) {
  const n = Object.fromEntries(ids.map(id => [id, element()]));
  const b = [element(),element()]; b[0].dataset.mode="padrao"; b[1].dataset.mode="cientifico";
  n.origem.value="massa"; n["fracao-carbono"].value="50"; n.material.value="teste"; n["fracao-material"].value="50"; n.densidade.value="1";
  let guardado=bruto;
  const storage = { getItem(k) { assert.equal(k,CHAVE_TRANSFERENCIA); if (falha) throw Error(); return guardado; }, removeItem(k) { assert.equal(k,CHAVE_TRANSFERENCIA); guardado=null; } };
  iniciar({getElementById:id=>n[id], querySelectorAll:()=>b}, () => storage);
  return {n,b,guardado:()=>guardado};
}
let paginaTeste = pagina(JSON.stringify(ref));
assert.equal(paginaTeste.guardado(),null);
assert.equal(paginaTeste.n.carbono.value,"100");
assert.equal(paginaTeste.n["fracao-carbono"].value,"50");
assert.equal(paginaTeste.n.material.value,"teste");
assert.match(paginaTeste.n["resumo-origem"].textContent,/ano nominal 2018/);
assert.match(paginaTeste.n["resumo-origem"].textContent,/Cerrado · DF.*área com pixel: 5 ha.*estoque: 100 t C.*biomassa viva acima do solo/);
assert.match(paginaTeste.n["resumo-origem"].textContent,/UFs com pixel no recorte: DF; UFs cadastradas na base: DF/);
assert.match(paginaTeste.n["resumo-origem"].textContent,/lista de UFs cadastradas não comprova completude/);
assert.match(paginaTeste.n["transferencia-estado"].textContent,/não autenticado.*sem verificação independente/);
paginaTeste.b[1].handlers.click();
assert.match(paginaTeste.n["resumo-origem"].textContent,/Snapshot/);
for (const id of ["fracao-carbono","material","fracao-material","densidade"]) {
  paginaTeste.n[id].value = id === "material" ? "outro" : "25";
  paginaTeste.n.form.handlers.input({target:{id}});
  assert.match(paginaTeste.n["resumo-origem"].textContent,/Snapshot não autenticado/);
}
paginaTeste.n.carbono.value="100,0";
paginaTeste.n.form.handlers.input({target:{id:"carbono"}});
assert.match(paginaTeste.n["resumo-origem"].textContent,/Snapshot não autenticado/);
paginaTeste.n.carbono.value="101";
paginaTeste.n.form.handlers.input({target:{id:"carbono"}});
assert.match(paginaTeste.n["resumo-origem"].textContent,/Entrada manual/);
assert.doesNotMatch(paginaTeste.n["resumo-origem"].textContent,/Fonte/);
assert.equal(paginaTeste.n.cientifico.hidden,false);
paginaTeste = pagina(JSON.stringify(zero));
paginaTeste.n.carbono.value="";
paginaTeste.n.form.handlers.input({target:{id:"carbono"}});
assert.match(paginaTeste.n["resumo-origem"].textContent,/Entrada manual/);
paginaTeste = pagina(JSON.stringify(gt));
paginaTeste.n.origem.value="densidade";
paginaTeste.n.origem.handlers.change();
assert.match(paginaTeste.n["resumo-origem"].textContent,/Entrada manual/);
const todos = structuredClone(gt);
todos.recorte.bioma = null; todos.recorte.uf = null;
paginaTeste = pagina(JSON.stringify(todos));
assert.match(paginaTeste.n["resumo-origem"].textContent,/todos disponíveis na base/);
assert.match(paginaTeste.n["resumo-origem"].textContent,/UFs com pixel no recorte: DF; UFs cadastradas na base: DF/);
assert.doesNotMatch(paginaTeste.n["resumo-origem"].textContent,/Brasil/);
assert.match(paginaTeste.n["transferencia-estado"].textContent,/cobertura real pode ser parcial/i);
paginaTeste = pagina(JSON.stringify(zero));
assert.equal(paginaTeste.n["resultado-carbono"].textContent,"0 t C");
paginaTeste.n.exemplo.handlers.click();
assert.match(paginaTeste.n["resumo-origem"].textContent,/Exemplo fictício/);
assert.equal(paginaTeste.n.material.value,"teste");
for (const bruto of [null,"{",JSON.stringify({...gt, versao:2})]) {
  const t=pagina(bruto); assert.equal(t.n.carbono.value,""); assert.doesNotMatch(t.n["resumo-origem"].textContent,/Snapshot não autenticado/);
}
assert.match(pagina(null,true).n["transferencia-estado"].textContent,/indisponível/);
assert.equal(calcular({carbono:"1e-7","fracao-carbono":"50"}).carbono,1e-7);
console.log("Regressões de cálculo, validação e modos: OK");
