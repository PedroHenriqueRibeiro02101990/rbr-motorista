-- Desfaz 20261229-1000-robo-email-textos-e-travas.sql (parcial: textos antigos dos modelos e os 3 rascunhos antigos NÃO voltam; o robô refaz os rascunhos).
drop trigger if exists prospeccao_robo_marcar_empresa on public.prospeccao_empresas;
drop function if exists public.prospeccao_robo_marcar_empresa();
delete from public.prospeccao_nao_contatar where motivo = 'robo_email';
delete from public.parametros_sistema where chave = 'PROSPECCAO_ROBO_CAIXA';
update public.prospeccao_modelos set ativo = false where tipo like 'resp\_%' and tipo <> 'resp_preco';
-- volta a lista antiga de campos do gatilho dos modelos (sem saudacao e assinatura); os textos novos usam esses campos, então desative os toques antes se voltar.
create or replace function public.trg_fn_prospeccao_modelo_valida() returns trigger language plpgsql set search_path to 'public', 'pg_temp' as $f$
declare v text; m text[];
begin
  foreach v in array array[new.assunto, new.corpo] loop
    if v ~* '</?[a-z][^>]*>' then raise exception 'O texto nao pode conter HTML.'; end if;
    for m in select regexp_matches(v, '\{([^{}]*)\}', 'g') loop
      if m[1] not in ('segmento_legivel','segmento_frase','cidade','nome','empresa','veiculo','whatsapp','assinante','apresentacao') then
        raise exception 'Variavel desconhecida: {%}.', m[1];
      end if;
    end loop;
  end loop;
  new.atualizado_em := now();
  new.atualizado_por := coalesce(public.current_pessoa_id(), new.atualizado_por);
  return new;
end $f$;
