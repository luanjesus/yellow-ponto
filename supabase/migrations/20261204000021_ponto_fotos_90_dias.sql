-- Ponto 21: fotos das marcações guardadas por 90 dias (pedido do Luan em 04/12/2026, para caber no plano free)
-- Todo dia às 3h30 (horário de Brasília) o banco chama a Edge Function app-ponto-limpar-fotos, que apaga do
-- bucket privado app_ponto_fotos os arquivos com mais de 90 dias. A marcação não muda: foto_path e foto_sha256
-- continuam nela e na cadeia de hash. O segredo da chamada é gerado aqui dentro do Vault e nunca sai do banco.

select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'app_ponto_limpeza_fotos',
                           'Segredo da chamada diária do pg_cron para app-ponto-limpar-fotos')
 where not exists (select 1 from vault.secrets where name = 'app_ponto_limpeza_fotos');

create or replace function public.app_ponto_limpeza_segredo_confere(p_segredo text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(length(p_segredo), 0) = 64
     and exists (select 1 from vault.decrypted_secrets where name = 'app_ponto_limpeza_fotos' and decrypted_secret = p_segredo);
$$;

-- Fotos com mais de p_dias (nunca menos de 90), mais antigas primeiro
create or replace function public.app_ponto_fotos_vencidas(p_dias integer default 90, p_limite integer default 500)
returns setof text language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o
   where o.bucket_id = 'app_ponto_fotos'
     and o.created_at < now() - make_interval(days => greatest(coalesce(p_dias, 90), 90))
   order by o.created_at
   limit least(greatest(coalesce(p_limite, 500), 1), 1000);
$$;

create or replace function public.app_ponto_disparar_limpeza_fotos()
returns integer language plpgsql security definer set search_path = '' as $$
declare v_seg text; v_res extensions.http_response;
begin
  select decrypted_secret into v_seg from vault.decrypted_secrets where name = 'app_ponto_limpeza_fotos';
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '60');
  v_res := extensions.http(('POST', 'https://tvdpjdnfzegircxbnqbx.supabase.co/functions/v1/app-ponto-limpar-fotos',
                            array[extensions.http_header('x-limpeza', v_seg)], 'application/json', '{}')::extensions.http_request);
  return v_res.status;
end;
$$;

revoke execute on function public.app_ponto_limpeza_segredo_confere(text), public.app_ponto_fotos_vencidas(integer, integer),
  public.app_ponto_disparar_limpeza_fotos() from public, anon, authenticated;
grant execute on function public.app_ponto_limpeza_segredo_confere(text), public.app_ponto_fotos_vencidas(integer, integer) to service_role;

select cron.schedule('app_ponto_limpar_fotos', '30 6 * * *', 'select public.app_ponto_disparar_limpeza_fotos()');
