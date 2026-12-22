-- Volta a 20261222-1100. As mensagens continuam na caixa do Radar; as colunas novas e o aprendizado são só desta entrega.
drop trigger if exists comercial_caixa_espelhar_saida on public.prospeccao_emails;
drop policy if exists comercial_anexos_ins on storage.objects;
drop policy if exists comercial_anexos_sel on storage.objects;
drop trigger if exists comercial_caixa_tirar_promocao on public.prospeccao_caixa_mensagens;
drop trigger if exists comercial_caixa_enfileirar on public.prospeccao_caixa_mensagens;
drop trigger if exists comercial_caixa_preencher on public.prospeccao_caixa_mensagens;
drop function if exists public.comercial_caixa_email_preparar(uuid, uuid, text, text, text, text, text, jsonb), public.comercial_ia_esquecer(uuid), public.comercial_ia_resumo(), public.comercial_caixa_pedir_ia(uuid, text),
  public.comercial_caixa_classe(uuid, text), public.comercial_caixa_rascunho(uuid, uuid, text, text, text, text, jsonb), public.comercial_caixa_mudar(uuid, text), public.comercial_caixa_abrir(uuid), public.comercial_caixa_listar(text, text, int),
  public.comercial_caixa_ve(text, text, uuid), public.comercial_caixa_espelhar_saida(), public.comercial_caixa_enfileirar(), public.comercial_caixa_preencher(), public.comercial_caixa_tirar_promocao(), public.comercial_parece_promocao(text, text, text), public.comercial_anexos_conferir(jsonb), public.comercial_email_de(text);
drop table if exists public.comercial_ia_aprendizado;
delete from public.prospeccao_ia_pedidos where tipo = 'caixa';
alter table public.prospeccao_ia_pedidos drop constraint if exists prospeccao_ia_pedidos_alvo_check, drop constraint if exists prospeccao_ia_pedidos_tipo_check, drop column if exists mensagem_id;
alter table public.prospeccao_ia_pedidos add constraint prospeccao_ia_pedidos_tipo_check check (tipo in ('resposta','primeiro_contato')), alter column cnpj set not null;
update public.prospeccao_caixa_mensagens set pasta = case pasta when 'saida' then 'enviados' else 'entrada' end where pasta in ('saida','promocoes');
alter table public.prospeccao_caixa_mensagens drop constraint if exists prospeccao_caixa_mensagens_classe_check, drop constraint if exists prospeccao_caixa_mensagens_pasta_check;
alter table public.prospeccao_caixa_mensagens add constraint prospeccao_caixa_mensagens_pasta_check check (pasta in ('entrada','quentes','rascunhos','enviados','arquivados','spam','lixeira')),
  drop column if exists cnpj, drop column if exists contato, drop column if exists responder_a, drop column if exists criado_por, drop column if exists pasta_antes, drop column if exists respondida_em, drop column if exists envio_erro,
  drop column if exists classe, drop column if exists resumo, drop column if exists dados, drop column if exists sugestao, drop column if exists sugestao_motivo;
-- prospeccao_trab_conversa e prospeccao_trab_pedir_sugestao: rodar de novo os textos da 20261222-1000 e da 20261222-0900.
