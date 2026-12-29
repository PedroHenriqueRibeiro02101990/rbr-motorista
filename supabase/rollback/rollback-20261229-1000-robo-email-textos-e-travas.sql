-- Desfaz 20261229-1000-robo-email-textos-e-travas.sql (parcial: textos antigos dos modelos e os 3 rascunhos antigos NÃO voltam; o robô refaz os rascunhos).
drop trigger if exists prospeccao_robo_marcar_empresa on public.prospeccao_empresas;
drop function if exists public.prospeccao_robo_marcar_empresa();
delete from public.prospeccao_nao_contatar where motivo = 'robo_email';
delete from public.parametros_sistema where chave = 'PROSPECCAO_ROBO_CAIXA';
update public.prospeccao_modelos set ativo = false where tipo like 'resp\_%' and tipo <> 'resp_preco';
