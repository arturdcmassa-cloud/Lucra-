// Lê a foto ou o PDF de um cardápio com o Claude e devolve a lista de produtos para revisão.
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";
import { encodeBase64 } from "jsr:@std/encoding@1/base64";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

const COMIDA = ["hamburgueria", "pizzaria", "restaurante", "cafeteria"];
const TIPOS: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", pdf: "application/pdf" };

const schema = {
  type: "object",
  additionalProperties: false,
  required: ["itens"],
  properties: {
    itens: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["nome", "categoria", "preco", "custo_estimado", "descricao"],
        properties: {
          nome: { type: "string" },
          categoria: { type: "string" },
          preco: { type: "number" },
          custo_estimado: { type: "number" },
          descricao: { type: "string" },
        },
      },
    },
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "metodo" }, 405);

  // Limpa espaços, quebras de linha e caracteres invisíveis que vêm junto ao colar a chave
  const key = (Deno.env.get("ANTHROPIC_API_KEY") ?? "").replace(/[^A-Za-z0-9_\-]/g, "");
  if (!key) return json({ erro: "sem_chave" }, 503);
  const bruta = Deno.env.get("ANTHROPIC_API_KEY") ?? "";
  if (bruta.length !== key.length) console.warn(`chave tinha ${bruta.length - key.length} caractere(s) inválido(s), removidos; tamanho final ${key.length}`);
  if (!key.startsWith("sk-ant-")) return json({ erro: "chave_invalida" }, 502);

  const corpo = await req.json().catch(() => ({}));
  const negocio_id = corpo.negocio_id;
  const caminhos: string[] = Array.isArray(corpo.caminhos) ? corpo.caminhos : typeof corpo.caminho === "string" ? [corpo.caminho] : [];
  if (typeof negocio_id !== "string" || !caminhos.length || caminhos.length > 8 || caminhos.some((c) => typeof c !== "string" || !c.startsWith(negocio_id + "/"))) return json({ erro: "parametros" }, 400);
  const mimes = caminhos.map((c) => TIPOS[c.split(".").pop()!.toLowerCase()]);
  if (mimes.some((m) => !m)) return json({ erro: "formato_arquivo" }, 400);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });

  // RLS: só o dono enxerga o negócio e o arquivo
  const { data: neg } = await sb.from("negocios").select("id,nome,segmento,categorias,taxa").eq("id", negocio_id).maybeSingle();
  if (!neg) return json({ erro: "negocio" }, 404);
  if (!COMIDA.includes(neg.segmento)) return json({ erro: "segmento" }, 400);

  const { data: plano } = await sb.rpc("meu_plano");
  if (!plano?.limites?.cardapio) return json({ erro: "plano_sem_cardapio" }, 402);
  if (+(plano.ia_usadas ?? 0) >= +(plano.limites.ia_mes ?? 0)) return json({ erro: "limite_ia" }, 402);

  const blocos = [];
  let total = 0;
  for (let k = 0; k < caminhos.length; k++) {
    const { data: arquivo, error: errArq } = await sb.storage.from("cardapios").download(caminhos[k]);
    if (errArq || !arquivo) return json({ erro: "arquivo" }, 404);
    total += arquivo.size;
    if (arquivo.size > 10 * 1024 * 1024 || total > 25 * 1024 * 1024) return json({ erro: "arquivo_grande" }, 400);
    const dados = encodeBase64(new Uint8Array(await arquivo.arrayBuffer()));
    blocos.push(mimes[k] === "application/pdf"
      ? { type: "document", source: { type: "base64", media_type: mimes[k], data: dados } }
      : { type: "image", source: { type: "base64", media_type: mimes[k], data: dados } });
  }

  const categorias = (neg.categorias ?? []).join(", ");
  const prompt = `Este é o cardápio de "${neg.nome}" (${neg.segmento}), um negócio no Brasil.
${blocos.length > 1 ? `O cardápio veio em ${blocos.length} fotos/arquivos (páginas diferentes). Junte tudo numa lista só, sem repetir itens que aparecem em mais de uma foto.\n` : ""}As fotos podem estar tortas, com reflexo ou tiradas de longe: leia com atenção.
Liste todos os itens à venda que aparecem no cardápio.
- nome: como está no cardápio, sem o preço. Se o mesmo item tem tamanhos com preços diferentes (ex.: pizza média e grande), crie um item para cada tamanho, com o tamanho no nome.
- categoria: escolha exatamente uma destas: ${categorias}. Se nenhuma servir, use a mais próxima.
- preco: preço de venda em reais, como número (ex.: 24.9). Se não houver preço legível, use 0.
- custo_estimado: estimativa do custo de ingredientes e embalagem de uma unidade, em reais, para um negócio pequeno no Brasil hoje. Seja conservador. É só um ponto de partida que o dono vai corrigir.
- descricao: ingredientes ou descrição curta do cardápio, se houver; senão, texto vazio.
Não invente itens que não estão no cardápio. Ignore combos já montados só se não tiverem preço próprio.`;

  const client = new Anthropic({ apiKey: key });
  let resp;
  try {
    resp = await client.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      output_config: { effort: "low", format: { type: "json_schema", schema } },
      messages: [{ role: "user", content: [...blocos, { type: "text", text: prompt }] }],
    } as any);
  } catch (e) {
    const err = e as { status?: number; message?: string };
    console.error("anthropic", err.status, err.message);
    const erro = err.status === 401 || err.status === 403 ? "chave_invalida"
      : err.status === 402 || /credit|billing/i.test(err.message ?? "") ? "sem_credito"
      : err.status === 429 ? "limite" : err.status === 400 ? "arquivo_ilegivel" : "ia";
    return json({ erro, detalhe: err.message?.slice(0, 300) }, 502);
  }
  if (resp.stop_reason === "refusal") return json({ erro: "recusa" }, 502);

  const texto = resp.content.filter((b: { type: string }) => b.type === "text").map((b: { text: string }) => b.text).join("");
  let bruto: { itens?: any[] } = {};
  try { bruto = JSON.parse(texto); } catch { return json({ erro: "formato" }, 502); }

  const cats: string[] = neg.categorias ?? [];
  const itens = (bruto.itens ?? []).slice(0, 300).map((i) => ({
    nome: String(i.nome ?? "").trim().slice(0, 120),
    categoria: cats.includes(i.categoria) ? i.categoria : cats[0] ?? "Produto",
    preco: Math.max(0, +(+i.preco || 0).toFixed(2)),
    custo: Math.max(0, +(+i.custo_estimado || 0).toFixed(2)),
    descricao: String(i.descricao ?? "").slice(0, 300),
  })).filter((i) => i.nome);

  await sb.from("cardapios").insert({ negocio_id, arquivo: caminhos.join(","), itens });
  return json({ itens });
});
