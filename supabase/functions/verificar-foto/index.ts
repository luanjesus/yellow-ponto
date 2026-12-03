// Edge Function: app-ponto-verificar-foto (pasta verificar-foto)
//   POST { foto_path, sha256 }
// Confere no servidor a foto que o app acabou de enviar ao bucket privado app_ponto_fotos, antes da marcação:
//   * o arquivo está na pasta da própria pessoa (<user_id>/...)
//   * é um JPEG de verdade (assinatura FF D8 FF) e tem pelo menos 1 KB
//   * o SHA-256 calculado aqui é igual ao que o app informou (a foto não mudou no caminho)
// Se a tabela app_ponto_fotos_verificadas existir (migração 15), grava a conferência lá (só esta função grava).
// Sem a migração, só confere e responde: o app grava a marcação pela função v1 com o caminho e o hash da foto.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ erro: "Use POST" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  const auth = req.headers.get("Authorization") ?? "";
  const comoUsuario = createClient(url, anon, { global: { headers: { Authorization: auth } } });
  const { data: quem, error: errQuem } = await comoUsuario.auth.getUser();
  if (errQuem || !quem?.user) return json({ erro: "Faça login novamente." }, 401);

  const b = await req.json().catch(() => null);
  const path = String(b?.foto_path ?? "");
  const sha = String(b?.sha256 ?? "").toLowerCase();
  if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/i.test(path) || !/^[0-9a-f]{64}$/.test(sha)) return json({ erro: "Dados da foto inválidos." }, 400);
  if (path.split("/")[0] !== quem.user.id) return json({ erro: "Esta foto não é sua." }, 403);

  const admin = createClient(url, service, { auth: { persistSession: false } });
  const { data: arq, error: errArq } = await admin.storage.from("app_ponto_fotos").download(path);
  if (errArq || !arq) return json({ erro: "A foto não chegou ao servidor. Tire outra e tente de novo." }, 400);

  const bytes = new Uint8Array(await arq.arrayBuffer());
  if (bytes.length < 1024 || !(bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)) {
    return json({ erro: "O arquivo enviado não é uma foto válida." }, 400);
  }
  const calculado = hex(await crypto.subtle.digest("SHA-256", bytes));
  if (calculado !== sha) return json({ erro: "A foto foi alterada no caminho. Tire outra." }, 400);

  // Migração 15: registro da conferência (ignora se a tabela ainda não existe)
  const { error: errReg } = await admin.from("app_ponto_fotos_verificadas").insert({ foto_path: path, sha256: sha, user_id: quem.user.id });
  const registrada = !errReg || /duplicate|23505/i.test(`${errReg.code} ${errReg.message}`);

  return json({ ok: true, sha256: calculado, bytes: bytes.length, registrada });
});
