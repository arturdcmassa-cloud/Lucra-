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
const S = { user: null, negocios: [], neg: null, mes: hoje(), per: null, prods: [], vendas: {}, dividas: [], periodos: [], ideias: null, view: "geral", admin: false, plano: null, planos: [] };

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
const LIMITE_MSG = { negocios: "negócios", produtos: "produtos", dividas: "dívidas" };
async function req(p) {
  const { data, error } = await p;
  if (error) {
    console.error(error);
    const m = /limite_plano:(\w+)/.exec(error.message || "");
    if (m) { toast(`Você chegou ao limite de ${LIMITE_MSG[m[1]] || "itens"} do plano ${S.plano?.nome || "Grátis"}. Veja os planos para liberar mais.`); location.hash = "#planos"; }
    else toast("Erro: " + (error.message || "tente de novo"));
    throw error;
  }
  return data;
}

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
  ["clientes", "Clientes", '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>'],
  ["promocoes", "Promoções", '<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>'],
  ["dividas", "Dívidas", '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>'],
  ["planos", "Planos", '<path d="M12 2l3 6.5 7 .9-5 4.8 1.2 7L12 18l-6.2 3.2L7 14.2 2 9.4l7-.9L12 2z"/>'],
  ["config", "Configurações", '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'],
];
const ICO_DONO = '<path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6l8-4z"/>';
const lim = (k) => +(S.plano?.limites?.[k] ?? 0);
const pago = () => S.plano && S.plano.id !== "gratis";
function shell() {
  const v = (location.hash.slice(1) || "geral"); S.view = VIEWS.some((x) => x[0] === v) ? v : "geral";
  if (S.view !== "clientes" && S.crm) S.crm.sel = null;
  const links = (cls) => VIEWS.map(([k, n, d]) => `<a href="#${k}"${S.view === k ? ' aria-current="page"' : ""}>${cls ? ic(d) : ""}${n}</a>`).join("") + (S.admin ? `<a href="admin.html">${cls ? ic(ICO_DONO) : ""}Painel do dono</a>` : "");
  app.innerHTML = `<div class="shell">
  <aside class="side"><div class="logo"><i>+</i>Lucra+</div><nav aria-label="Menu">${links(true)}</nav>
    <div class="neg-sel"><label class="small" for="negSel" style="color:#97a3b6">Negócio</label>
      <select id="negSel">${S.negocios.map((n) => `<option value="${n.id}"${n.id === S.neg.id ? " selected" : ""}>${esc(n.nome)}</option>`).join("")}<option value="__novo">+ Cadastrar outro negócio</option></select>
      <button type="button" id="bSair">Sair</button></div></aside>
  <div class="main">
    <header class="topbar"><div class="who"><b>${esc(S.neg.nome)}</b><span class="small mut">${esc(S.user.email)} · <a href="#planos" class="plano-tag${pago() ? " pago" : ""}">Plano ${esc(S.plano?.nome || "Grátis")}</a></span></div>
      <div class="ctl"><div class="monthnav"><button type="button" id="mAnt" aria-label="Mês anterior">‹</button><input type="month" id="mes" value="${S.mes}" aria-label="Mês"><button type="button" id="mProx" aria-label="Próximo mês">›</button></div>
      <span class="save" id="save">Salvo</span><button type="button" class="sair-top" id="bSair3">Sair</button></div></header>
    <nav class="mobnav" aria-label="Menu">${links(false)}<a href="#" id="bSair2">Sair</a></nav>
    <main class="content" id="view"></main>
  </div></div>`;
  $("#negSel").onchange = async (e) => {
    if (e.target.value === "__novo") {
      if (S.negocios.length >= lim("negocios")) { e.target.value = S.neg.id; toast(`O plano ${S.plano.nome} permite ${lim("negocios")} ${lim("negocios") === 1 ? "negócio" : "negócios"}. O Profissional permite até 5.`); location.hash = "#planos"; return; }
      return telaNovo(false);
    }
    S.neg = S.negocios.find((n) => n.id === e.target.value); localStorage.setItem("lucra_neg", S.neg.id);
    await carregar(); shell();
  };
  $("#bSair").onclick = $("#bSair2").onclick = $("#bSair3").onclick = (e) => { e.preventDefault(); sb.auth.signOut(); };
  const ir = async (k) => { if (!/^\d{4}-\d{2}$/.test(k)) return; S.mes = k; await carregar(); shell(); };
  $("#mes").onchange = (e) => ir(e.target.value);
  $("#mAnt").onclick = () => ir(addMes(S.mes, -1));
  $("#mProx").onclick = () => ir(addMes(S.mes, 1));
  if (S.mes < addMes(hoje(), -(lim("meses_historico") - 1)) && S.view !== "planos" && S.view !== "config") { bloqueio(`O plano ${S.plano.nome} mostra os últimos ${lim("meses_historico")} meses`, `${longo(S.mes)[0].toUpperCase() + longo(S.mes).slice(1)} está guardado, mas só aparece nos planos pagos. O Essencial mostra 2 anos de histórico e o Profissional, 10 anos.`); status(); return; }
  ({ geral: vGeral, lancamentos: vLanc, produtos: vProd, promocoes: vPromo, clientes: vCli, dividas: vDiv, config: vCfg, planos: vPlanos })[S.view]();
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
  const corte = addMes(hoje(), -(lim("meses_historico") - 1)) + "-01";
  const meses = [...S.periodos].filter((p) => (soma(p.receitas) || soma(p.custos)) && p.mes >= corte).slice(-12).reverse();
  const escondidos = S.periodos.filter((p) => p.mes < corte).length;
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
    ${lim("dividas") ? `<div class="kpi"><span class="l">Sobra após parcelas</span><span class="fig ${r.sobra >= 0 ? "pos" : "neg"}">${brl(r.sobra)}</span><span class="delta mut">parcelas ${brl(r.parc)}</span></div>` : ""}
  </div>
  ${abaixo.length ? `<div class="alert"><b>Atenção:</b> ${abaixo.map((p) => esc(p.nome)).join(", ")} ${abaixo.length > 1 ? "estão sendo vendidos" : "está sendo vendido"} por menos do que custa, já contando as taxas de ${esc(S.neg.taxa)}%. <a href="#produtos">Rever preços</a></div>` : ""}
  <section class="block panel"><div class="head"><div><h2>Últimos meses</h2><p class="lead small" style="margin:0">Clique num mês para abrir.</p></div>
    <div class="legend"><span><i style="background:var(--pri)"></i>Faturamento</span><span><i style="background:var(--cost)"></i>Custos</span></div></div>
    ${escondidos ? `<p class="small mut">No plano ${esc(S.plano.nome)} o histórico mostra os últimos ${lim("meses_historico")} meses. Seus lançamentos antigos continuam guardados. <a href="#planos">Ver planos</a></p>` : ""}<div class="months">${meses.length ? meses.map((p) => { const k = p.mes.slice(0, 7), x = resultado(p); return `<button type="button" class="mrow${k === S.mes ? " sel" : ""}" data-mes="${k}"><span>${curto(k)}</span><span class="bars"><div style="width:${(x.vendas / mx * 100).toFixed(1)}%;background:var(--pri)"></div><div style="width:${(x.gastos / mx * 100).toFixed(1)}%;background:var(--cost)"></div></span><span class="r ${x.lucro >= 0 ? "pos" : "neg"}">${x.lucro >= 0 ? "+" : "−"}${brl(Math.abs(x.lucro))}</span></button>`; }).join("") : `<div class="empty">Os meses lançados aparecem aqui.</div>`}</div>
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
  <div class="kpis" id="resLanc"></div>
  <div class="acts">${lim("exportar") ? `<button type="button" id="bExp">Baixar relatório de todos os meses (CSV)</button>` : `<a class="btn" href="#planos">Baixar relatório em planilha (plano Profissional)</a>`}</div>`;
  if ($("#bExp")) $("#bExp").onclick = exportar;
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
  $("#view").innerHTML = `<div class="head"><div><h1>Produtos de ${longo(S.mes)}</h1><p class="lead">${lim("produtos") < 9999 ? `Plano ${esc(S.plano.nome)}: ${S.prods.length} de ${lim("produtos")} produtos. ` : ""}Quantidade vendida no mês, preço de venda e quanto custa fazer ou comprar uma unidade. O custo é a base do preço mínimo das promoções.</p></div><button type="button" class="pri" id="addP">+ Adicionar produto</button></div>
  ${blocoCardapio()}
  ${S.prods.length ? `<div class="panel scroll" style="margin-top:16px"><table class="tprod"><thead><tr><th>Produto</th><th>Categoria</th><th class="c">Qtd vendida</th><th class="c">Preço (R$)</th><th class="c">Custo de 1 (R$)</th><th class="c">Faturou</th><th class="c">Ganha por un.</th><th class="c">Mês anterior</th><th></th></tr></thead>
  <tbody>${S.prods.map((p) => `<tr data-id="${p.id}"><td><input aria-label="Nome" data-f="nome" value="${esc(p.nome)}"></td><td><select aria-label="Categoria" data-f="categoria">${[...new Set([...cats, p.categoria])].map((c) => `<option${c === p.categoria ? " selected" : ""}>${esc(c)}</option>`).join("")}</select></td><td><input class="n" inputmode="numeric" aria-label="Quantidade vendida" data-f="qtd" value="${qtd(p.id) || ""}" placeholder="0"></td><td><input class="n" inputmode="decimal" aria-label="Preço" data-f="preco" value="${inv(p.preco)}"></td><td><input class="n" inputmode="decimal" aria-label="Custo" data-f="custo" value="${inv(p.custo)}"></td><td class="c" data-o="fat"></td><td class="c" data-o="gan"></td><td class="c mut">${S.vendasAnt[p.id] ? S.vendasAnt[p.id].qtd : "–"}</td><td><button type="button" class="x" data-del aria-label="Remover ${esc(p.nome)}">×</button></td></tr>`).join("")}</tbody>
  <tfoot><tr><td colspan="5">Total pelos produtos</td><td class="c" id="ptot"></td><td colspan="3"></td></tr></tfoot></table></div>
  <p class="small mut" style="margin-top:10px">“Ganha por unidade” já desconta o custo e as taxas sobre a venda (${esc(S.neg.taxa)}%). Remover um produto o tira da lista, mas mantém o histórico dos meses anteriores.</p>`
  : `<div class="empty" style="margin-top:16px">Nenhum produto ainda. Adicione o que você vende, com preço e custo${COMIDA.includes(S.neg.segmento) && lim("cardapio") ? ", ou envie o cardápio acima" : ""}.</div>`}`;
  const arq = $("#cdArq"); if (arq) arq.onchange = (e) => { const f = [...e.target.files]; e.target.value = ""; if (f.length) lerCardapio(f); };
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
    if (S.prods.length >= lim("produtos")) return avisoLimite("produtos", lim("produtos"));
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
  const todas = calculadas(), calc = todas.slice(0, lim("promocoes")), presas = todas.length - calc.length;
  const iaLim = lim("ia_mes"), iaUsadas = +(S.plano?.ia_usadas || 0);
  $("#view").innerHTML = `<div class="head"><div><h1>Promoções sem prejuízo</h1><p class="lead">O preço mínimo cobre o custo dos itens, as taxas sobre a venda e a margem que você definir. Nenhuma promoção abaixo dele é mostrada: se a IA errar, o preço é corrigido para cima.</p></div></div>
  <div class="panel" style="margin-top:16px"><div class="cfgrow">
    <label class="f" for="cTaxa">Taxas sobre a venda (%)<input id="cTaxa" class="n" inputmode="decimal" value="${inv(S.neg.taxa)}"><span class="h">Cartão, aplicativo e imposto</span></label>
    <label class="f" for="cMarg">Margem mínima (%)<input id="cMarg" class="n" inputmode="decimal" value="${inv(S.neg.margem)}"><span class="h">Paga aluguel, salários e o seu lucro</span></label>
    ${iaLim ? `<button type="button" class="pri" id="bIA">Gerar ideias com IA</button>` : `<a class="btn pri" href="#planos">Liberar ideias com IA</a>`}</div>
    <p class="small mut" id="iaMsg" style="margin:12px 0 0">${iaLim ? `A IA analisa as vendas de ${longo(S.mes)} e do mês anterior. Usadas este mês: ${iaUsadas} de ${iaLim}.` : "As ideias com IA fazem parte dos planos Essencial (10 por mês) e Profissional (50 por mês)."}</p></div>
  ${ia.length ? `<section class="block"><h2>Sugestões da IA</h2><div class="cards">${cartoes(ia)}</div></section>` : ""}
  <section class="block"><h2>Promoções calculadas</h2><p class="lead small">Feitas pelas regras do Lucra+ a partir dos mais e menos vendidos.</p>
  ${calc.length ? `<div class="cards">${cartoes(calc)}${presas ? `<article class="pc trava"><h3>Mais ${presas} ${presas === 1 ? "promoção pronta" : "promoções prontas"}</h3><p>No plano Grátis você vê 1 promoção calculada por mês. Os planos pagos mostram todas, mais as ideias com IA.</p><a class="btn pri" href="#planos">Ver planos</a></article>` : ""}</div>` : `<div class="empty" style="margin-top:12px">Cadastre produtos com preço, custo e quantidade vendida em <a href="#produtos">Produtos</a>.</div>`}</section>`;
  const cfg = () => depois("neg", () => sb.from("negocios").update({ taxa: S.neg.taxa, margem: S.neg.margem }).eq("id", S.neg.id), 900);
  $("#cTaxa").onchange = (e) => { S.neg.taxa = Math.min(80, num(e.target.value)); cfg(); vPromo(); };
  $("#cMarg").onchange = (e) => { S.neg.margem = Math.min(80, num(e.target.value)); cfg(); vPromo(); };
  if ($("#bIA")) $("#bIA").onclick = async () => {
    const b = $("#bIA"), m = $("#iaMsg");
    if (!S.prods.some((p) => +p.preco > 0)) { m.textContent = "Cadastre os produtos com preço antes."; return; }
    b.disabled = true; m.innerHTML = '<span class="spin"></span>Analisando as vendas…';
    while (pend) await new Promise((r) => setTimeout(r, 300));
    const { data, error } = await sb.functions.invoke("sugerir-promocoes", { body: { negocio_id: S.neg.id, mes: S.mes + "-01" } });
    b.disabled = false;
    if (error) {
      let cod = ""; try { const j = await error.context.json(); cod = j.erro; if (j.detalhe) console.warn("IA:", j.detalhe); } catch {}
      m.textContent = { sem_chave: "A IA ainda não foi ativada neste site (falta a chave da API no Supabase). As promoções calculadas abaixo continuam valendo.", chave_invalida: "A chave da IA não foi aceita pela Anthropic. Confira se ela foi copiada inteira no Supabase.", sem_credito: "A conta da IA está sem crédito. Adicione crédito em console.anthropic.com → Billing.", limite: "Muitos pedidos seguidos. Tente de novo em alguns minutos.", sem_produtos: "Cadastre os produtos com preço antes.", limite_ia: `Você já usou as ${iaLim} ideias com IA deste mês. O limite renova no dia 1º${S.plano.id === "essencial" ? ", ou passe para o Profissional (50 por mês)" : ""}.`, plano_sem_ia: "As ideias com IA fazem parte dos planos pagos." }[cod] || "Não deu para gerar as ideias agora. Tente de novo em instantes.";
      return;
    }
    S.ideias = data.promocoes; S.plano.ia_usadas = iaUsadas + 1; vPromo(); $("#iaMsg").textContent = `Ideias geradas agora para ${longo(S.mes)}. Os preços foram conferidos.`;
  };
}

/* ---------- dívidas ---------- */
function vDiv() {
  if (!lim("dividas")) return bloqueio("Controle de dívidas é dos planos pagos", "No Essencial e no Profissional você cadastra empréstimos, fornecedores e parcelas, vê quanto sobra no mês depois de pagar e em quanto tempo quita tudo.");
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
  $("#addD").onclick = async () => {
    if (S.dividas.length >= lim("dividas")) return avisoLimite("dívidas", lim("dividas")); const d = await req(sb.from("dividas").insert({ negocio_id: S.neg.id }).select().single()); S.dividas.push(d); vDiv(); $(`tr[data-id="${d.id}"] input`).focus(); };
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

/* ---------- clientes (CRM) ---------- */
const COMIDA = ["hamburgueria", "pizzaria", "restaurante", "cafeteria"];
const dataBR = (d) => (d ? new Date(d.length === 10 ? d + "T12:00" : d).toLocaleDateString("pt-BR") : "–");
const diaHoje = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const zap = (t) => { let d = String(t || "").replace(/\D/g, ""); if (!d) return ""; if (d.length <= 11) d = "55" + d; return "https://wa.me/" + d; };
async function carregarCrm() {
  const n = S.neg.id;
  const [cl, it] = await Promise.all([
    req(sb.from("clientes").select("*").eq("negocio_id", n).order("nome")),
    req(sb.from("interacoes").select("*").eq("negocio_id", n).order("em", { ascending: false }).limit(5000)),
  ]);
  S.crm = { neg: n, clientes: cl, inter: it, filtro: S.crm?.neg === n ? S.crm.filtro : "todos", busca: S.crm?.neg === n ? S.crm.busca : "", sel: S.crm?.neg === n ? S.crm.sel : null };
}
function resumoCli(c) {
  const its = S.crm.inter.filter((i) => i.cliente_id === c.id), compras = its.filter((i) => i.tipo === "compra");
  return { its, compras: compras.length, gasto: soma(compras), ultima: compras[0]?.em || null };
}
async function vCli() {
  if (S.crm?.neg !== S.neg.id) { $("#view").innerHTML = `<div class="loading" style="height:40vh"><span class="spin"></span>Carregando clientes…</div>`; await carregarCrm(); if (S.view !== "clientes") return; }
  const C = S.crm;
  if (C.sel && C.clientes.some((c) => c.id === C.sel)) return vCliente(C.sel);
  C.sel = null;
  const mesNum = S.mes.slice(5, 7), limite30 = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const lista = C.clientes.map((c) => ({ c, r: resumoCli(c) }));
  const comprasMes = C.inter.filter((i) => i.tipo === "compra" && i.em.slice(0, 7) === S.mes);
  const kNovos = C.clientes.filter((c) => c.created_at.slice(0, 7) === S.mes).length;
  const kCompraram = new Set(comprasMes.map((i) => i.cliente_id)).size;
  const ticket = comprasMes.length ? soma(comprasMes) / comprasMes.length : 0;
  const F = {
    todos: ["Todos", () => true],
    aniver: [`Aniversariantes de ${MESES[+mesNum - 1]}`, (x) => x.c.aniversario && x.c.aniversario.slice(5, 7) === mesNum],
    sumidos: ["Sumidos há +30 dias", (x) => x.r.ultima && x.r.ultima < limite30],
    melhores: ["Melhores clientes", (x) => x.r.gasto > 0],
  };
  const q = C.busca.trim().toLowerCase();
  let vis = lista.filter(F[C.filtro][1]).filter((x) => !q || [x.c.nome, x.c.telefone, x.c.email, ...(x.c.etiquetas || [])].join(" ").toLowerCase().includes(q));
  if (C.filtro === "melhores") vis = vis.sort((a, b) => b.r.gasto - a.r.gasto).slice(0, 20);
  if (C.filtro === "aniver") vis = vis.sort((a, b) => a.c.aniversario.slice(8) < b.c.aniversario.slice(8) ? -1 : 1);
  $("#view").innerHTML = `<div class="head"><div><h1>Clientes</h1><p class="lead">Quem compra de você, quanto gasta e quando voltou pela última vez. Use para chamar no WhatsApp quem sumiu ou faz aniversário.</p></div><button type="button" class="pri" id="addC">+ Novo cliente</button></div>
  <div class="kpis"><div class="kpi"><span class="l">Clientes cadastrados</span><span class="fig">${C.clientes.length}</span></div>
  <div class="kpi"><span class="l">Novos em ${curto(S.mes)}</span><span class="fig">${kNovos}</span></div>
  <div class="kpi"><span class="l">Compraram em ${curto(S.mes)}</span><span class="fig">${kCompraram}</span></div>
  <div class="kpi"><span class="l">Ticket médio em ${curto(S.mes)}</span><span class="fig">${brl(ticket)}</span><span class="delta mut">${comprasMes.length} ${comprasMes.length === 1 ? "compra registrada" : "compras registradas"}</span></div></div>
  <div class="crmbar"><div class="chips" role="group" aria-label="Filtro">${Object.entries(F).map(([k, [n]]) => `<button type="button" data-filtro="${k}" aria-pressed="${C.filtro === k}">${esc(n)}</button>`).join("")}</div>
  <input type="search" id="cBusca" placeholder="Buscar nome, telefone ou etiqueta" aria-label="Buscar cliente" value="${esc(C.busca)}"></div>
  ${vis.length ? `<div class="panel scroll" style="margin-top:12px;padding:0"><table class="tcli"><thead><tr><th>Cliente</th><th>Telefone</th><th class="c">Compras</th><th class="c">Total gasto</th><th class="c">Última compra</th><th>Etiquetas</th></tr></thead><tbody>
  ${vis.map(({ c, r }) => `<tr data-cli="${c.id}" tabindex="0"><td><b>${esc(c.nome)}</b>${c.aniversario && c.aniversario.slice(5, 7) === mesNum ? ` <span class="etq">🎂 ${esc(c.aniversario.slice(8, 10))}/${esc(mesNum)}</span>` : ""}</td><td>${esc(c.telefone || "–")}</td><td class="c">${r.compras}</td><td class="c">${brl(r.gasto)}</td><td class="c${r.ultima && r.ultima < limite30 ? " neg" : ""}">${dataBR(r.ultima)}</td><td>${(c.etiquetas || []).map((e) => `<span class="etq">${esc(e)}</span>`).join(" ")}</td></tr>`).join("")}
  </tbody></table></div>` : `<div class="empty" style="margin-top:12px">${C.clientes.length ? "Nenhum cliente neste filtro." : "Nenhum cliente ainda. Cadastre quem compra de você para acompanhar as compras e chamar de volta quem sumiu."}</div>`}`;
  $("#view").oninput = (e) => { if (e.target.id === "cBusca") { C.busca = e.target.value; clearTimeout(vCli.t); vCli.t = setTimeout(() => { vCli(); const i = $("#cBusca"); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); } };
  $("#view").onchange = null;
  const abrir = (tr) => { C.sel = tr.dataset.cli; vCli(); window.scrollTo(0, 0); };
  $("#view").onclick = (e) => {
    const f = e.target.closest("[data-filtro]"); if (f) { C.filtro = f.dataset.filtro; return vCli(); }
    const tr = e.target.closest("tr[data-cli]"); if (tr) abrir(tr);
  };
  $("#view").onkeydown = (e) => { const tr = e.target.closest("tr[data-cli]"); if (tr && e.key === "Enter") abrir(tr); };
  $("#addC").onclick = async () => {
    const c = await req(sb.from("clientes").insert({ negocio_id: S.neg.id, nome: "Novo cliente" }).select().single());
    C.clientes.push(c); C.sel = c.id; vCli(); const i = $("#cNome"); i.focus(); i.select();
  };
}
function vCliente(id) {
  const C = S.crm, c = C.clientes.find((x) => x.id === id), r = resumoCli(c), w = zap(c.telefone);
  const TIPO = { compra: "Compra", contato: "Contato", nota: "Anotação" };
  $("#view").innerHTML = `<p style="margin:0 0 8px"><a href="#clientes" id="cVolta">‹ Todos os clientes</a></p>
  <div class="head"><div><h1>${esc(c.nome)}</h1><p class="lead">${r.compras} ${r.compras === 1 ? "compra" : "compras"} · ${brl(r.gasto)} no total${r.compras ? ` · ticket médio ${brl(r.gasto / r.compras)}` : ""} · última compra ${dataBR(r.ultima)}</p></div>
  <div class="acts" style="margin:0">${w ? `<a class="btn pri" href="${w}" target="_blank" rel="noopener">Chamar no WhatsApp</a>` : ""}<button type="button" id="cDel">Excluir cliente</button></div></div>
  <div class="crmgrid">
  <section class="panel"><h2 style="margin-top:0">Dados</h2><div class="fgrid">
    <label class="f">Nome<input id="cNome" data-f="nome" value="${esc(c.nome)}"></label>
    <label class="f">Telefone / WhatsApp<input data-f="telefone" inputmode="tel" value="${esc(c.telefone || "")}" placeholder="(11) 91234-5678"></label>
    <label class="f">E-mail<input data-f="email" type="email" value="${esc(c.email || "")}"></label>
    <label class="f">Aniversário<input data-f="aniversario" type="date" value="${esc(c.aniversario || "")}"></label>
    <label class="f">Como conheceu<input data-f="origem" value="${esc(c.origem || "")}" placeholder="Instagram, indicação, aplicativo…"></label>
    <label class="f">Etiquetas<input data-f="etiquetas" value="${esc((c.etiquetas || []).join(", "))}" placeholder="vip, delivery"><span class="h">Separe por vírgula</span></label>
    <label class="f" style="grid-column:1/-1">Observações<textarea data-f="notas" rows="3" placeholder="Preferências, alergias, endereço…">${esc(c.notas || "")}</textarea></label>
  </div></section>
  <section class="panel"><h2 style="margin-top:0">Histórico</h2>
    <form id="fInt" class="fint"><select id="iTipo" aria-label="Tipo"><option value="compra">Compra</option><option value="contato">Contato</option><option value="nota">Anotação</option></select>
    <input id="iValor" class="n" inputmode="decimal" placeholder="Valor (R$)" aria-label="Valor"><input id="iData" type="date" value="${diaHoje()}" aria-label="Data">
    <input id="iDesc" placeholder="O que foi? Ex.: 2 lanches + refri" aria-label="Descrição" style="grid-column:1/-1"><button type="submit" class="pri" style="grid-column:1/-1">Registrar</button></form>
    ${r.its.length ? `<ol class="timeline">${r.its.map((i) => `<li data-int="${i.id}" class="t-${i.tipo}"><div><b>${TIPO[i.tipo]}${i.tipo === "compra" ? " · " + brl(i.valor) : ""}</b><span class="small mut"> ${dataBR(i.em)}</span>${i.descricao ? `<p>${esc(i.descricao)}</p>` : ""}</div><button type="button" class="x" data-delint aria-label="Apagar registro">×</button></li>`).join("")}</ol>` : `<p class="small mut">Nada registrado ainda.</p>`}
  </section></div>`;
  $("#cVolta").onclick = (e) => { e.preventDefault(); C.sel = null; vCli(); };
  $("#view").onkeydown = null;
  $("#view").oninput = $("#view").onchange = (e) => {
    const f = e.target.dataset.f; if (!f) return;
    let v = e.target.value;
    if (f === "etiquetas") v = v.split(",").map((s) => s.trim()).filter(Boolean);
    else if (f === "aniversario") v = v || null;
    else if (f === "nome" && !v.trim()) return;
    c[f] = v;
    if (f === "nome") $("#view h1").textContent = v;
    depois("c" + c.id, () => sb.from("clientes").update({ nome: c.nome, telefone: c.telefone, email: c.email, aniversario: c.aniversario, origem: c.origem, etiquetas: c.etiquetas || [], notas: c.notas }).eq("id", c.id));
    if (f === "telefone" && e.type === "change") vCliente(id);
  };
  $("#iTipo").onchange = (e) => { e.stopPropagation(); $("#iValor").hidden = e.target.value !== "compra"; };
  $("#fInt").onsubmit = async (e) => {
    e.preventDefault();
    const tipo = $("#iTipo").value, valor = tipo === "compra" ? num($("#iValor").value) : 0;
    if (tipo === "compra" && !valor) { toast("Informe o valor da compra."); $("#iValor").focus(); return; }
    const em = ($("#iData").value || diaHoje()) + "T12:00:00-03:00";
    const i = await req(sb.from("interacoes").insert({ negocio_id: S.neg.id, cliente_id: c.id, tipo, valor, descricao: $("#iDesc").value.trim(), em }).select().single());
    C.inter.push(i); C.inter.sort((a, b) => (a.em < b.em ? 1 : a.em > b.em ? -1 : 0)); vCliente(id); toast("Registrado.");
  };
  $("#view").onclick = async (e) => {
    const b = e.target.closest("[data-delint]");
    if (b) { const iid = b.closest("li").dataset.int; await req(sb.from("interacoes").delete().eq("id", iid)); C.inter = C.inter.filter((x) => x.id !== iid); return vCliente(id); }
    if (e.target.id === "cDel") {
      if (!confirm(`Excluir ${c.nome} e todo o histórico dessa pessoa?`)) return;
      await req(sb.from("clientes").delete().eq("id", c.id));
      C.clientes = C.clientes.filter((x) => x.id !== c.id); C.inter = C.inter.filter((x) => x.cliente_id !== c.id); C.sel = null; vCli(); toast("Cliente excluído.");
    }
  };
}

/* ---------- cardápio com IA ---------- */
function blocoCardapio() {
  if (!COMIDA.includes(S.neg.segmento)) return "";
  if (!lim("cardapio")) return `<div class="panel cardapio trava" style="margin-top:16px"><div><h2>Cadastre os produtos pelo cardápio</h2><p class="small mut" style="margin:4px 0 0">Mande a foto ou o PDF do cardápio e a IA cria a lista de produtos com nome, categoria e preço. Disponível nos planos Essencial e Profissional.</p></div><a class="btn pri" href="#planos">Ver planos</a></div>`;
  return `<div class="panel cardapio" style="margin-top:16px"><div><h2>Cadastre os produtos pelo cardápio</h2><p class="small mut" style="margin:4px 0 0" id="cdMsg">Tire fotos do cardápio (pode escolher várias de uma vez, uma por página) ou mande o PDF. A IA lê os itens e você revisa antes de salvar. Usa 1 das ${lim("ia_mes")} análises com IA do mês (usadas: ${+(S.plano?.ia_usadas || 0)}).</p></div>
  <label class="btn pri" for="cdArq">Enviar fotos do cardápio</label><input type="file" id="cdArq" accept="image/*,application/pdf" multiple hidden></div><div id="cdRev"></div>`;
}
// Converte qualquer foto (inclusive de iPhone) em JPEG de até 2000 px, para enviar rápido e a IA ler bem
async function prepararFoto(file) {
  let img;
  try { img = await createImageBitmap(file); }
  catch { img = await new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = URL.createObjectURL(file); }); }
  const w = img.width, h = img.height, k = Math.min(1, 2000 / Math.max(w, h));
  const cv = document.createElement("canvas"); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
  cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
  return await new Promise((ok) => cv.toBlob(ok, "image/jpeg", 0.85));
}
async function lerCardapio(files) {
  const m = $("#cdMsg"), lbl = $('label[for="cdArq"]');
  files = [...files].slice(0, 8);
  if (!files.length) return;
  if (+(S.plano?.ia_usadas || 0) >= lim("ia_mes")) { m.textContent = `Você já usou as ${lim("ia_mes")} análises com IA deste mês. O limite renova no dia 1º.`; return; }
  lbl.classList.add("off"); m.innerHTML = `<span class="spin"></span>Preparando ${files.length === 1 ? "o arquivo" : files.length + " arquivos"}…`;
  const caminhos = [];
  try {
    for (const f of files) {
      const pdf = f.type === "application/pdf" || /\.pdf$/i.test(f.name);
      let blob = f, ext = "pdf";
      if (!pdf) {
        try { blob = await prepararFoto(f); ext = "jpg"; }
        catch { throw new Error("foto"); }
      } else if (f.size > 10 * 1024 * 1024) throw new Error("grande");
      const caminho = `${S.neg.id}/${crypto.randomUUID()}.${ext}`;
      m.innerHTML = `<span class="spin"></span>Enviando ${caminhos.length + 1} de ${files.length}…`;
      const up = await sb.storage.from("cardapios").upload(caminho, blob, { contentType: pdf ? "application/pdf" : "image/jpeg" });
      if (up.error) { console.error(up.error); throw new Error("envio"); }
      caminhos.push(caminho);
    }
  } catch (e) {
    lbl.classList.remove("off");
    m.textContent = { foto: "Não foi possível abrir uma das fotos. Tente tirar a foto de novo ou mande como print da tela.", grande: "O PDF passa de 10 MB. Mande fotos das páginas no lugar dele." }[e.message] || "Não foi possível enviar o arquivo. Confira a internet e tente de novo.";
    return;
  }
  m.innerHTML = `<span class="spin"></span>A IA está lendo o cardápio. Pode levar até um minuto…`;
  const { data, error } = await sb.functions.invoke("ler-cardapio", { body: { negocio_id: S.neg.id, caminhos } });
  lbl.classList.remove("off");
  if (error) {
    let cod = ""; try { const j = await error.context.json(); cod = j.erro; if (j.detalhe) console.warn("IA:", j.detalhe); } catch {}
    m.textContent = {
      sem_chave: "A IA ainda não foi ativada neste site (falta a chave da API no Supabase). Cadastre os produtos à mão por enquanto.",
      plano_sem_cardapio: "A leitura de cardápio faz parte dos planos pagos.",
      limite_ia: `Você já usou as ${lim("ia_mes")} análises com IA deste mês. O limite renova no dia 1º.`,
      chave_invalida: "A chave da IA não foi aceita pela Anthropic. Confira se ela foi copiada inteira no Supabase.", sem_credito: "A conta da IA está sem crédito. Adicione crédito em console.anthropic.com → Billing.", limite: "Muitos pedidos seguidos. Tente de novo em alguns minutos.",
      arquivo_ilegivel: "A IA não conseguiu ler esse arquivo. Tente uma foto mais nítida, de frente e com boa luz.",
      formato_arquivo: "Envie uma foto (JPG, PNG ou WEBP) ou um PDF.",
      arquivo_grande: "O arquivo passa de 10 MB.",
      segmento: "A leitura de cardápio é para negócios de comida. Confira o tipo do negócio em Configurações.",
    }[cod] || "Não deu para ler o cardápio agora. Tente de novo em instantes.";
    return;
  }
  S.plano.ia_usadas = +(S.plano.ia_usadas || 0) + 1;
  const ja = new Set(S.prods.map((p) => p.nome.trim().toLowerCase()));
  const itens = (data.itens || []).map((i) => ({ ...i, repetido: ja.has(i.nome.trim().toLowerCase()) }));
  if (!itens.length) { m.textContent = "A IA não encontrou itens com nome nesse arquivo. Tente uma foto mais nítida."; return; }
  m.textContent = `A IA encontrou ${itens.length} ${itens.length === 1 ? "item" : "itens"}. Revise abaixo e salve.`;
  revisaoCardapio(itens);
}
function revisaoCardapio(itens) {
  const cats = S.neg.categorias, novos = itens.filter((i) => !i.repetido).length;
  $("#cdRev").innerHTML = `<div class="panel scroll" style="margin-top:12px"><h2 style="margin-top:0">Revise antes de salvar</h2>
  <p class="small mut">O <b>custo é uma estimativa da IA</b> para você não começar do zero: confira com os seus valores reais, porque ele define o preço mínimo das promoções. Itens que já existem na sua lista vêm desmarcados.</p>
  <table class="tprod"><thead><tr><th><input type="checkbox" id="cdTodos" aria-label="Marcar todos"${novos === itens.length ? " checked" : ""}></th><th>Produto</th><th>Categoria</th><th class="c">Preço (R$)</th><th class="c">Custo estimado (R$)</th></tr></thead><tbody>
  ${itens.map((i, k) => `<tr data-k="${k}"><td><input type="checkbox" data-ok aria-label="Importar ${esc(i.nome)}"${i.repetido ? "" : " checked"}></td><td><input data-f="nome" aria-label="Nome" value="${esc(i.nome)}">${i.repetido ? `<span class="small mut"> já cadastrado</span>` : ""}${i.descricao ? `<div class="small mut">${esc(i.descricao)}</div>` : ""}</td>
  <td><select data-f="categoria" aria-label="Categoria">${[...new Set([...cats, i.categoria])].map((c) => `<option${c === i.categoria ? " selected" : ""}>${esc(c)}</option>`).join("")}</select></td>
  <td><input class="n" data-f="preco" inputmode="decimal" aria-label="Preço" value="${inv(i.preco)}"></td><td><input class="n" data-f="custo" inputmode="decimal" aria-label="Custo estimado" value="${inv(i.custo)}"></td></tr>`).join("")}
  </tbody></table><div class="acts"><button type="button" class="pri" id="cdSalvar">Adicionar marcados aos produtos</button><button type="button" id="cdCancelar">Descartar</button></div></div>`;
  const rev = $("#cdRev");
  rev.oninput = rev.onchange = (e) => {
    e.stopPropagation();
    if (e.target.id === "cdTodos") { rev.querySelectorAll("[data-ok]").forEach((c) => (c.checked = e.target.checked)); return; }
    const tr = e.target.closest("tr[data-k]"), f = e.target.dataset.f; if (!tr || !f) return;
    itens[+tr.dataset.k][f] = f === "preco" || f === "custo" ? num(e.target.value) : e.target.value;
  };
  rev.onclick = async (e) => {
    e.stopPropagation();
    if (e.target.id === "cdCancelar") { rev.innerHTML = ""; return; }
    if (e.target.id !== "cdSalvar") return;
    const ja = new Set(S.prods.map((p) => p.nome.trim().toLowerCase())), vistos = new Set();
    const sel = [...rev.querySelectorAll("tr[data-k]")].filter((tr) => tr.querySelector("[data-ok]").checked).map((tr) => itens[+tr.dataset.k])
      .filter((i) => { const n = i.nome.trim().toLowerCase(); if (!n || ja.has(n) || vistos.has(n)) return false; vistos.add(n); return true; });
    if (!sel.length) { toast("Nenhum item novo marcado."); return; }
    e.target.disabled = true;
    try {
      const novos = await req(sb.from("produtos").insert(sel.map((i) => ({ negocio_id: S.neg.id, nome: i.nome.trim().slice(0, 120), categoria: i.categoria, preco: +i.preco || 0, custo: +i.custo || 0 }))).select());
      S.prods.push(...novos); vProd(); toast(`${novos.length} ${novos.length === 1 ? "produto adicionado" : "produtos adicionados"}. Confira os custos.`);
    } catch { e.target.disabled = false; }
  };
}

/* ---------- planos ---------- */
function avisoLimite(o, n) { toast(`O plano ${S.plano.nome} permite até ${n} ${o}. Veja os planos para liberar mais.`); location.hash = "#planos"; }
function bloqueio(t, d) {
  $("#view").innerHTML = `<div class="empty" style="margin-top:24px;display:grid;gap:12px;justify-items:center"><h2>${esc(t)}</h2><p style="max-width:52ch;margin:0">${esc(d)}</p><div class="acts" style="justify-content:center;margin:0"><a class="btn pri" href="#planos">Ver planos</a><button type="button" id="bHoje">Voltar para a visão geral</button></div></div>`;
  $("#bHoje").onclick = async () => { const outroMes = S.mes !== hoje(); S.mes = hoje(); location.hash = "#geral"; if (outroMes) { await carregar(); shell(); } };
}
const RECURSOS = (l) => [
  `${l.negocios} ${l.negocios === 1 ? "negócio" : "negócios"}`,
  l.produtos >= 9999 ? "Produtos ilimitados" : `Até ${l.produtos} produtos`,
  l.dividas >= 9999 ? "Controle de dívidas e parcelas" : l.dividas ? `Até ${l.dividas} dívidas` : "Sem controle de dívidas",
  `Histórico de ${l.meses_historico % 12 === 0 ? (l.meses_historico / 12 === 1 ? "1 ano" : l.meses_historico / 12 + " anos") : l.meses_historico + " meses"}`,
  l.promocoes >= 99 ? "Todas as promoções calculadas" : `${l.promocoes} promoção calculada por mês`,
  l.ia_mes ? `${l.ia_mes} ideias com IA por mês` : "Sem ideias com IA",
  "Clientes (CRM) com histórico de compras",
  l.cardapio ? "Leitura de cardápio com IA (comida)" : "Sem leitura de cardápio com IA",
  l.exportar ? "Relatórios em planilha (CSV)" : null,
].filter(Boolean);
function vPlanos() {
  const pl = S.planos, atual = S.plano.id, pedido = S.plano.pedido;
  const ate = S.plano.valido_ate ? new Date(S.plano.valido_ate).toLocaleDateString("pt-BR") : null;
  $("#view").innerHTML = `<h1>Planos</h1><p class="lead">Seu plano atual é o <b>${esc(S.plano.nome)}</b>${ate ? `, válido até ${esc(ate)}` : ""}. ${pedido ? `Você pediu o plano ${esc(pl.find((p) => p.id === pedido)?.nome || pedido)}: assim que o pagamento for confirmado, ele é liberado.` : "Mude quando quiser, sem fidelidade."}</p>
  <div class="planos">${pl.map((p) => `<article class="plano${p.id === "essencial" ? " destaque" : ""}${p.id === atual ? " atual" : ""}">
    ${p.id === "essencial" ? `<span class="selo">Mais escolhido</span>` : ""}
    <h2>${esc(p.nome)}</h2><p class="mut small" style="margin:0">${{ gratis: "Para conhecer e organizar o básico.", essencial: "Para quem quer controlar o mês e vender mais.", profissional: "Para quem tem mais de um negócio ou loja." }[p.id] || ""}</p>
    <div class="preco">${+p.preco_mensal ? `<b>${brl(p.preco_mensal)}</b><span class="mut">/mês</span>` : `<b>R$ 0</b><span class="mut">para sempre</span>`}</div>
    <ul>${RECURSOS(p.limites).map((r) => `<li${/^Sem /.test(r) ? ' class="nao"' : ""}>${esc(r)}</li>`).join("")}</ul>
    ${p.id === atual ? `<button type="button" disabled>Seu plano atual</button>` : p.id === "gratis" ? `<span class="small mut">Para voltar ao Grátis, fale com o suporte.</span>` : pedido === p.id ? `<button type="button" disabled>Pedido enviado</button>` : `<button type="button" class="${p.id === "essencial" ? "pri" : ""}" data-pedir="${p.id}">Quero o ${esc(p.nome)}</button>`}
  </article>`).join("")}</div>
  <p class="small mut" style="margin-top:16px">Ao pedir um plano, você recebe por e-mail (${esc(S.user.email)}) as instruções de pagamento por Pix. O plano é liberado assim que o pagamento é confirmado, normalmente no mesmo dia. Seus dados continuam guardados se você mudar de plano.</p>`;
  $("#view").onclick = async (e) => {
    const b = e.target.closest("[data-pedir]"); if (!b) return;
    b.disabled = true;
    try {
      await req(sb.from("pedidos_plano").insert({ plano: b.dataset.pedir }));
      S.plano.pedido = b.dataset.pedir; vPlanos(); toast("Pedido enviado. Você vai receber as instruções de pagamento por e-mail.");
    } catch { b.disabled = false; }
  };
}
function exportar() {
  const c = (x) => '"' + String(x ?? "").replace(/"/g, '""') + '"';
  const linhas = [["Mês", "Faturamento", "Custos", "Resultado", "Margem"].map(c).join(";")];
  for (const p of S.periodos) { const r = resultado(p); linhas.push([p.mes.slice(0, 7), r.vendas.toFixed(2).replace(".", ","), r.gastos.toFixed(2).replace(".", ","), r.lucro.toFixed(2).replace(".", ","), (r.margem * 100).toFixed(1).replace(".", ",") + "%"].map(c).join(";")); }
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + linhas.join("\r\n")], { type: "text/csv;charset=utf-8" }));
  a.download = `lucra-${S.neg.nome.replace(/[^\w-]+/g, "-").toLowerCase()}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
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
  const [adm, mp, pls] = await Promise.all([sb.from("admins").select("user_id").maybeSingle(), sb.rpc("meu_plano"), sb.from("planos").select("*").order("ordem")]);
  S.admin = !!adm.data;
  S.planos = pls.data || [];
  S.plano = mp.data || { id: "gratis", nome: "Grátis", limites: S.planos[0]?.limites || { negocios: 1, produtos: 9999, dividas: 0, ia_mes: 0, meses_historico: 12, promocoes: 1, exportar: false, cardapio: false } };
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
