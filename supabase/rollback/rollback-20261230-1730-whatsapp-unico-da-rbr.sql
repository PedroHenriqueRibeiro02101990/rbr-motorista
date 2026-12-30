-- Volta a assinatura com o WhatsApp de cada pessoa (como em 20261222-1300) e tira o parâmetro.
create or replace function public.comercial_assinatura(p_pessoa uuid) returns text language sql stable security definer set search_path = public, pg_temp as $$
  select concat_ws(E'\n', p.nome, concat_ws(' | ', nullif(p.cargo, ''), 'RBR Cargo'),
      nullif(concat_ws(' | ', case when nullif(p.telefone, '') is not null then 'Tel. ' || p.telefone end, case when nullif(p.whatsapp, '') is not null then 'WhatsApp ' || p.whatsapp end), ''),
      nullif(p.email, ''), 'www.rbrcargo.com.br', nullif(p.frase, ''))
    from public.comercial_perfil p where p.pessoa_id = p_pessoa
$$;
delete from public.parametros_sistema where chave = 'RBR_WHATSAPP';
