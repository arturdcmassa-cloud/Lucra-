import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm";
import { SUPABASE_URL, SUPABASE_KEY } from "./config.js";

const sb = createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = (s) => document.querySelector(s);
const root = $("#dono");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const brl = (v) => (+v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const data = (t, hora = true) => (t ? new Date(t).toLocaleString("pt-BR", hora ? { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" } : { day: "2-digit", month: "2-digit", year: "numeric" }) : "–");
const DIA = 864e5;
const SEG = { hamburgueria: "Hamburgueria", pizzaria: "Pizzaria", restaurante: "Restaurante", cafeteria: "Cafeteria", loja: "Loja", servicos: "Serviços", outro: "Outro" };
function toast(t) { const e = $("#toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove("on"), 3200); }

let planos = [], us = [], dias = [], filtro = "", soPlano = "", eu = "";

async function carregar() {
  const [u, d, p] = await Promise.all([sb.rpc("admin_usuarios"), sb.rpc("admin_acessos_por_dia", { dias: 30 }), sb.from("planos").select("*").order("ordem")]);
  if (u.error || d.error) throw u.error || d.error;
  us = u.data; dias = d.data; planos = p.data || [];
}
const preco = (id) => +(planos.find((p) => p.id === id)?.preco_mensal || 0);
const nomePlano = (id) => planos.find((p) => p.id === id)?.nome || id;

function render() {
  const agora = Date.now();
  const pagantes = us.filter((x) => x.plano !== "gratis" && x.user_id !== eu); // a conta do dono não conta como receita
  const mrr = pagantes.reduce((s, x) => s + preco(x.plano), 0);
  const pedidos = us.filter((x) => x.pedido);
  const novos = us.filter((x) => agora - new Date(x.criado_em) < 30 * DIA).length;
  const ativos = us.filter((x) => x.ultimo_acesso && agora - new Date(x.ultimo_acesso) < 7 * DIA).length;
  const vencendo = pagantes.filter((x) => x.valido_ate && new Date(x.valido_ate) - agora < 7 * DIA);
  const porPlano = planos.map((p) => ({ p, n: us.filter((x) => x.plano === p.id).length }));
  const mxP = Math.max(1, ...porPlano.map((x) => x.n));
  const acessos30 = dias.reduce((s, x) => s + +x.acessos, 0), mx = Math.max(1, ...dias.map((x) => +x.acessos));

  root.innerHTML = `
  <div class="head"><div><h1>${pagantes.length ? `${brl(mrr)} por mês em assinaturas` : "Nenhum assinante pago ainda"}</h1>
    <p class="lead">${us.length} ${us.length === 1 ? "pessoa cadastrada" : "pessoas cadastradas"}, ${pagantes.length} ${pagantes.length === 1 ? "pagando" : "pagando"}${pedidos.length ? `, ${pedidos.length} ${pedidos.length === 1 ? "pedido aguardando" : "pedidos aguardando"} liberação` : ""}.</p></div>
    <button type="button" id="bCsv">Baixar planilha (CSV)</button></div>
  <div class="kpis">
    <div class="kpi main"><span class="l">Receita mensal</span><span class="fig">${brl(mrr)}</span><span class="delta mut">${brl(mrr * 12)} por ano</span></div>
    <div class="kpi"><span class="l">Assinantes pagos</span><span class="fig">${pagantes.length}</span><span class="delta mut">${us.length ? Math.round(pagantes.length / us.length * 100) : 0}% dos cadastros</span></div>
    <div class="kpi"><span class="l">Pedidos aguardando</span><span class="fig ${pedidos.length ? "neg" : ""}">${pedidos.length}</span><span class="delta mut">liberar após o Pix</span></div>
    <div class="kpi"><span class="l">Cadastros</span><span class="fig">${us.length}</span><span class="delta mut">${novos} nos últimos 30 dias</span></div>
    <div class="kpi"><span class="l">Ativos em 7 dias</span><span class="fig">${ativos}</span><span class="delta mut">${acessos30} acessos em 30 dias</span></div>
  </div>

  ${pedidos.length ? `<section class="block"><h2>Pedidos de plano</h2><p class="lead small">Envie as instruções de Pix para o e-mail da pessoa. Quando o pagamento cair, clique em liberar.</p>
  <div class="panel scroll" style="margin-top:12px"><table><thead><tr><th>E-mail</th><th>Plano pedido</th><th class="c">Valor</th><th>Pedido em</th><th>Negócios</th><th></th></tr></thead><tbody>
  ${pedidos.map((x) => `<tr><td><a href="mailto:${esc(x.email)}">${esc(x.email)}</a></td><td><span class="pill ${esc(x.pedido)}">${esc(nomePlano(x.pedido))}</span></td><td class="c">${brl(preco(x.pedido))}/mês</td><td class="num">${data(x.pedido_em)}</td><td>${esc(x.nomes || "–")}</td>
  <td><div class="rowacts"><button type="button" class="pri" data-lib="${x.user_id}" data-plano="${esc(x.pedido)}" data-meses="1">Liberar 1 mês</button><button type="button" data-lib="${x.user_id}" data-plano="${esc(x.pedido)}" data-meses="12">Liberar 12 meses</button><button type="button" class="danger" data-rec="${x.pedido_id}">Recusar</button></div></td></tr>`).join("")}
  </tbody></table></div></section>` : ""}

  ${vencendo.length ? `<div class="alert"><b>Vencendo em até 7 dias:</b> ${vencendo.map((x) => `${esc(x.email)} (${esc(nomePlano(x.plano))}, ${data(x.valido_ate, false)})`).join("; ")}. Se não renovar, a conta volta sozinha para o Grátis, sem perder dados.</div>` : ""}

  <section class="block cols">
    <div class="panel"><h2>Pessoas por plano</h2><div class="rank">${porPlano.map((x) => `<div class="rk"><span>${esc(x.p.nome)}</span><div class="t"><div style="width:${(x.n / mxP * 100).toFixed(1)}%;background:${x.p.id === "gratis" ? "var(--cost)" : x.p.id === "essencial" ? "var(--pri)" : "var(--green)"}"></div></div><span class="v">${x.n}${+x.p.preco_mensal ? ` · ${brl(x.n * x.p.preco_mensal)}` : ""}</span></div>`).join("")}</div></div>
    <div class="panel"><h2>Acessos por dia</h2><p class="lead small" style="margin:0">Últimos 30 dias, com login. Passe o mouse em uma barra.</p>
      <div style="display:flex;align-items:flex-end;gap:3px;height:120px;border-bottom:1px solid var(--line);margin-top:12px">${dias.map((x) => `<div title="${esc(data(x.dia + "T12:00", false))}: ${+x.acessos} acessos, ${+x.pessoas} pessoas" style="flex:1;min-width:0;height:${Math.max(+x.acessos ? 4 : 1, (+x.acessos / mx) * 100)}%;background:${+x.acessos ? "var(--pri)" : "var(--line)"};border-radius:3px 3px 0 0"></div>`).join("")}</div>
      <div style="display:flex;justify-content:space-between" class="small mut"><span>${dias[0] ? esc(data(dias[0].dia + "T12:00", false)) : ""}</span><span>hoje</span></div></div>
  </section>

  <section class="block"><div class="head"><h2>Pessoas</h2><div class="rowacts">
    <select id="fPlano" aria-label="Filtrar por plano"><option value="">Todos os planos</option>${planos.map((p) => `<option value="${p.id}"${soPlano === p.id ? " selected" : ""}>${esc(p.nome)}</option>`).join("")}</select>
    <input id="busca" type="search" placeholder="Buscar e-mail ou negócio" value="${esc(filtro)}" style="width:260px;min-height:36px" aria-label="Buscar"></div></div>
  ${us.length ? `<div class="panel scroll"><table><thead><tr><th>E-mail</th><th>Plano</th><th>Válido até</th><th>Cadastro</th><th>Último acesso</th><th class="c">Acessos 30d</th><th>Negócios</th><th class="c">Meses</th><th class="c">Produtos</th><th>Mudar plano</th></tr></thead><tbody id="tU"></tbody></table></div>` : `<div class="empty">Ninguém se cadastrou ainda.</div>`}
  </section>
  <p class="small mut" style="margin-top:16px">Os valores financeiros dos negócios dos clientes não aparecem neste painel, como informado no cadastro.</p>`;
  linhas();
  $("#busca").oninput = (e) => { filtro = e.target.value.trim().toLowerCase(); linhas(); };
  $("#fPlano").onchange = (e) => { soPlano = e.target.value; linhas(); };
  $("#bCsv").onclick = csv;
}

function linhas() {
  const t = $("#tU"); if (!t) return;
  const lista = us.filter((x) => (!soPlano || x.plano === soPlano) && (!filtro || (x.email + " " + (x.nomes || "")).toLowerCase().includes(filtro)));
  t.innerHTML = lista.map((x) => `<tr><td>${esc(x.email)}${x.confirmado ? "" : ` <span class="small neg">(não confirmou)</span>`}</td>
    <td><span class="pill ${esc(x.plano)}">${esc(nomePlano(x.plano))}</span>${x.pedido ? ` <span class="small neg">pediu ${esc(nomePlano(x.pedido))}</span>` : ""}</td>
    <td class="num">${x.plano === "gratis" ? "–" : x.valido_ate ? data(x.valido_ate, false) : "sem prazo"}</td><td class="num">${data(x.criado_em)}</td><td class="num">${data(x.ultimo_acesso || x.ultimo_login)}</td>
    <td class="c">${+x.acessos_30d}</td><td>${esc(x.nomes || "–")}${x.segmentos ? `<br><span class="small mut">${esc(x.segmentos.split(", ").map((s) => SEG[s] || s).join(", "))}</span>` : ""}</td><td class="c">${+x.meses_lancados}</td><td class="c">${+x.produtos}</td>
    <td><div class="rowacts"><select aria-label="Plano" data-p="${x.user_id}">${planos.map((p) => `<option value="${p.id}"${p.id === x.plano ? " selected" : ""}>${esc(p.nome)}</option>`).join("")}</select>
    <select aria-label="Duração" data-m="${x.user_id}"><option value="1">1 mês</option><option value="3">3 meses</option><option value="12">12 meses</option><option value="0">Sem prazo</option></select>
    <button type="button" data-salvar="${x.user_id}">Salvar</button></div></td></tr>`).join("") || `<tr><td colspan="10" class="mut">Nada encontrado.</td></tr>`;
}

async function definir(uid, plano, meses) {
  const { error } = await sb.rpc("admin_definir_plano", { alvo: uid, novo: plano, meses: +meses });
  if (error) return toast("Não foi possível salvar: " + error.message);
  toast(`Plano ${nomePlano(plano)} liberado.`); await carregar(); render();
}
root.addEventListener("click", async (e) => {
  const l = e.target.closest("[data-lib]"), r = e.target.closest("[data-rec]"), s = e.target.closest("[data-salvar]");
  if (l) { l.disabled = true; await definir(l.dataset.lib, l.dataset.plano, l.dataset.meses); }
  if (r) { r.disabled = true; const { error } = await sb.rpc("admin_recusar_pedido", { pedido: +r.dataset.rec }); if (error) return toast("Erro: " + error.message); toast("Pedido recusado."); await carregar(); render(); }
  if (s) { const id = s.dataset.salvar; s.disabled = true; await definir(id, $(`[data-p="${id}"]`).value, $(`[data-m="${id}"]`).value); }
});

function csv() {
  const c = (x) => '"' + String(x ?? "").replace(/"/g, '""') + '"';
  const out = [["E-mail", "Confirmado", "Plano", "Válido até", "Pedido pendente", "Cadastro", "Último acesso", "Acessos 30 dias", "Negócios", "Tipo", "Meses lançados", "Produtos"].map(c).join(";"),
    ...us.map((x) => [x.email, x.confirmado ? "sim" : "não", nomePlano(x.plano), x.valido_ate ? data(x.valido_ate, false) : "", x.pedido ? nomePlano(x.pedido) : "", data(x.criado_em), data(x.ultimo_acesso || x.ultimo_login), x.acessos_30d, x.nomes, (x.segmentos || "").split(", ").map((s) => SEG[s] || s).join(", "), x.meses_lancados, x.produtos].map(c).join(";"))];
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + out.join("\r\n")], { type: "text/csv;charset=utf-8" }));
  a.download = "lucra-assinantes.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

(async () => {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { root.innerHTML = `<div class="empty" style="margin-top:40px">Entre na sua conta primeiro. <a href="./">Ir para o login</a></div>`; return; }
  $("#quem").textContent = session.user.email; eu = session.user.id;
  const adm = await sb.from("admins").select("user_id").maybeSingle();
  if (!adm.data) { root.innerHTML = `<div class="empty" style="margin-top:40px">Esta página é só para o dono do Lucra+. <a href="./">Voltar ao app</a></div>`; return; }
  try { await carregar(); render(); }
  catch (e) { console.error(e); root.innerHTML = `<div class="empty" style="margin-top:40px">Não foi possível carregar o painel. Atualize a página.</div>`; }
})();
