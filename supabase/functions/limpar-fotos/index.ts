// Edge Function: app-ponto-limpar-fotos (pasta limpar-fotos)
// Chamada uma vez por dia pelo pg_cron (job app_ponto_limpar_fotos). Apaga do bucket privado app_ponto_fotos
// as fotos com mais de 90 dias. A marcação continua com foto_path e foto_sha256 (o hash segue na cadeia).
// Sem JWT: só aceita quem envia o segredo guardado no Vault do banco (cabeçalho x-limpeza).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ erro: "Use POST." }, 405);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const segredo = req.headers.get("x-limpeza") ?? "";
  const { data: ok } = await admin.rpc("app_ponto_limpeza_segredo_confere", { p_segredo: segredo });
  if (ok !== true) return json({ erro: "Não autorizado." }, 401);

  let removidas = 0;
  for (let lote = 0; lote < 10; lote++) {   // até 5.000 por execução
    const { data: nomes, error } = await admin.rpc("app_ponto_fotos_vencidas", { p_dias: 90, p_limite: 500 });
    if (error) return json({ erro: "Não foi possível listar as fotos.", removidas }, 500);
    const lista = (nomes ?? []) as string[];
    if (!lista.length) break;
    const { error: errRem } = await admin.storage.from("app_ponto_fotos").remove(lista);
    if (errRem) return json({ erro: "Não foi possível apagar as fotos.", removidas }, 500);
    removidas += lista.length;
    if (lista.length < 500) break;
  }
  return json({ ok: true, removidas });
});
