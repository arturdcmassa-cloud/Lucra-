// Gera ideias de promoção com o Claude e garante que nenhum preço fique abaixo do mínimo.
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

const schema = {
  type: "object",
  additionalProperties: false,
  required: ["promocoes"],
  properties: {
    promocoes: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["titulo", "itens", "preco", "por_que", "como_divulgar"],
        properties: {
          titulo: { type: "string" },
          itens: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["produto_id", "qtd"],
              properties: { produto_id: { type: "string" }, qtd: { type: "integer" } },
            },
          },
          preco: { type: "number" },
          por_que: { type: "string" },
          como_divulgar: { type: "string" },
        },
      },
    },
  },
};

const r90 = (v: number) => { let r = Math.floor(v) + 0.9; if (r < v - 1e-9) r += 1; return +r.toFixed(2); };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "metodo" }, 405);

  // Limpa espaços, quebras de linha e caracteres invisíveis que vêm junto ao colar a chave
  const key = (Deno.env.get("ANTHROPIC_API_KEY") ?? "").replace(/[^A-Za-z0-9_\-]/g, "");
  if (!key) return json({ erro: "sem_chave" }, 503);
  if (!key.startsWith("sk-ant-")) return json({ erro: "chave_invalida" }, 502);

  const { negocio_id, mes } = await req.json().catch(() => ({}));
  if (typeof negocio_id !== "string" || !/^\d{4}-\d{2}-01$/.test(String(mes))) return json({ erro: "parametros" }, 400);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });

  // RLS garante que só o dono enxerga os dados
  const { data: neg } = await sb.from("negocios").select("id,nome,segmento,taxa,margem").eq("id", negocio_id).maybeSingle();
  if (!neg) return json({ erro: "negocio" }, 404);

  // Cota mensal de ideias do plano (Grátis = 0)
  const { data: plano } = await sb.rpc("meu_plano");
  const limiteIA = +(plano?.limites?.ia_mes ?? 0);
  if (+(plano?.ia_usadas ?? 0) >= limiteIA) return json({ erro: limiteIA ? "limite_ia" : "plano_sem_ia" }, 402);

  const ant = new Date(mes + "T12:00:00Z"); ant.setUTCMonth(ant.getUTCMonth() - 1);
  const mesAnt = ant.toISOString().slice(0, 8) + "01";
  const [{ data: prods }, { data: vendas }, { data: per }] = await Promise.all([
    sb.from("produtos").select("id,nome,categoria,preco,custo").eq("negocio_id", negocio_id).eq("ativo", true),
    sb.from("vendas").select("produto_id,mes,qtd").eq("negocio_id", negocio_id).in("mes", [mes, mesAnt]),
    sb.from("periodos").select("receitas,custos").eq("negocio_id", negocio_id).eq("mes", mes).maybeSingle(),
  ]);
  const ps = (prods ?? []).filter((p) => +p.preco > 0);
  if (!ps.length) return json({ erro: "sem_produtos" }, 400);

  const t = +neg.taxa / 100, m = +neg.margem / 100;
  const minimo = (c: number) => c / Math.max(1 - t - m, 0.05);
  const qtd = (id: string, mm: string) => vendas?.find((v) => v.produto_id === id && v.mes === mm)?.qtd ?? 0;
  const soma = (a: { valor?: number }[] | undefined) => (a ?? []).reduce((s, x) => s + (+x.valor! || 0), 0);
  const receita = soma(per?.receitas), gasto = soma(per?.custos);

  const linhas = ps.map((p) =>
    `- id ${p.id} | ${p.nome} (${p.categoria}) | vendeu ${qtd(p.id, mes)} (mês anterior ${qtd(p.id, mesAnt)}) | preço R$ ${(+p.preco).toFixed(2)} | custo R$ ${(+p.custo).toFixed(2)} | preço mínimo por unidade R$ ${minimo(+p.custo).toFixed(2)}`
  ).join("\n");

  const prompt = `Você é consultor de pequenos negócios no Brasil. Negócio: "${neg.nome}" (segmento: ${neg.segmento}).
Mês ${mes.slice(0, 7)}: faturamento R$ ${receita.toFixed(2)}, custos R$ ${gasto.toFixed(2)}, resultado R$ ${(receita - gasto).toFixed(2)}.
Taxas sobre a venda: ${neg.taxa}%. Margem mínima exigida: ${neg.margem}%.
Preço mínimo de uma promoção = soma dos custos dos itens ÷ (1 − taxas − margem).

Produtos:
${linhas}

Crie 4 promoções diferentes entre si (combo, leve mais, item parado com desconto, dia da semana ou horário fraco). Junte itens que vendem pouco com itens que vendem muito e observe a variação em relação ao mês anterior.
Regras: o preço de cada promoção deve ser menor que a soma dos preços normais dos itens e maior ou igual ao preço mínimo; use preços terminados em ,90; use apenas os ids da lista. Escreva em português do Brasil, frases curtas, citando os números de vendas em "por_que".`;

  const client = new Anthropic({ apiKey: key });
  let resp;
  try {
    resp = await client.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      output_config: { effort: "low", format: { type: "json_schema", schema } },
      messages: [{ role: "user", content: prompt }],
    } as any);
  } catch (e) {
    const err = e as { status?: number; message?: string };
    console.error("anthropic", err.status, err.message);
    const erro = err.status === 401 || err.status === 403 ? "chave_invalida"
      : err.status === 402 || /credit|billing/i.test(err.message ?? "") ? "sem_credito"
      : err.status === 429 ? "limite" : "ia";
    return json({ erro, detalhe: err.message?.slice(0, 300) }, 502);
  }
  if (resp.stop_reason === "refusal") return json({ erro: "recusa" }, 502);

  const texto = resp.content.filter((b: { type: string }) => b.type === "text").map((b: { text: string }) => b.text).join("");
  let bruto: { promocoes?: any[] } = {};
  try { bruto = JSON.parse(texto); } catch { return json({ erro: "formato" }, 502); }

  // Validação no servidor: preço nunca abaixo do mínimo
  const promocoes = (bruto.promocoes ?? []).map((p) => {
    const its = (p.itens ?? []).map((i: { produto_id: string; qtd: number }) => ({ p: ps.find((x) => x.id === i.produto_id), q: Math.max(1, Math.round(+i.qtd || 1)) })).filter((i: { p: unknown }) => i.p);
    if (!its.length) return null;
    const normal = its.reduce((s: number, i: any) => s + +i.p.preco * i.q, 0);
    const custo = its.reduce((s: number, i: any) => s + +i.p.custo * i.q, 0);
    const min = r90(minimo(custo));
    let preco = +p.preco || 0, corrigido = false;
    if (preco < min) { preco = min; corrigido = true; }
    if (preco >= normal) return null;
    return {
      titulo: String(p.titulo).slice(0, 80),
      itens: its.map((i: any) => ({ produto_id: i.p.id, nome: i.p.nome, qtd: i.q })),
      preco, normal: +normal.toFixed(2), custo: +custo.toFixed(2), minimo: min, corrigido,
      por_que: String(p.por_que).slice(0, 400), como_divulgar: String(p.como_divulgar).slice(0, 300),
    };
  }).filter(Boolean);

  if (promocoes.length) await sb.from("ideias").insert({ negocio_id, mes, conteudo: promocoes });
  return json({ promocoes });
});
