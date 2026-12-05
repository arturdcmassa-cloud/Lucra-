import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm";
import { SUPABASE_URL, SUPABASE_KEY } from "./config.js";

const sb = createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = (s, r = document) => r.querySelector(s);
const app = $("#app");

/* ---------- utilidades ---------- */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const brl = (v) => (+v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (v) => (v * 100).toFixed(1).replace(".", ",") + "%";
const num = (s) => { s = String(s ?? "").replace(/[R$\s%]/g, ""); if (s.includes(",")) s = s.replace(/\./g, "").replace(",", "."); const v = parseFloat(s); return isFinite(v) ? v : 0; };
const inv = (v) => (v ? String(+(+v).toFixed(2)).replace(".", ",") : "");
const r90 = (v) => { let r = Math.floor(v) + 0.9; if (r < v - 1e-9) r += 1; return +r.toFixed(2); };
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const curto = (k) => MESES[+k.slice(5, 7) - 1].slice(0, 3) + "/" + k.slice(2, 4);
const longo = (k) => MESES[+k.slice(5, 7) - 1] + " de " + k.slice(0, 4);
const hoje = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); };
const soma = (a, f = "valor") => (a || []).reduce((s, x) => s + (+x[f] || 0), 0);
const addMes = (k, n) => { let y = +k.slice(0, 4), m = +k.slice(5, 7) - 1 + n; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return y + "-" + String(m + 1).padStart(2, "0"); };
const ic = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

