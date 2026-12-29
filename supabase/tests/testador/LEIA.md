Prova da trava e da limpeza do login testador num Postgres 16 descartável, com um esquema SINTÉTICO (não é cópia do banco real):
    createdb tt; psql -d tt -f 1-esquema-sintetico.sql; psql -d tt -1 -f ../../migrations/20261229-1000-testador-papel.sql
    psql -d tt -1 -f ../../migrations/20261229-1001-testador-trava-e-limpeza.sql; psql -d tt -f 2-fluxo-e-limpeza.sql
Esperado: no passo 4 todas as linhas "ok"; no passo 5, erro "PAROU: registro REAL pendurado em teste" e a cotação de teste continua lá.
A prova no esquema real é o ensaio (Actions > banco > ensaio) e a limpeza em ensaio (testador_limpeza_apagar() sem argumento) num banco de ramificação.
