-- WhatsApp único da RBR na assinatura dos e-mails - 30/12/2026 (decisão do Pedro).
-- NAO APLICADA. Só acrescenta um parâmetro e troca a montagem da assinatura (função, sem apagar dado).
-- Rollback: supabase/rollback/rollback-20261230-1730-whatsapp-unico-da-rbr.sql
set local lock_timeout = '8s';

insert into public.parametros_sistema (chave, valor, descricao) values
  ('RBR_WHATSAPP', '{"numero":"5511953977966","exibir":"(11) 95397-7966"}'::jsonb, 'WhatsApp único da RBR nas assinaturas e e-mails (numero com 55 + DDD; exibir como aparece). Link: https://wa.me/<numero>.')
on conflict (chave) do nothing;

-- A assinatura passa a trazer o WhatsApp da RBR (parâmetro), não o de cada pessoa. O campo whatsapp do perfil deixa de entrar na assinatura.
create or replace function public.comercial_assinatura(p_pessoa uuid) returns text language sql stable security definer set search_path = public, pg_temp as $$
  select concat_ws(E'\n', p.nome, concat_ws(' | ', nullif(p.cargo, ''), 'RBR Cargo'),
      case when nullif(p.telefone, '') is not null then 'Tel. ' || p.telefone end,
      'WhatsApp ' || coalesce((select valor ->> 'exibir' from public.parametros_sistema where chave = 'RBR_WHATSAPP'), '(11) 95397-7966'),
      nullif(p.email, ''), 'www.rbrcargo.com.br', nullif(p.frase, ''))
    from public.comercial_perfil p where p.pessoa_id = p_pessoa
$$;
