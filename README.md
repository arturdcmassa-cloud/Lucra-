# Lucra+

Gestão financeira simples para pequenos negócios (hamburgueria, pizzaria, loja, salão, etc.).

- Cada pessoa cria uma conta e cadastra um ou mais negócios. Cada conta só vê os próprios dados.
- Lançamento mensal de vendas (por canal) e custos, com lucro ou prejuízo, margem e comparação com o mês anterior.
- Vendas por produto: quantidade, preço e custo de uma unidade. Avisa quando um produto é vendido abaixo do custo.
- Dívidas: saldo, parcela e quanto sobra no mês depois das parcelas.
- Promoções: calculadas pelo próprio site e, opcionalmente, geradas por IA. Nenhuma fica abaixo do preço mínimo:
  `preço mínimo = custo dos itens ÷ (1 − taxas sobre a venda − margem mínima)`.

## Como está montado

| Parte | Onde |
|---|---|
| Site (HTML, CSS, JavaScript puro) | `index.html`, `css/`, `js/` — publicado pelo GitHub Pages |
| Banco de dados e login | Supabase, projeto `gestao-negocios` (região São Paulo) |
| Segurança dos dados | Row Level Security: `supabase/migrations/` |
| IA das promoções | Edge Function `supabase/functions/sugerir-promocoes` (Claude) |

A chave em `js/config.js` é a chave **pública** do Supabase; ela pode ficar no código porque o acesso aos dados é bloqueado pelas regras de RLS.

## Abrir pelo GitHub Codespaces (sem configurar nada)

No repositório, clique em **Code → Codespaces → Create codespace on main**. Em 1 ou 2 minutos o site abre sozinho numa aba de visualização (porta 8000). Para abrir no navegador, vá na aba **Ports**, clique com o botão direito na porta 8000 e escolha **Open in Browser**.

O endereço do Codespace muda a cada Codespace novo e só funciona enquanto ele estiver ligado. Para um endereço fixo, use o GitHub Pages abaixo.

## Colocar no ar com endereço fixo

1. **GitHub Pages**: no repositório, *Settings → Pages → Build and deployment → Source: Deploy from a branch*, branch `main`, pasta `/ (root)`. O endereço fica parecido com `https://arturdcmassa-cloud.github.io/lucra-/`.
2. **Supabase → Authentication → URL Configuration**: em *Site URL* coloque o endereço do GitHub Pages, e adicione o mesmo endereço em *Redirect URLs*. Sem isso, os links de confirmação de e-mail e de troca de senha voltam para o endereço errado.
3. **E-mails de confirmação**: o servidor de e-mail padrão do Supabase envia poucos e-mails por hora. Para uso real, configure um SMTP próprio em *Authentication → Emails → SMTP Settings*, ou desligue “Confirm email” em *Authentication → Sign In / Providers → Email* enquanto testa.

## Ativar a IA (opcional)

Sem a chave, o botão “Gerar ideias com IA” mostra um aviso e as promoções calculadas continuam funcionando.

1. Crie uma chave em https://console.anthropic.com (menu *API Keys*). O uso é pago por consumo.
2. No Supabase: *Edge Functions → Secrets → Add new secret*, nome `ANTHROPIC_API_KEY`, valor = a chave.
3. Pronto: a função `sugerir-promocoes` passa a usar o modelo `claude-opus-5-5`.

## Desenvolvimento

Qualquer servidor estático serve, por exemplo:

```bash
python3 -m http.server 8000
```

## Clientes (CRM) e leitura de cardápio

- **Clientes**: em todos os planos. Cadastro, etiquetas, aniversário, histórico de compras/contatos, filtros (aniversariantes, sumidos há +30 dias, melhores) e botão de WhatsApp.
- **Cardápio com IA** (Essencial e Profissional, só para hamburgueria, pizzaria, restaurante e cafeteria): em *Produtos*, envie a foto ou o PDF do cardápio; a Edge Function `ler-cardapio` lê os itens e você revisa antes de salvar. Cada leitura conta 1 na cota mensal de IA. Precisa do secret `ANTHROPIC_API_KEY`.