function toast(t) { const e = $("#toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove("on"), 3200); }

/* ---------- modelos por segmento ---------- */
const SEG = {
  hamburgueria: { nome: "Hamburgueria / lanchonete", canais: ["Balcão / salão", "Delivery próprio", "Aplicativos"], cats: ["Lanche", "Bebida", "Acompanhamento", "Sobremesa"], custos: ["Ingredientes e insumos", "Funcionários", "Aluguel", "Energia, água e gás", "Taxas de aplicativo e cartão", "Embalagens", "Outros"] },
  pizzaria: { nome: "Pizzaria", canais: ["Salão", "Delivery próprio", "Aplicativos"], cats: ["Pizza", "Bebida", "Borda / adicional", "Sobremesa"], custos: ["Ingredientes e insumos", "Funcionários", "Aluguel", "Energia, água e gás", "Taxas de aplicativo e cartão", "Embalagens", "Outros"] },
  restaurante: { nome: "Restaurante", canais: ["Salão", "Delivery", "Aplicativos"], cats: ["Prato", "Bebida", "Porção", "Sobremesa"], custos: ["Ingredientes e insumos", "Funcionários", "Aluguel", "Energia, água e gás", "Taxas de aplicativo e cartão", "Embalagens", "Outros"] },
  cafeteria: { nome: "Cafeteria / padaria", canais: ["Balcão", "Delivery", "Aplicativos"], cats: ["Café", "Salgado", "Doce", "Bebida"], custos: ["Insumos", "Funcionários", "Aluguel", "Energia, água e gás", "Taxas de cartão e app", "Embalagens", "Outros"] },
  loja: { nome: "Loja / varejo", canais: ["Loja física", "Site / redes sociais", "Marketplace"], cats: ["Produto", "Acessório", "Serviço"], custos: ["Compra de mercadoria", "Funcionários", "Aluguel", "Energia e internet", "Taxas de cartão e marketplace", "Marketing", "Outros"] },
  servicos: { nome: "Serviços / salão de beleza", canais: ["Atendimento no local", "Agendamento online"], cats: ["Serviço", "Produto", "Pacote"], custos: ["Materiais", "Profissionais / comissões", "Aluguel", "Energia e água", "Taxas de cartão", "Marketing", "Outros"] },
  outro: { nome: "Outro tipo de negócio", canais: ["Vendas diretas", "Online"], cats: ["Produto", "Serviço"], custos: ["Mercadoria / insumos", "Funcionários", "Aluguel", "Contas (energia, água, internet)", "Taxas de cartão", "Outros"] },
};

/* ---------- estado ---------- */
const S = { user: null, negocios: [], neg: null, mes: hoje(), per: null, prods: [], vendas: {}, dividas: [], periodos: [], ideias: null, view: "geral", admin: false };

/* ---------- salvamento com espera ---------- */
const filas = {}; let pend = 0;
function status() { const e = $("#save"); if (e) e.textContent = pend ? "Salvando…" : "Salvo"; }
function depois(chave, fn, ms = 700) {
  clearTimeout(filas[chave]);
  pend++; status();
  filas[chave] = setTimeout(async () => {
    try { const r = await fn(); if (r && r.error) throw r.error; }
    catch (e) { console.error(e); toast("Não foi possível salvar. Confira a conexão."); }
    finally { pend = Math.max(0, pend - 1); status(); }
  }, ms);
}
async function req(p) { const { data, error } = await p; if (error) { console.error(error); toast("Erro: " + (error.message || "tente de novo")); throw error; } return data; }

/* ---------- autenticação ---------- */
function telaLogin(modo = "entrar", aviso = "") {
  app.innerHTML = `<div class="auth">
  <div class="brandside">
    <div class="logo"><i>+</i>Lucra+</div>
    <div>
      <h1>Saiba todo mês se o seu negócio deu lucro.</h1>
      <p style="margin-top:14px">Lance o que vendeu e o que gastou. O Lucra+ mostra o resultado na hora, acompanha as dívidas e sugere promoções com preço que não dá prejuízo.</p>
    </div>
    <div class="preview" aria-hidden="true">
      <div class="row"><span>Faturamento</span><div class="bar" style="background:#2f5bea;width:100%"></div><b>R$ 60.700,00</b></div>
      <div class="row"><span>Custos</span><div class="bar" style="background:#53627a;width:91%"></div><b>R$ 55.400,00</b></div>
      <div class="row"><span>Resultado</span><div class="bar" style="background:#4ade80;width:9%"></div><b style="color:#4ade80">R$ 5.300,00</b></div>
    </div>
    <div class="feat">
      <div><b>Resultado do mês</b>Lucro, margem e quanto sobra depois das parcelas.</div>
      <div><b>Histórico</b>Vendas por produto e por mês, lado a lado.</div>
      <div><b>Promoções seguras</b>Ideias da IA conferidas pelo preço mínimo.</div>
    </div>
  </div>
  <div class="formside"><form class="card" id="fAuth" novalidate>
    ${modo === "nova" ? `<h2>Criar nova senha</h2>` : `<div class="seg" role="group" aria-label="Acesso">
      <button type="button" data-modo="entrar" aria-pressed="${modo === "entrar"}">Entrar</button>
      <button type="button" data-modo="criar" aria-pressed="${modo === "criar"}">Criar conta</button></div>`}
    ${aviso ? `<div class="msg ${aviso.startsWith("!") ? "err" : "ok"}">${esc(aviso.replace(/^!/, ""))}</div>` : ""}
    ${modo !== "nova" ? `<label class="f" for="email">E-mail<input id="email" type="email" autocomplete="email" required></label>` : ""}
    ${modo !== "esqueci" ? `<label class="f" for="senha">${modo === "nova" ? "Nova senha" : "Senha"}<input id="senha" type="password" minlength="6" autocomplete="${modo === "entrar" ? "current-password" : "new-password"}" required>${modo !== "entrar" ? `<span class="h">Mínimo de 6 caracteres.</span>` : ""}</label>` : ""}
    ${modo === "criar" ? `<p class="small mut" style="margin:0">Ao criar a conta, você concorda que a equipe do Lucra+ veja o seu e-mail, as datas de acesso e os nomes dos negócios cadastrados, para dar suporte. Os valores financeiros não aparecem para a equipe.</p>` : ""}
    <button class="pri" type="submit" id="bAuth">${{ entrar: "Entrar", criar: "Criar conta grátis", esqueci: "Enviar link de recuperação", nova: "Salvar nova senha" }[modo]}</button>
    ${modo === "entrar" ? `<button type="button" class="ghost small" data-modo="esqueci">Esqueci minha senha</button>` : ""}
    ${modo === "esqueci" ? `<button type="button" class="ghost small" data-modo="entrar">Voltar para o login</button>` : ""}
  </form></div></div>`;
  app.querySelectorAll("[data-modo]").forEach((b) => (b.onclick = () => telaLogin(b.dataset.modo)));
  $("#fAuth").onsubmit = async (e) => {
    e.preventDefault();
    const email = $("#email")?.value.trim(), senha = $("#senha")?.value;
    const b = $("#bAuth"); b.disabled = true;
    const volta = location.origin + location.pathname;
    let r;
    if (modo === "entrar") r = await sb.auth.signInWithPassword({ email, password: senha });
    else if (modo === "criar") r = await sb.auth.signUp({ email, password: senha, options: { emailRedirectTo: volta } });
    else if (modo === "esqueci") r = await sb.auth.resetPasswordForEmail(email, { redirectTo: volta });
    else r = await sb.auth.updateUser({ password: senha });
    b.disabled = false;
    if (r.error) return telaLogin(modo, "!" + traduz(r.error.message));
    if (modo === "criar" && !r.data.session) return telaLogin("entrar", "Conta criada. Abra o e-mail de confirmação que enviamos e depois entre aqui.");
    if (modo === "esqueci") return telaLogin("entrar", "Se o e-mail estiver cadastrado, você vai receber um link para criar uma nova senha.");
    if (modo === "nova") { toast("Senha alterada."); iniciar(); }
  };
}
function traduz(m) {
  if (/Invalid login/i.test(m)) return "E-mail ou senha incorretos.";
  if (/not confirmed/i.test(m)) return "Confirme o seu e-mail antes de entrar (veja a caixa de entrada e o spam).";
  if (/already registered/i.test(m)) return "Este e-mail já tem conta. Use Entrar.";
  if (/rate limit|security purposes/i.test(m)) return "Muitas tentativas. Espere um minuto e tente de novo.";
  if (/at least 6/i.test(m)) return "A senha precisa ter pelo menos 6 caracteres.";
  return m;
}

/* ---------- novo negócio ---------- */
function telaNovo(primeiro) {
  app.innerHTML = `<form class="onb" id="fNovo">
    <div class="logo"><i>+</i>Lucra+</div>
    <div><h1>${primeiro ? "Vamos cadastrar o seu negócio" : "Cadastrar outro negócio"}</h1>
    <p class="lead">O tipo de negócio só serve para preencher os canais de venda, as categorias e os custos mais comuns. Tudo pode ser mudado depois.</p></div>
    <label class="f" for="nNome">Nome do negócio<input id="nNome" required maxlength="120" placeholder="Ex.: Burger da Esquina"></label>
    <fieldset style="border:0;padding:0;margin:0;display:grid;gap:10px"><legend style="font-weight:600;font-size:15px;margin-bottom:10px">Tipo de negócio</legend>
      <div class="segs">${Object.entries(SEG).map(([k, v], i) => `<label><input type="radio" name="seg" value="${k}"${i === 0 ? " checked" : ""}>${v.nome}</label>`).join("")}</div>
    </fieldset>
    <div class="acts"><button class="pri" type="submit" id="bNovo">Criar e começar</button>${primeiro ? `<button type="button" class="ghost" id="bSair">Sair</button>` : `<button type="button" class="ghost" id="bVoltar">Cancelar</button>`}</div>
  </form>`;
  $("#nNome").focus();
  if ($("#bSair")) $("#bSair").onclick = () => sb.auth.signOut();
  if ($("#bVoltar")) $("#bVoltar").onclick = () => shell();
  $("#fNovo").onsubmit = async (e) => {
    e.preventDefault();
    const nome = $("#nNome").value.trim(); if (!nome) return $("#nNome").focus();
    const seg = $("input[name=seg]:checked").value, m = SEG[seg];
    $("#bNovo").disabled = true;
    try {
      const n = await req(sb.from("negocios").insert({ nome, segmento: seg, canais: m.canais, categorias: m.cats }).select().single());
      S.negocios.push(n); S.neg = n; localStorage.setItem("lucra_neg", n.id);
      S.mes = hoje(); location.hash = "#lancamentos"; await carregar(); shell();
      toast("Negócio criado. Comece lançando as vendas e os custos do mês.");
    } catch { $("#bNovo").disabled = false; }
  };
}

/* ---------- carregamento ---------- */
async function carregar() {
  const n = S.neg.id, m = S.mes + "-01";
  const [per, prods, vend, divs, pers, ide] = await Promise.all([
    req(sb.from("periodos").select("*").eq("negocio_id", n).eq("mes", m).maybeSingle()),
    req(sb.from("produtos").select("*").eq("negocio_id", n).eq("ativo", true).order("created_at")),
    req(sb.from("vendas").select("*").eq("negocio_id", n).gte("mes", addMes(S.mes, -1) + "-01").lte("mes", m)),
    req(sb.from("dividas").select("*").eq("negocio_id", n).order("created_at")),
    req(sb.from("periodos").select("mes,receitas,custos").eq("negocio_id", n).order("mes")),
    req(sb.from("ideias").select("conteudo,created_at").eq("negocio_id", n).eq("mes", m).order("created_at", { ascending: false }).limit(1)),
  ]);
  S.prods = prods; S.dividas = divs; S.periodos = pers;
  S.vendas = {}; S.vendasAnt = {};
  for (const v of vend) (v.mes === m ? S.vendas : S.vendasAnt)[v.produto_id] = v;
  S.ideias = ide[0]?.conteudo || null;
  if (!per) {
    const ant = [...pers].reverse().find((p) => p.mes < m);
    const nomes = ant ? ant.custos.map((c) => c.nome) : (SEG[S.neg.segmento] || SEG.outro).custos;
    S.per = { negocio_id: n, mes: m, receitas: [], custos: nomes.map((nome) => ({ nome, valor: 0 })), novo: true };
  } else S.per = per;
  const rec = S.per.receitas;
  S.per.receitas = S.neg.canais.map((c) => ({ nome: c, valor: rec.find((r) => r.nome === c)?.valor || 0 }))
    .concat(rec.filter((r) => !S.neg.canais.includes(r.nome) && +r.valor));
}

/* ---------- cálculos ---------- */
const tx = () => Math.min(Math.max(+S.neg.taxa || 0, 0), 80) / 100;
const mg = () => Math.min(Math.max(+S.neg.margem || 0, 0), 80) / 100;
const minimo = (c) => c / Math.max(1 - tx() - mg(), 0.05);
const ganho = (p, c) => p * (1 - tx()) - c;
function resultado(per) {
  const vendas = soma(per?.receitas), gastos = soma(per?.custos), parc = soma(S.dividas, "parcela"), deve = soma(S.dividas, "saldo");
  const lucro = vendas - gastos;
  return { vendas, gastos, lucro, margem: vendas ? lucro / vendas : 0, parc, deve, sobra: lucro - parc };
}
const qtd = (id) => +(S.vendas[id]?.qtd || 0);

/* ---------- estrutura ---------- */
const VIEWS = [
  ["geral", "Visão geral", '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>'],
  ["lancamentos", "Vendas e custos", '<path d="M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>'],
  ["produtos", "Produtos", '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/>'],
  ["promocoes", "Promoções", '<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>'],
  ["dividas", "Dívidas", '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>'],
  ["config", "Configurações", '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'],
];
const ADMIN_VIEW = ["admin", "Painel do dono", '<path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-4z"/>'];
function shell() {
  const lista = S.admin ? [...VIEWS, ADMIN_VIEW] : VIEWS;
  const v = (location.hash.slice(1) || "geral"); S.view = lista.some((x) => x[0] === v) ? v : "geral";
  const links = (cls) => lista.map(([k, n, d]) => `<a href="#${k}"${S.view === k ? ' aria-current="page"' : ""}>${cls ? ic(d) : ""}${n}</a>`).join("");
  app.innerHTML = `<div class="shell">
  <aside class="side"><div class="logo"><i>+</i>Lucra+</div><nav aria-label="Menu">${links(true)}</nav>
    <div class="neg-sel"><label class="small" for="negSel" style="color:#97a3b6">Negócio</label>
      <select id="negSel">${S.negocios.map((n) => `<option value="${n.id}"${n.id === S.neg.id ? " selected" : ""}>${esc(n.nome)}</option>`).join("")}<option value="__novo">+ Cadastrar outro negócio</option></select>
      <button type="button" id="bSair">Sair</button></div></aside>
  <div class="main">
    <header class="topbar"><div class="who"><b>${esc(S.neg.nome)}</b><span class="small mut">${esc(S.user.email)}</span></div>
      <div class="ctl"><div class="monthnav"><button type="button" id="mAnt" aria-label="Mês anterior">‹</button><input type="month" id="mes" value="${S.mes}" aria-label="Mês"><button type="button" id="mProx" aria-label="Próximo mês">›</button></div>
      <span class="save" id="save">Salvo</span></div></header>
    <nav class="mobnav" aria-label="Menu">${links(false)}<a href="#" id="bSair2">Sair</a></nav>
    <main class="content" id="view"></main>
  </div></div>`;
  $("#negSel").onchange = async (e) => {
    if (e.target.value === "__novo") return telaNovo(false);
    S.neg = S.negocios.find((n) => n.id === e.target.value); localStorage.setItem("lucra_neg", S.neg.id);
    await carregar(); shell();
  };
  $("#bSair").onclick = $("#bSair2").onclick = (e) => { e.preventDefault(); sb.auth.signOut(); };
  const ir = async (k) => { if (!/^\d{4}-\d{2}$/.test(k)) return; S.mes = k; await carregar(); shell(); };
  $("#mes").onchange = (e) => ir(e.target.value);
  $("#mAnt").onclick = () => ir(addMes(S.mes, -1));
  $("#mProx").onclick = () => ir(addMes(S.mes, 1));
  ({ geral: vGeral, lancamentos: vLanc, produtos: vProd, promocoes: vPromo, dividas: vDiv, config: vCfg, admin: vAdmin })[S.view]();
  status();
}

/* ---------- visão geral ---------- */
function delta(a, b, inverso) {
  if (b == null) return `<span class="delta mut">sem mês anterior</span>`;
  const d = a - b; if (Math.abs(d) < 0.005) return `<span class="delta mut">igual ao mês anterior</span>`;
  const bom = inverso ? d < 0 : d > 0;
  return `<span class="delta ${bom ? "pos" : "neg"}">${d > 0 ? "▲" : "▼"} ${brl(Math.abs(d))} vs mês anterior</span>`;
}
function vGeral() {
  const r = resultado(S.per);
  const antP = S.periodos.find((p) => p.mes === addMes(S.mes, -1) + "-01");
  const a = antP ? resultado(antP) : null;
  const vazio = !r.vendas && !r.gastos;
  const titulo = vazio ? `${longo(S.mes)}: ainda sem lançamentos` : `${longo(S.mes)[0].toUpperCase() + longo(S.mes).slice(1)}: ${r.lucro >= 0 ? "lucro" : "prejuízo"} de ${brl(Math.abs(r.lucro))}`;
  const ps = S.prods.filter((p) => qtd(p.id) > 0);
  const abaixo = S.prods.filter((p) => +p.preco > 0 && ganho(+p.preco, +p.custo) < 0);
  const top = [...ps].sort((x, y) => qtd(y.id) - qtd(x.id)).slice(0, 6);
  const contrib = ps.map((p) => ({ p, v: qtd(p.id) * ganho(+p.preco, +p.custo) })).sort((x, y) => y.v - x.v).slice(0, 6);
  const meses = [...S.periodos].filter((p) => soma(p.receitas) || soma(p.custos)).slice(-12).reverse();
  const mx = Math.max(1, ...meses.map((p) => Math.max(soma(p.receitas), soma(p.custos))));
  const barras = (arr, val, cor, fmt) => { const m = Math.max(1, ...arr.map(val)); return arr.map((x) => `<div class="rk"><span>${esc(x.p ? x.p.nome : x.nome)}</span><div class="t"><div style="width:${Math.max(0, val(x) / m * 100).toFixed(1)}%;background:${cor}"></div></div><span class="v">${fmt(val(x))}</span></div>`).join(""); };

  $("#view").innerHTML = `
  <h1>${esc(titulo)}</h1>
  ${vazio ? `<p class="lead">Comece pela aba <a href="#lancamentos">Vendas e custos</a>. Os números deste painel aparecem assim que houver lançamentos.</p>` : `<p class="lead">${r.lucro >= 0 ? `De cada R$ 100 vendidos, sobraram ${brl(r.margem * 100)}.` : `Os custos passaram as vendas em ${brl(-r.lucro)}.`} ${r.parc ? `Depois das parcelas de dívida, ${r.sobra >= 0 ? "sobram" : "faltam"} ${brl(Math.abs(r.sobra))}.` : ""}</p>`}
  <div class="kpis">
    <div class="kpi"><span class="l">Faturamento</span><span class="fig">${brl(r.vendas)}</span>${delta(r.vendas, a?.vendas)}</div>
    <div class="kpi"><span class="l">Custos</span><span class="fig">${brl(r.gastos)}</span>${delta(r.gastos, a?.gastos, true)}</div>
    <div class="kpi main"><span class="l">Resultado</span><span class="fig ${r.lucro >= 0 ? "pos" : "neg"}">${brl(r.lucro)}</span>${delta(r.lucro, a?.lucro)}</div>
    <div class="kpi"><span class="l">Margem</span><span class="fig">${pct(r.margem)}</span><span class="delta mut">${a ? "antes " + pct(a.margem) : "lucro ÷ faturamento"}</span></div>
    <div class="kpi"><span class="l">Sobra após parcelas</span><span class="fig ${r.sobra >= 0 ? "pos" : "neg"}">${brl(r.sobra)}</span><span class="delta mut">parcelas ${brl(r.parc)}</span></div>
  </div>
  ${abaixo.length ? `<div class="alert"><b>Atenção:</b> ${abaixo.map((p) => esc(p.nome)).join(", ")} ${abaixo.length > 1 ? "estão sendo vendidos" : "está sendo vendido"} por menos do que custa, já contando as taxas de ${esc(S.neg.taxa)}%. <a href="#produtos">Rever preços</a></div>` : ""}
  <section class="block panel"><div class="head"><div><h2>Últimos meses</h2><p class="lead small" style="margin:0">Clique num mês para abrir.</p></div>
    <div class="legend"><span><i style="background:var(--pri)"></i>Faturamento</span><span><i style="background:var(--cost)"></i>Custos</span></div></div>
    <div class="months">${meses.length ? meses.map((p) => { const k = p.mes.slice(0, 7), x = resultado(p); return `<button type="button" class="mrow${k === S.mes ? " sel" : ""}" data-mes="${k}"><span>${curto(k)}</span><span class="bars"><div style="width:${(x.vendas / mx * 100).toFixed(1)}%;background:var(--pri)"></div><div style="width:${(x.gastos / mx * 100).toFixed(1)}%;background:var(--cost)"></div></span><span class="r ${x.lucro >= 0 ? "pos" : "neg"}">${x.lucro >= 0 ? "+" : "−"}${brl(Math.abs(x.lucro))}</span></button>`; }).join("") : `<div class="empty">Os meses lançados aparecem aqui.</div>`}</div>
  </section>
  <section class="block cols">
    <div class="panel"><h2>Mais vendidos</h2><p class="lead small" style="margin:0">Quantidade no mês</p><div class="rank">${top.length ? barras(top.map((p) => ({ p })), (x) => qtd(x.p.id), "var(--pri)", (v) => v.toLocaleString("pt-BR")) : `<div class="empty">Lance as quantidades em <a href="#produtos">Produtos</a>.</div>`}</div></div>
    <div class="panel"><h2>Quem mais deixa dinheiro</h2><p class="lead small" style="margin:0">Quantidade × ganho por unidade, já sem custo e taxas</p><div class="rank">${contrib.length ? barras(contrib, (x) => x.v, "var(--green)", brl) : `<div class="empty">Sem vendas por produto neste mês.</div>`}</div></div>
  </section>`;
  $("#view").querySelectorAll("[data-mes]").forEach((b) => (b.onclick = async () => { S.mes = b.dataset.mes; await carregar(); shell(); }));
}

/* ---------- vendas e custos ---------- */
function salvarPer() {
  depois("per", async () => {
    const { receitas, custos, negocio_id, mes } = S.per;
    const d = await req(sb.from("periodos").upsert({ negocio_id, mes, receitas, custos, updated_at: new Date().toISOString() }, { onConflict: "negocio_id,mes" }).select().single());
    S.per = { ...d, receitas: S.per.receitas, custos: S.per.custos };
    const i = S.periodos.findIndex((p) => p.mes === mes);
    const lin = { mes, receitas, custos };
    if (i >= 0) S.periodos[i] = lin; else { S.periodos.push(lin); S.periodos.sort((a, b) => a.mes.localeCompare(b.mes)); }
  });
}
function vLanc() {
  const p = S.per;
  $("#view").innerHTML = `<div class="head"><div><h1>Vendas e custos de ${longo(S.mes)}</h1><p class="lead">Lance os totais do mês. As parcelas de dívida ficam em <a href="#dividas">Dívidas</a>.</p></div></div>
  <div class="cols" style="margin-top:20px">
    <div class="panel"><h2>Quanto vendeu</h2><p class="lead small">Total recebido em cada canal. Os canais são definidos em <a href="#config">Configurações</a>.</p>
      <div style="margin-top:14px">${p.receitas.map((r, i) => `<div class="fl nodel"><label for="r${i}">${esc(r.nome)}</label><input id="r${i}" class="n" inputmode="decimal" placeholder="0,00" data-r="${i}" value="${inv(r.valor)}"></div>`).join("")}</div>
      <div class="tot"><span>Total vendido</span><span id="tv"></span></div><p class="small mut" id="difprod" style="margin-top:8px"></p></div>
    <div class="panel"><h2>Quanto gastou</h2><p class="lead small">Tudo o que saiu do caixa no mês, menos as parcelas.</p>
      <div style="margin-top:14px" id="lcust">${p.custos.map((c, i) => `<div class="fl"><input aria-label="Nome do custo" data-cn="${i}" value="${esc(c.nome)}"><input class="n" inputmode="decimal" placeholder="0,00" aria-label="Valor" data-cv="${i}" value="${inv(c.valor)}"><button type="button" class="x" data-cdel="${i}" aria-label="Remover ${esc(c.nome)}">×</button></div>`).join("")}</div>
      <div class="acts" style="margin-top:4px"><button type="button" id="addC">+ Adicionar custo</button></div>
      <div class="tot"><span>Total gasto</span><span id="tg"></span></div></div>
  </div>
  <div class="kpis" id="resLanc"></div>`;
  const atual = () => {
    const r = resultado(S.per); $("#tv").textContent = brl(r.vendas); $("#tg").textContent = brl(r.gastos);
    const pv = S.prods.reduce((s, x) => s + qtd(x.id) * +x.preco, 0);
    $("#difprod").textContent = pv && Math.abs(pv - r.vendas) > r.vendas * 0.03 ? `Pelas quantidades lançadas em Produtos, o total daria ${brl(pv)}. Vale conferir.` : "";
    $("#resLanc").innerHTML = `<div class="kpi main"><span class="l">Resultado do mês</span><span class="fig ${r.lucro >= 0 ? "pos" : "neg"}">${brl(r.lucro)}</span><span class="delta mut">${r.lucro >= 0 ? "lucro" : "prejuízo"} · margem ${pct(r.margem)}</span></div><div class="kpi"><span class="l">Sobra após parcelas</span><span class="fig ${r.sobra >= 0 ? "pos" : "neg"}">${brl(r.sobra)}</span><span class="delta mut">parcelas ${brl(r.parc)}</span></div>`;
  };
  atual();
  $("#view").oninput = (e) => {
    const t = e.target, d = t.dataset;
    if (d.r != null) S.per.receitas[+d.r].valor = num(t.value);
    else if (d.cn != null) S.per.custos[+d.cn].nome = t.value;
    else if (d.cv != null) S.per.custos[+d.cv].valor = num(t.value);
    else return;
    atual(); salvarPer();
  };
  $("#view").onclick = (e) => { const b = e.target.closest("[data-cdel]"); if (b) { S.per.custos.splice(+b.dataset.cdel, 1); salvarPer(); vLanc(); } };
  $("#addC").onclick = () => { S.per.custos.push({ nome: "", valor: 0 }); salvarPer(); vLanc(); $(`[data-cn="${S.per.custos.length - 1}"]`).focus(); };
}

/* ---------- produtos ---------- */
function salvarVenda(p) {
  depois("v" + p.id, async () => {
    const d = await req(sb.from("vendas").upsert({ negocio_id: S.neg.id, mes: S.mes + "-01", produto_id: p.id, qtd: qtd(p.id), preco: +p.preco, custo: +p.custo }, { onConflict: "negocio_id,mes,produto_id" }).select().single());
    S.vendas[p.id] = d;
  });
}
function vProd() {
  const cats = S.neg.categorias;
  $("#view").innerHTML = `<div class="head"><div><h1>Produtos de ${longo(S.mes)}</h1><p class="lead">Quantidade vendida no mês, preço de venda e quanto custa fazer ou comprar uma unidade. O custo é a base do preço mínimo das promoções.</p></div><button type="button" class="pri" id="addP">+ Adicionar produto</button></div>
  ${S.prods.length ? `<div class="panel scroll" style="margin-top:16px"><table class="tprod"><thead><tr><th>Produto</th><th>Categoria</th><th class="c">Qtd vendida</th><th class="c">Preço (R$)</th><th class="c">Custo de 1 (R$)</th><th class="c">Faturou</th><th class="c">Ganha por un.</th><th class="c">Mês anterior</th><th></th></tr></thead>
  <tbody>${S.prods.map((p) => `<tr data-id="${p.id}"><td><input aria-label="Nome" data-f="nome" value="${esc(p.nome)}"></td><td><select aria-label="Categoria" data-f="categoria">${[...new Set([...cats, p.categoria])].map((c) => `<option${c === p.categoria ? " selected" : ""}>${esc(c)}</option>`).join("")}</select></td><td><input class="n" inputmode="numeric" aria-label="Quantidade vendida" data-f="qtd" value="${qtd(p.id) || ""}" placeholder="0"></td><td><input class="n" inputmode="decimal" aria-label="Preço" data-f="preco" value="${inv(p.preco)}"></td><td><input class="n" inputmode="decimal" aria-label="Custo" data-f="custo" value="${inv(p.custo)}"></td><td class="c" data-o="fat"></td><td class="c" data-o="gan"></td><td class="c mut">${S.vendasAnt[p.id] ? S.vendasAnt[p.id].qtd : "–"}</td><td><button type="button" class="x" data-del aria-label="Remover ${esc(p.nome)}">×</button></td></tr>`).join("")}</tbody>
  <tfoot><tr><td colspan="5">Total pelos produtos</td><td class="c" id="ptot"></td><td colspan="3"></td></tr></tfoot></table></div>
  <p class="small mut" style="margin-top:10px">“Ganha por unidade” já desconta o custo e as taxas sobre a venda (${esc(S.neg.taxa)}%). Remover um produto o tira da lista, mas mantém o histórico dos meses anteriores.</p>`
  : `<div class="empty" style="margin-top:16px">Nenhum produto ainda. Adicione o que você vende, com preço e custo.</div>`}`;
  const linha = (tr) => {
    const p = S.prods.find((x) => x.id === tr.dataset.id), g = ganho(+p.preco, +p.custo);
    tr.querySelector('[data-o="fat"]').textContent = brl(qtd(p.id) * +p.preco);
    const e = tr.querySelector('[data-o="gan"]'); e.textContent = brl(g); e.className = "c " + (g < 0 ? "neg" : "");
  };
  const total = () => { const t = $("#ptot"); if (t) t.textContent = brl(S.prods.reduce((s, p) => s + qtd(p.id) * +p.preco, 0)); };
  $("#view").querySelectorAll("tr[data-id]").forEach(linha); total();
  $("#view").oninput = $("#view").onchange = (e) => {
    const tr = e.target.closest("tr[data-id]"); if (!tr) return;
    const p = S.prods.find((x) => x.id === tr.dataset.id), f = e.target.dataset.f;
    if (f === "qtd") { S.vendas[p.id] = { ...(S.vendas[p.id] || {}), qtd: Math.max(0, Math.round(num(e.target.value))) }; salvarVenda(p); }
    else {
      p[f] = f === "nome" || f === "categoria" ? e.target.value : num(e.target.value);
      if (f === "nome" && !p.nome.trim()) return;
      depois("p" + p.id, () => sb.from("produtos").update({ nome: p.nome, categoria: p.categoria, preco: +p.preco, custo: +p.custo }).eq("id", p.id));
      if (S.vendas[p.id] && (f === "preco" || f === "custo")) salvarVenda(p);
    }
    linha(tr); total();
  };
  $("#view").onclick = async (e) => {
    const b = e.target.closest("[data-del]"); if (!b) return;
    const id = b.closest("tr").dataset.id;
    await req(sb.from("produtos").update({ ativo: false }).eq("id", id));
    S.prods = S.prods.filter((p) => p.id !== id); vProd(); toast("Produto removido da lista.");
  };
  $("#addP").onclick = async () => {
    const p = await req(sb.from("produtos").insert({ negocio_id: S.neg.id, nome: "Novo produto", categoria: cats[0] || "Produto" }).select().single());
    S.prods.push(p); vProd(); const i = $(`tr[data-id="${p.id}"] input`); i.focus(); i.select();
  };
}

/* ---------- promoções ---------- */
function montar(titulo, itens, preco, porque, fonte, extra = "") {
  const its = itens.map((i) => ({ p: S.prods.find((x) => x.id === i.produto_id), q: Math.max(1, i.qtd || 1) })).filter((i) => i.p);
  if (!its.length) return null;
  const normal = its.reduce((s, i) => s + +i.p.preco * i.q, 0), custo = its.reduce((s, i) => s + +i.p.custo * i.q, 0);
  const min = r90(minimo(custo)); let pr = +preco || 0, corr = false;
  if (pr < min) { pr = min; corr = true; }
  if (pr >= normal) return null;
  return { titulo, its, normal, custo, preco: pr, min, corr, porque, extra, fonte, ganho: ganho(pr, custo) };
}
function calculadas() {
  const ps = S.prods.filter((p) => +p.preco > 0), cats = S.neg.categorias;
  const por = (c) => ps.filter((p) => p.categoria === c).sort((a, b) => qtd(b.id) - qtd(a.id));
  const [A, B, C] = [por(cats[0]), por(cats[1]), por(cats[2])];
  const todos = [...ps].sort((a, b) => qtd(b.id) - qtd(a.id));
  const out = [], add = (t, its, f, pq) => { const n = its.reduce((s, x) => s + +x.p.preco * (x.q || 1), 0); const o = montar(t, its.map((x) => ({ produto_id: x.p.id, qtd: x.q || 1 })), r90(n * f), pq, "calc"); if (o) out.push(o); };
  const top = A[0] || todos[0];
  if (top && B[0]) add(`Combo ${top.nome}`, [{ p: top }, { p: B[0] }, ...(C[0] ? [{ p: C[0] }] : [])], 0.85, `${top.nome} é o que mais sai (${qtd(top.id)} no mês). O combo leva junto ${B[0].nome}${C[0] ? " e " + C[0].nome : ""} e aumenta o valor de cada pedido.`);
  const parado = [...(B.length > 1 ? B : todos)].reverse().find((p) => p !== top);
  if (parado) add(`${parado.nome} com desconto`, [{ p: parado }], 0.75, `${parado.nome} vendeu ${qtd(parado.id)}, um dos menores números do mês. Desconto só na compra de outro item faz ele girar sem mudar o preço de tabela.`);
  const fraco = A.length > 1 ? A.at(-1) : todos.length > 2 ? todos.at(-1) : null;
  if (fraco && fraco !== parado) add(`Dia do ${fraco.nome}`, [{ p: fraco }], 0.85, `${fraco.nome} vendeu ${qtd(fraco.id)}. Um dia fixo da semana com preço especial ajuda a mostrar o produto.`);
  if (top) add(`Leve 2 ${top.nome}`, [{ p: top, q: 2 }], 0.88, `Para quem compra para duas pessoas: o pedido fica maior e a margem continua acima do mínimo.`);
  return out;
}
function cartoes(lista) {
  return lista.map((o) => `<article class="pc"><span class="tag${o.fonte === "ia" ? " ia" : ""}">${o.fonte === "ia" ? "Sugestão da IA" : "Calculada"}</span>
    <h3>${esc(o.titulo)}</h3><span class="items">${o.its.map((x) => (x.q > 1 ? x.q + "× " : "") + esc(x.p.nome)).join(" + ")}</span>
    <div class="price"><span class="now">${brl(o.preco)}</span><s>${brl(o.normal)}</s><span class="off">−${Math.round((1 - o.preco / o.normal) * 100)}%</span></div>
    <dl><dt>Custo dos itens</dt><dd>${brl(o.custo)}</dd><dt>Preço mínimo seguro</dt><dd>${brl(o.min)}</dd><dt>Ganha por venda</dt><dd class="${o.ganho >= 0 ? "pos" : "neg"}">${brl(o.ganho)}</dd></dl>
    <span class="chk ${o.corr ? "neg" : "pos"}">${o.corr ? "Preço sugerido estava abaixo do mínimo e foi corrigido" : "✓ Acima do preço mínimo"}</span>
    <p>${esc(o.porque)}</p>${o.extra ? `<p class="mut"><b>Como divulgar:</b> ${esc(o.extra)}</p>` : ""}</article>`).join("");
}
function vPromo() {
  const ia = (S.ideias || []).map((x) => montar(x.titulo, x.itens, x.preco, x.por_que, "ia", x.como_divulgar)).filter(Boolean);
  const calc = calculadas();
  $("#view").innerHTML = `<div class="head"><div><h1>Promoções sem prejuízo</h1><p class="lead">O preço mínimo cobre o custo dos itens, as taxas sobre a venda e a margem que você definir. Nenhuma promoção abaixo dele é mostrada: se a IA errar, o preço é corrigido para cima.</p></div></div>
  <div class="panel" style="margin-top:16px"><div class="cfgrow">
    <label class="f" for="cTaxa">Taxas sobre a venda (%)<input id="cTaxa" class="n" inputmode="decimal" value="${inv(S.neg.taxa)}"><span class="h">Cartão, aplicativo e imposto</span></label>
    <label class="f" for="cMarg">Margem mínima (%)<input id="cMarg" class="n" inputmode="decimal" value="${inv(S.neg.margem)}"><span class="h">Paga aluguel, salários e o seu lucro</span></label>
    <button type="button" class="pri" id="bIA">Gerar ideias com IA</button></div>
    <p class="small mut" id="iaMsg" style="margin:12px 0 0">A IA analisa as vendas de ${longo(S.mes)} e do mês anterior.</p></div>
  ${ia.length ? `<section class="block"><h2>Sugestões da IA</h2><div class="cards">${cartoes(ia)}</div></section>` : ""}
  <section class="block"><h2>Promoções calculadas</h2><p class="lead small">Feitas pelas regras do Lucra+ a partir dos mais e menos vendidos.</p>
  ${calc.length ? `<div class="cards">${cartoes(calc)}</div>` : `<div class="empty" style="margin-top:12px">Cadastre produtos com preço, custo e quantidade vendida em <a href="#produtos">Produtos</a>.</div>`}</section>`;
  const cfg = () => depois("neg", () => sb.from("negocios").update({ taxa: S.neg.taxa, margem: S.neg.margem }).eq("id", S.neg.id), 900);
  $("#cTaxa").onchange = (e) => { S.neg.taxa = Math.min(80, num(e.target.value)); cfg(); vPromo(); };
  $("#cMarg").onchange = (e) => { S.neg.margem = Math.min(80, num(e.target.value)); cfg(); vPromo(); };
  $("#bIA").onclick = async () => {
    const b = $("#bIA"), m = $("#iaMsg");
    if (!S.prods.some((p) => +p.preco > 0)) { m.textContent = "Cadastre os produtos com preço antes."; return; }
    b.disabled = true; m.innerHTML = '<span class="spin"></span>Analisando as vendas…';
    while (pend) await new Promise((r) => setTimeout(r, 300));
    const { data, error } = await sb.functions.invoke("sugerir-promocoes", { body: { negocio_id: S.neg.id, mes: S.mes + "-01" } });
    b.disabled = false;
    if (error) {
      let cod = ""; try { cod = (await error.context.json()).erro; } catch {}
      m.textContent = { sem_chave: "A IA ainda não foi ativada neste site (falta a chave da API no Supabase). As promoções calculadas abaixo continuam valendo.", limite: "Muitos pedidos seguidos. Tente de novo em alguns minutos.", sem_produtos: "Cadastre os produtos com preço antes." }[cod] || "Não deu para gerar as ideias agora. Tente de novo em instantes.";
      return;
    }
    S.ideias = data.promocoes; vPromo(); $("#iaMsg").textContent = `Ideias geradas agora para ${longo(S.mes)}. Os preços foram conferidos.`;
  };
}

/* ---------- dívidas ---------- */
function vDiv() {
  const r = resultado(S.per);
  const meses = r.lucro > 0 ? Math.ceil(r.deve / r.lucro) : null, mp = r.parc ? Math.ceil(r.deve / r.parc) : null;
  $("#view").innerHTML = `<div class="head"><div><h1>Dívidas</h1><p class="lead">Quanto ainda falta pagar e a parcela de cada mês. As parcelas entram na “Sobra após parcelas”.</p></div><button type="button" class="pri" id="addD">+ Adicionar dívida</button></div>
  <div class="kpis"><div class="kpi"><span class="l">Deve no total</span><span class="fig">${brl(r.deve)}</span></div><div class="kpi"><span class="l">Parcelas por mês</span><span class="fig">${brl(r.parc)}</span></div>
  <div class="kpi main"><span class="l">Sobra em ${curto(S.mes)}</span><span class="fig ${r.sobra >= 0 ? "pos" : "neg"}">${brl(r.sobra)}</span><span class="delta mut">lucro ${brl(r.lucro)} − parcelas</span></div>
  <div class="kpi"><span class="l">Tempo para quitar</span><span class="fig">${r.deve ? (mp ? mp + " meses" : "–") : "–"}</span><span class="delta mut">${r.deve ? (meses ? `pagando só as parcelas; com todo o lucro, ${meses} ${meses === 1 ? "mês" : "meses"}` : "este mês não teve lucro") : "nenhuma dívida"}</span></div></div>
  ${S.dividas.length ? `<div class="panel scroll" style="margin-top:20px"><table class="tdiv"><thead><tr><th>Credor</th><th class="c">Ainda deve (R$)</th><th class="c">Parcela/mês (R$)</th><th class="c">Parcelas restantes</th><th></th></tr></thead><tbody>
  ${S.dividas.map((d) => `<tr data-id="${d.id}"><td><input aria-label="Credor" data-f="credor" value="${esc(d.credor)}" placeholder="Ex.: Banco"></td><td><input class="n" inputmode="decimal" aria-label="Ainda deve" data-f="saldo" value="${inv(d.saldo)}"></td><td><input class="n" inputmode="decimal" aria-label="Parcela" data-f="parcela" value="${inv(d.parcela)}"></td><td class="c" data-o="rest">${+d.parcela ? Math.ceil(d.saldo / d.parcela) : "–"}</td><td><button type="button" class="x" data-del aria-label="Remover dívida">×</button></td></tr>`).join("")}
  </tbody></table></div>` : `<div class="empty" style="margin-top:20px">Nenhuma dívida cadastrada.</div>`}`;
  $("#view").oninput = (e) => {
    const tr = e.target.closest("tr[data-id]"); if (!tr) return;
    const d = S.dividas.find((x) => x.id === tr.dataset.id), f = e.target.dataset.f;
    d[f] = f === "credor" ? e.target.value : num(e.target.value);
    tr.querySelector('[data-o="rest"]').textContent = +d.parcela ? Math.ceil(d.saldo / d.parcela) : "–";
    depois("d" + d.id, () => sb.from("dividas").update({ credor: d.credor, saldo: +d.saldo, parcela: +d.parcela }).eq("id", d.id));
  };
  $("#view").onchange = (e) => { if (e.target.dataset.f && e.target.dataset.f !== "credor") setTimeout(vDiv, 800); };
  $("#view").onclick = async (e) => {
    const b = e.target.closest("[data-del]"); if (!b) return;
    const id = b.closest("tr").dataset.id;
    await req(sb.from("dividas").delete().eq("id", id)); S.dividas = S.dividas.filter((d) => d.id !== id); vDiv();
  };
  $("#addD").onclick = async () => { const d = await req(sb.from("dividas").insert({ negocio_id: S.neg.id }).select().single()); S.dividas.push(d); vDiv(); $(`tr[data-id="${d.id}"] input`).focus(); };
}

/* ---------- configurações ---------- */
function vCfg() {
  const n = S.neg;
  const lista = (id, arr, rot) => `<div id="${id}">${arr.map((v, i) => `<div class="fl nodel" style="grid-template-columns:minmax(0,1fr) 44px"><input aria-label="${rot} ${i + 1}" data-l="${id}" data-i="${i}" value="${esc(v)}"><button type="button" class="x" data-ldel="${id}" data-i="${i}" aria-label="Remover">×</button></div>`).join("")}</div><button type="button" data-ladd="${id}">+ Adicionar</button>`;
  $("#view").innerHTML = `<h1>Configurações</h1>
  <div class="cols" style="margin-top:20px">
    <div class="panel" style="display:grid;gap:16px;align-content:start"><h2>Negócio</h2>
      <label class="f" for="gNome">Nome<input id="gNome" value="${esc(n.nome)}" maxlength="120"></label>
      <label class="f" for="gSeg">Tipo<select id="gSeg">${Object.entries(SEG).map(([k, v]) => `<option value="${k}"${k === n.segmento ? " selected" : ""}>${v.nome}</option>`).join("")}</select></label>
      <div class="cfgrow"><label class="f" for="gTaxa">Taxas sobre a venda (%)<input id="gTaxa" class="n" inputmode="decimal" value="${inv(n.taxa)}"></label>
      <label class="f" for="gMarg">Margem mínima em promoções (%)<input id="gMarg" class="n" inputmode="decimal" value="${inv(n.margem)}"></label></div></div>
    <div class="panel" style="display:grid;gap:12px;align-content:start"><h2>Canais de venda</h2><p class="lead small" style="margin:0">Aparecem em “Quanto vendeu”.</p>${lista("canais", n.canais, "Canal")}</div>
    <div class="panel" style="display:grid;gap:12px;align-content:start"><h2>Categorias de produto</h2><p class="lead small" style="margin:0">A 1ª categoria é tratada como o item principal nas promoções e a 2ª como o complemento (ex.: bebida).</p>${lista("categorias", n.categorias, "Categoria")}</div>
    <div class="panel" style="display:grid;gap:12px;align-content:start"><h2>Conta</h2><p class="small mut" style="margin:0">Conectado como ${esc(S.user.email)}.</p>
      <div class="acts"><button type="button" id="bSenha">Trocar senha</button><button type="button" class="danger" id="bApagar">Excluir este negócio</button></div></div>
  </div>`;
  const salvar = () => depois("neg", () => sb.from("negocios").update({ nome: n.nome, segmento: n.segmento, taxa: n.taxa, margem: n.margem, canais: n.canais, categorias: n.categorias }).eq("id", n.id));
  $("#gNome").oninput = (e) => { if (e.target.value.trim()) { n.nome = e.target.value.trim(); $(".topbar .who b").textContent = n.nome; salvar(); } };
  $("#gSeg").onchange = (e) => { n.segmento = e.target.value; salvar(); };
  $("#gTaxa").onchange = (e) => { n.taxa = Math.min(80, num(e.target.value)); salvar(); };
  $("#gMarg").onchange = (e) => { n.margem = Math.min(80, num(e.target.value)); salvar(); };
  $("#view").oninput = (e) => { const l = e.target.dataset.l; if (!l) return; n[l][+e.target.dataset.i] = e.target.value; if (n[l].every((x) => x.trim())) salvar(); };
  $("#view").onchange = async (e) => { if (e.target.dataset.l === "canais") await carregar(); };
  $("#view").onclick = async (e) => {
    const d = e.target.closest("[data-ldel]"), a = e.target.closest("[data-ladd]");
    if (d) { const l = d.dataset.ldel; if (n[l].length <= 1) return toast("Deixe pelo menos um item."); n[l].splice(+d.dataset.i, 1); salvar(); await carregar(); vCfg(); }
    if (a) { const l = a.dataset.ladd; n[l].push(l === "canais" ? "Novo canal" : "Nova categoria"); salvar(); await carregar(); vCfg(); const all = $("#view").querySelectorAll(`#${l} input`); all[all.length - 1].select(); }
  };
  $("#bSenha").onclick = () => telaLogin("nova");
  $("#bApagar").onclick = (e) => {
    const b = e.currentTarget;
    if (b.dataset.conf !== "1") { b.dataset.conf = "1"; b.textContent = "Clique de novo para excluir tudo deste negócio"; setTimeout(() => { b.dataset.conf = ""; b.textContent = "Excluir este negócio"; }, 5000); return; }
    (async () => {
      await req(sb.from("negocios").delete().eq("id", n.id));
      S.negocios = S.negocios.filter((x) => x.id !== n.id); localStorage.removeItem("lucra_neg");
      toast("Negócio excluído."); iniciar();
    })();
  };
}

/* ---------- painel do dono ---------- */
const dataBR = (t) => (t ? new Date(t).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" }) : "–");
async function vAdmin() {
  const v = $("#view");
  v.innerHTML = `<h1>Painel do dono</h1><p class="lead"><span class="spin"></span>Carregando…</p>`;
  const [u, d] = await Promise.all([sb.rpc("admin_usuarios"), sb.rpc("admin_acessos_por_dia", { dias: 30 })]);
  if (u.error || d.error) { v.innerHTML = `<h1>Painel do dono</h1><div class="empty" style="margin-top:16px">Não foi possível carregar o painel.</div>`; return; }
  const us = u.data, dias = d.data, agora = Date.now(), DIA = 864e5;
  const novos = us.filter((x) => agora - new Date(x.criado_em) < 30 * DIA).length;
  const ativos = us.filter((x) => x.ultimo_acesso && agora - new Date(x.ultimo_acesso) < 7 * DIA).length;
  const negs = us.reduce((s, x) => s + +x.negocios, 0), semNeg = us.filter((x) => !+x.negocios).length;
  const acessos30 = dias.reduce((s, x) => s + +x.acessos, 0), mx = Math.max(1, ...dias.map((x) => +x.acessos));
  const seg = (k) => (k || "").split(", ").map((x) => (SEG[x] ? SEG[x].nome.split(" /")[0] : x)).join(", ");
  v.innerHTML = `<div class="head"><div><h1>Painel do dono</h1><p class="lead">Quem se cadastrou, quando acessou e o que já cadastrou. Valores financeiros dos negócios não aparecem aqui.</p></div><button type="button" id="bCsv">Baixar planilha (CSV)</button></div>
  <div class="kpis"><div class="kpi main"><span class="l">Pessoas cadastradas</span><span class="fig">${us.length}</span><span class="delta mut">${novos} nos últimos 30 dias</span></div>
  <div class="kpi"><span class="l">Ativas nos últimos 7 dias</span><span class="fig">${ativos}</span><span class="delta mut">${us.length ? pct(ativos / us.length) : "–"} do total</span></div>
  <div class="kpi"><span class="l">Negócios cadastrados</span><span class="fig">${negs}</span><span class="delta mut">${semNeg} ${semNeg === 1 ? "pessoa ainda sem" : "pessoas ainda sem"} negócio</span></div>
  <div class="kpi"><span class="l">Acessos em 30 dias</span><span class="fig">${acessos30}</span><span class="delta mut">aberturas do site, com login</span></div></div>
  <section class="block panel"><div class="head"><div><h2>Acessos por dia</h2><p class="lead small" style="margin:0">Últimos 30 dias. Passe o mouse para ver quantas pessoas diferentes.</p></div></div>
    <div style="display:flex;align-items:flex-end;gap:3px;height:140px;border-bottom:1px solid var(--line)">${dias.map((x) => `<div title="${esc(new Date(x.dia + "T12:00").toLocaleDateString("pt-BR"))}: ${+x.acessos} acessos, ${+x.pessoas} pessoas" style="flex:1;min-width:0;height:${Math.max(+x.acessos ? 4 : 1, (+x.acessos / mx) * 100)}%;background:${+x.acessos ? "var(--pri)" : "var(--line)"};border-radius:3px 3px 0 0"></div>`).join("")}</div>
    <div style="display:flex;justify-content:space-between" class="small mut"><span>${esc(new Date(dias[0].dia + "T12:00").toLocaleDateString("pt-BR"))}</span><span>hoje</span></div></section>
  <section class="block"><div class="head"><h2>Pessoas</h2><input id="busca" type="search" placeholder="Buscar por e-mail ou negócio" style="max-width:320px" aria-label="Buscar"></div>
  ${us.length ? `<div class="panel scroll"><table><thead><tr><th>E-mail</th><th>Cadastro</th><th>Último acesso</th><th class="c">Acessos 30d</th><th>Negócios</th><th>Tipo</th><th class="c">Meses</th><th class="c">Produtos</th></tr></thead><tbody id="tU"></tbody></table></div>` : `<div class="empty">Ninguém se cadastrou ainda.</div>`}</section>`;
  const linhas = (f) => us.filter((x) => !f || (x.email + " " + (x.nomes || "")).toLowerCase().includes(f)).map((x) => `<tr><td>${esc(x.email)}${x.confirmado ? "" : ` <span class="small neg">(não confirmou)</span>`}${x.user_id === S.user.id ? ` <span class="small mut">(você)</span>` : ""}</td><td class="num">${dataBR(x.criado_em)}</td><td class="num">${dataBR(x.ultimo_acesso || x.ultimo_login)}</td><td class="c">${+x.acessos_30d}</td><td>${esc(x.nomes || "–")}</td><td>${esc(seg(x.segmentos) || "–")}</td><td class="c">${+x.meses_lancados}</td><td class="c">${+x.produtos}</td></tr>`).join("") || `<tr><td colspan="8" class="mut">Nada encontrado.</td></tr>`;
  if ($("#tU")) $("#tU").innerHTML = linhas("");
  $("#busca").oninput = (e) => { if ($("#tU")) $("#tU").innerHTML = linhas(e.target.value.trim().toLowerCase()); };
  $("#bCsv").onclick = () => {
    const c = (x) => '"' + String(x ?? "").replace(/"/g, '""') + '"';
    const csv = "\ufeff" + [["E-mail", "Confirmado", "Cadastro", "Último acesso", "Acessos 30 dias", "Negócios", "Tipo", "Meses lançados", "Produtos"].map(c).join(";"),
      ...us.map((x) => [x.email, x.confirmado ? "sim" : "não", dataBR(x.criado_em), dataBR(x.ultimo_acesso || x.ultimo_login), x.acessos_30d, x.nomes, seg(x.segmentos), x.meses_lancados, x.produtos].map(c).join(";"))].join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); a.download = "lucra-usuarios.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
}

/* ---------- início ---------- */
let iniciando = false;
async function iniciar() {
  if (iniciando) return; iniciando = true;
  try { await iniciar2(); } finally { iniciando = false; }
}
async function iniciar2() {
  const h = new URLSearchParams(location.hash.slice(1));
  const erroLink = h.get("error_code");
  if (erroLink) history.replaceState(null, "", location.pathname);
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return telaLogin("entrar", erroLink ? (erroLink === "otp_expired" ? "!Esse link já foi usado ou venceu. Se você já tinha clicado nele antes, a conta já está confirmada: é só entrar." : "!Não foi possível abrir o link do e-mail. Tente entrar ou peça um novo link.") : "");
  if (/access_token|type=/.test(location.hash)) history.replaceState(null, "", location.pathname);
  S.user = session.user;
  try {
    const k = "lucra_acesso_" + S.user.id, ult = +sessionStorage.getItem(k) || 0;
    if (Date.now() - ult > 30 * 60 * 1000) { sessionStorage.setItem(k, Date.now()); sb.from("acessos").insert({}).then(() => {}); }
  } catch {}
  const adm = await sb.from("admins").select("user_id").maybeSingle();
  S.admin = !!adm.data;
  S.negocios = await req(sb.from("negocios").select("*").order("created_at"));
  if (!S.negocios.length) return telaNovo(true);
  const salvo = localStorage.getItem("lucra_neg");
  S.neg = S.negocios.find((n) => n.id === salvo) || S.negocios[0];
  await carregar(); shell();
}
window.addEventListener("hashchange", () => { if (S.neg && $(".shell")) shell(); });
sb.auth.onAuthStateChange((ev) => {
  if (ev === "PASSWORD_RECOVERY") telaLogin("nova");
  else if (ev === "SIGNED_OUT") { S.user = null; S.neg = null; telaLogin(); }
  else if (ev === "SIGNED_IN" && !S.user) setTimeout(iniciar, 0);
});
iniciar().catch((e) => { console.error(e); app.innerHTML = `<div class="loading">Não foi possível carregar. Atualize a página.</div>`; });
