-- Desfaz 20261229-1100-robo-fila-da-base.sql (só remove a função; empresas e contatos já carregados ficam).
drop function if exists public.prospeccao_robo_fila_base(int, boolean);
drop function if exists public.prospeccao_dominio_publico(text);
