// Nox MC Hotel — pedidos de quarto.
// GET  -> lista os quartos (número, status, ocupante)
// GET ?avisos -> lista os avisos publicados (fixados primeiro)
// POST -> { nome, discord, quarto, mensagem? } grava o pedido e envia e-mail (Resend)
//         quarto = número do quarto, ou "novo" para pedir um quarto novo (só quando todos estão ocupados)
// Secret necessário no Supabase: RESEND_API_KEY
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const EMAIL_DESTINO = "onemapasofficeal@gmail.com";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  if (req.method === "GET" && new URL(req.url).searchParams.has("avisos")) {
    const { data, error } = await db.from("hotel_avisos").select("id,criado_em,titulo,texto,tipo,fixado")
      .eq("publicado", true).order("fixado", { ascending: false }).order("criado_em", { ascending: false }).limit(50);
    if (error) return json({ erro: "Falha ao carregar avisos" }, 500);
    return json({ avisos: data });
  }

  if (req.method === "GET") {
    const { data, error } = await db.from("hotel_quartos").select("numero,status,ocupante").order("numero");
    if (error) return json({ erro: "Falha ao carregar quartos" }, 500);
    return json({ quartos: data });
  }

  if (req.method !== "POST") return json({ erro: "Método não permitido" }, 405);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ erro: "JSON inválido" }, 400); }

  const nome = String(body.nome ?? "").trim();
  const discord = String(body.discord ?? "").trim();
  const mensagem = String(body.mensagem ?? "").trim().slice(0, 500);
  const novo = body.quarto === "novo";
  const quarto = novo ? null : Number(body.quarto);

  if (nome.length < 1 || nome.length > 60) return json({ erro: "Informe seu nome (até 60 letras)." }, 400);
  if (discord.length < 2 || discord.length > 40) return json({ erro: "Informe seu nick do Discord." }, 400);
  if (novo) {
    // Pedido de quarto novo só vale quando todos estão ocupados
    const { count: livres } = await db.from("hotel_quartos").select("numero", { count: "exact", head: true })
      .eq("status", "disponivel");
    if ((livres ?? 0) > 0) return json({ erro: "Ainda tem quarto livre! Escolha um deles." }, 409);
  } else {
    if (!Number.isInteger(quarto)) return json({ erro: "Escolha um quarto." }, 400);
    const { data: q } = await db.from("hotel_quartos").select("numero,status").eq("numero", quarto!).maybeSingle();
    if (!q) return json({ erro: "Esse quarto não existe." }, 400);
    if (q.status !== "disponivel") return json({ erro: `O quarto ${quarto} já está ocupado.` }, 409);
  }
  const quartoTxt = novo ? "NOVO quarto" : `quarto ${quarto}`;

  // Anti-spam: até 3 pedidos por nick por hora, 30 no total por hora
  const umaHora = new Date(Date.now() - 3600_000).toISOString();
  const { count: porNick } = await db.from("hotel_pedidos").select("id", { count: "exact", head: true })
    .ilike("discord", discord).gte("criado_em", umaHora);
  const { count: total } = await db.from("hotel_pedidos").select("id", { count: "exact", head: true })
    .gte("criado_em", umaHora);
  if ((porNick ?? 0) >= 3 || (total ?? 0) >= 30) return json({ erro: "Muitos pedidos agora. Tente mais tarde." }, 429);

  const { data: pedido, error } = await db.from("hotel_pedidos")
    .insert({ nome, discord, quarto, mensagem: mensagem || null }).select("id").single();
  if (error) return json({ erro: "Falha ao salvar o pedido." }, 500);

  let emailOk = false;
  const key = Deno.env.get("RESEND_API_KEY");
  if (key) {
    const html = `<h2>Novo pedido de quarto — Nox MC Hotel</h2>
      <p><b>Nome:</b> ${esc(nome)}<br><b>Discord:</b> ${esc(discord)}<br><b>Pedido:</b> ${quartoTxt}</p>
      ${mensagem ? `<p><b>Mensagem:</b><br>${esc(mensagem)}</p>` : ""}
      <p style="color:#888">Pedido #${pedido.id}</p>`;
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "Nox MC Hotel <onboarding@resend.dev>",
        to: [EMAIL_DESTINO],
        subject: `Pedido de ${quartoTxt} — ${nome} (${discord})`,
        html,
      }),
    });
    emailOk = r.ok;
    if (!r.ok) console.error("Resend:", r.status, await r.text());
    if (emailOk) await db.from("hotel_pedidos").update({ email_enviado: true }).eq("id", pedido.id);
  } else {
    console.error("RESEND_API_KEY não configurada — pedido salvo sem e-mail.");
  }

  return json({ ok: true, id: pedido.id, email: emailOk });
});
