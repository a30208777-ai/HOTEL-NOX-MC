// Nox MC Hotel — painel admin.
// Toda chamada precisa do header Authorization: Bearer <token de login do Supabase Auth>
// e o e-mail da conta precisa estar na tabela hotel_admins.
// POST { acao, ... }:
//   listar                                  -> { avisos, quartos, pedidos }
//   aviso_salvar   { id?, titulo, texto, tipo, fixado, publicado }
//   aviso_apagar   { id }
//   quarto_salvar  { numero, status, ocupante }
//   quarto_apagar  { numero }
//   pedido_resolver { id, resolvido }
//   pedido_apagar  { id }
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const TIPOS = ["info", "evento", "importante"];
const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Método não permitido" }, 405);

  // --- Autenticação ---
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ erro: "Faça login." }, 401);
  const { data: u, error: authErr } = await db.auth.getUser(token);
  const email = u?.user?.email?.toLowerCase();
  if (authErr || !email) return json({ erro: "Sessão expirada. Faça login de novo." }, 401);
  const { data: adm } = await db.from("hotel_admins").select("email").eq("email", email).maybeSingle();
  if (!adm) return json({ erro: "Essa conta não é admin do hotel." }, 403);

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ erro: "JSON inválido" }, 400); }

  switch (b.acao) {
    case "listar": {
      const [avisos, quartos, pedidos] = await Promise.all([
        db.from("hotel_avisos").select("*").order("fixado", { ascending: false }).order("criado_em", { ascending: false }),
        db.from("hotel_quartos").select("*").order("numero"),
        db.from("hotel_pedidos").select("*").order("criado_em", { ascending: false }).limit(200),
      ]);
      if (avisos.error || quartos.error || pedidos.error) return json({ erro: "Falha ao carregar dados." }, 500);
      return json({ email, avisos: avisos.data, quartos: quartos.data, pedidos: pedidos.data });
    }

    case "aviso_salvar": {
      const titulo = str(b.titulo, 120), texto = str(b.texto, 4000), tipo = String(b.tipo);
      if (!titulo) return json({ erro: "O aviso precisa de um título." }, 400);
      if (!texto) return json({ erro: "O aviso precisa de um texto." }, 400);
      if (!TIPOS.includes(tipo)) return json({ erro: "Tipo inválido." }, 400);
      const row = { titulo, texto, tipo, fixado: !!b.fixado, publicado: b.publicado !== false };
      const q = b.id
        ? db.from("hotel_avisos").update(row).eq("id", Number(b.id))
        : db.from("hotel_avisos").insert(row);
      const { error } = await q;
      if (error) return json({ erro: "Não deu pra salvar o aviso." }, 500);
      return json({ ok: true });
    }

    case "aviso_apagar": {
      const { error } = await db.from("hotel_avisos").delete().eq("id", Number(b.id));
      if (error) return json({ erro: "Não deu pra apagar o aviso." }, 500);
      return json({ ok: true });
    }

    case "quarto_salvar": {
      const numero = Number(b.numero);
      if (!Number.isInteger(numero) || numero < 1 || numero > 9999) return json({ erro: "Número de quarto inválido." }, 400);
      const status = b.status === "ocupado" ? "ocupado" : "disponivel";
      const ocupante = status === "ocupado" ? (str(b.ocupante, 60) || null) : null;
      const { error } = await db.from("hotel_quartos").upsert({ numero, status, ocupante });
      if (error) return json({ erro: "Não deu pra salvar o quarto." }, 500);
      return json({ ok: true });
    }

    case "quarto_apagar": {
      const numero = Number(b.numero);
      const { count } = await db.from("hotel_pedidos").select("id", { count: "exact", head: true }).eq("quarto", numero);
      if ((count ?? 0) > 0) return json({ erro: `O quarto ${numero} tem pedidos ligados a ele. Apague esses pedidos antes.` }, 409);
      const { error } = await db.from("hotel_quartos").delete().eq("numero", numero);
      if (error) return json({ erro: "Não deu pra apagar o quarto." }, 500);
      return json({ ok: true });
    }

    case "pedido_resolver": {
      const { error } = await db.from("hotel_pedidos").update({ resolvido: !!b.resolvido }).eq("id", Number(b.id));
      if (error) return json({ erro: "Não deu pra atualizar o pedido." }, 500);
      return json({ ok: true });
    }

    case "pedido_apagar": {
      const { error } = await db.from("hotel_pedidos").delete().eq("id", Number(b.id));
      if (error) return json({ erro: "Não deu pra apagar o pedido." }, 500);
      return json({ ok: true });
    }

    default:
      return json({ erro: "Ação desconhecida." }, 400);
  }
});
