-- Desfaz a CARGA de 20261230-1000 (a limpeza não tem volta: as mensagens apagadas eram rascunhos e são refeitas pelo robô).
-- Remove só empresas carregadas pela fila da base que continuam "qualificado" e sem nenhuma mensagem.
delete from public.prospeccao_contatos where empresa_id in (
  select e.id from public.prospeccao_empresas e
   where e.origem_contato like '%carga do robo 29/12/2026%' and e.status = 'qualificado'
     and not exists (select 1 from public.prospeccao_mensagens m where m.empresa_id = e.id));
delete from public.prospeccao_empresas e
 where e.origem_contato like '%carga do robo 29/12/2026%' and e.status = 'qualificado'
   and not exists (select 1 from public.prospeccao_mensagens m where m.empresa_id = e.id)
   and not exists (select 1 from public.prospeccao_contatos c where c.empresa_id = e.id);
