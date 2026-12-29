set -e
S="su postgres -c"
su postgres -c "psql -q -c 'drop database if exists rr' -c 'create database rr'"
P="psql -q -v ON_ERROR_STOP=1 -d rr"
su postgres -c "$P -f /tmp/t2/base2.sql" 2>&1 | grep -i error || true
su postgres -c "$P -1 -f /home/claude/rbr-motorista/supabase/migrations/20261229-1000-testador-papel.sql"
su postgres -c "$P -1 -f /home/claude/rbr-motorista/supabase/migrations/20261229-1001-testador-trava-e-limpeza.sql" 2>&1 | grep -iE "error" || true
su postgres -c "$P -f /tmp/t2/real.sql" 2>&1 | grep -i error | head -3 || true
