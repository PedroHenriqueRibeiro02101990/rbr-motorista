-- Número único do serviço (decisão do Pedro de 27/11/2026; OK para preparar em 19/12/2026, NÃO aplicar sem o OK dele).
-- Cada cotação nasce com um número sequencial (S-0412). A operação usa o mesmo número da cotação de origem; quando a cotação vira
-- várias operações (lote), a tela mostra S-0412-1, S-0412-2... (o sufixo é calculado na tela, não é gravado).
-- Só adiciona uma coluna, uma sequência e um padrão para linhas novas. Não apaga nem altera nenhum dado existente.
-- As cotações que já existem são numeradas uma vez, em ordem de criação (a mais antiga é a 1).
-- Rollback: supabase/rollback/rollback-20261219-1000-numero-unico-servico.sql
do $chk$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'cotacoes' and column_name = 'numero_servico') then
    raise exception 'cotacoes.numero_servico ja existe: nao aplicar, avisar o Claude do projeto.';
  end if;
end
$chk$;

create sequence public.cotacoes_numero_servico_seq as integer minvalue 1 start 1;

alter table public.cotacoes add column numero_servico integer;

-- Numera as cotações existentes (inclusive as de teste e as canceladas, para o número nunca mudar de dono).
with ordem as (
  select id, row_number() over (order by created_at, id) as n from public.cotacoes
)
update public.cotacoes c set numero_servico = o.n from ordem o where o.id = c.id;

-- A próxima cotação continua de onde parou.
select setval('public.cotacoes_numero_servico_seq', coalesce((select max(numero_servico) from public.cotacoes), 0) + 1, false);

alter table public.cotacoes alter column numero_servico set default nextval('public.cotacoes_numero_servico_seq');
alter table public.cotacoes alter column numero_servico set not null;
alter table public.cotacoes add constraint cotacoes_numero_servico_key unique (numero_servico);
alter sequence public.cotacoes_numero_servico_seq owned by public.cotacoes.numero_servico;

comment on column public.cotacoes.numero_servico is 'Número único do serviço (S-0412): igual da cotação à operação. Sequencial, nunca reaproveitado.';

-- Conferência: nenhuma cotação sem número e nenhum número repetido.
do $ok$
begin
  if exists (select 1 from public.cotacoes where numero_servico is null) then raise exception 'cotacao sem numero'; end if;
  if (select count(*) from public.cotacoes) <> (select count(distinct numero_servico) from public.cotacoes) then raise exception 'numero repetido'; end if;
end
$ok$;
