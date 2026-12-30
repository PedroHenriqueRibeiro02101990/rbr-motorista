-- desfaz so os dados e o parametro; a funcao prospeccao_trab_envio_estado volta com o rollback da 1600 (ou rode esta migration anterior de novo).
begin;
delete from public.prospeccao_textos_primeiro_contato where id in (select id from public.prospeccao_textos_primeiro_contato where atualizado_por is null);
delete from public.parametros_sistema where chave = 'PROSPECCAO_PRIMEIRO_CONTATO_FONTE';
commit;
