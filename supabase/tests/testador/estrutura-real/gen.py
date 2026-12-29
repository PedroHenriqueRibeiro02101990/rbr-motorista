import re, uuid, hashlib, json
F=[re.match(r'(\w+)\.(\w+)>(\w+)\.(\w+):(\w)$',l.strip()).groups() for l in open('/tmp/t/fks.txt') if l.strip()]
tabs=set()
for c,_,p,_,_ in F: tabs|={c,p}
nofk_cols={'auditoria_financeira':['registro_id'],'auditoria_log':['entidade_id'],'cadastro_auditoria':['entidade_id'],'notificacoes':['referencia_id'],'aprovacoes_lancamento':['referencia_id'],'nfse_comissao':['referencia_id'],'documentacao_operacao_versoes':['operacao_id'],'giro_aportes':['operacao_id']}
tabs|=set(nofk_cols)
noid={'aceites_termo_pdf','alertas_conformidade_revisoes','comercial_perfil','funcoes_pessoa','lancamento_documentos','notas_parceiro_operacoes','prospeccao_curso_progresso'}
intid={'auditoria_financeira','auditoria_log','comissao_agenciador_eventos','posicoes_gps','prospeccao_caixa_acoes'}
fkcols={}
for c,col,p,pc,r in F: fkcols.setdefault(c,[]).append((col,p,r))
rule={'a':'','c':' on delete cascade','n':' on delete set null','r':' on delete restrict'}
spec={'pessoas':["auth_user_id uuid","papel papel_pessoa not null default 'condutor'","tipo_pessoa_doc tipo_pessoa_doc not null default 'PF'","cpf text","cnpj text","status status_ciclo_vida not null default 'ativo'","nome text","eh_teste boolean not null default false"],
 'clientes':['razao_social text'],'veiculos':['placa text',"eh_teste boolean not null default false"],
 'cotacoes':["eh_teste boolean not null default false","numero_servico int default nextval('cotacoes_numero_servico_seq')","valor numeric"],
 'operacoes':["eh_teste boolean not null default false"],'lancamentos_financeiros':['valor numeric'],'auditoria_financeira':['tabela_origem text'],'auditoria_log':['acao text']}
ddl=[]
for t in sorted(tabs):
    cols=[]
    if t in intid: cols.append('id bigserial primary key')
    elif t not in noid: cols.append('id uuid primary key default gen_random_uuid()')
    seen=set()
    for col,p,r in fkcols.get(t,[]):
        if col not in seen: seen.add(col); cols.append(f'{col} uuid')
    for col in nofk_cols.get(t,[]):
        if col not in seen: cols.append(f'{col} uuid')
    ddl.append(f'create table {t} ({", ".join(cols+spec.get(t,[]))});')
fkddl=[f'alter table {c} add constraint fk{i} foreign key ({col}) references {p}({pc}){rule[r]};' for i,(c,col,p,pc,r) in enumerate(F)]
open('esquema.sql','w').write('\n'.join(ddl+fkddl)+'\n')
parents={t:set() for t in tabs}
for c,col,p,pc,r in F:
    if c!=p: parents[c].add(p)
order=[];state={}
def dfs(t):
    if t in state: return
    state[t]=1
    for p in sorted(parents[t]): dfs(p)
    order.append(t)
for t in sorted(tabs): dfs(t)
def rid(flavor,t): return str(uuid.UUID(hashlib.md5((flavor+t).encode()).hexdigest()))
def fill(flavor, only, marker_tabs):
    out=[]; filled=set(); n=0
    for t in order:
        if only is not None and t not in only: continue
        cols=[];vals=[]
        if t not in noid and t not in intid: cols.append('id'); vals.append(f"'{rid(flavor,t)}'")
        seen=set()
        for col,p,r in fkcols.get(t,[]):
            if col in seen: continue
            seen.add(col)
            if p in filled and p!=t and p not in noid and p not in intid: cols.append(col); vals.append(f"'{rid(flavor,p)}'")
        for col in nofk_cols.get(t,[]):
            for p in ('operacoes','lancamentos_financeiros'):
                if col in ('operacao_id','referencia_id','registro_id','entidade_id') and col not in cols and p in filled:
                    cols.append(col); vals.append(f"'{rid(flavor,p)}'"); break
        if t=='pessoas': cols+=['papel','cpf']; vals+=["'condutor'", "'52998224725'" if flavor=='real' else "'11144477735'"]
        if t=='clientes': cols.append('razao_social'); vals.append(f"'{flavor} cliente'")
        if flavor=='teste':
            if t in marker_tabs: cols.append('criado_pelo_testador'); vals.append('true')
            if t in ('pessoas','clientes','cotacoes','operacoes','veiculos'): cols.append('eh_teste'); vals.append('true')
        out.append(f"insert into {t}({','.join(cols)}) values ({','.join(vals)});"); filled.add(t)
    return out
open('real.sql','w').write('\n'.join(fill('real',None,set()))+'\n')
json.dump({'order':order,'tabs':sorted(tabs)},open('meta.json','w'))
import sys
sys.path.insert(0,'.')
FILHAS=set("clientes clientes_locais_entrega cotacoes cotacao_custos_adicionais cotacao_destinos pre_cotacoes pre_cotacao_itens propostas_publicas oportunidades operacoes operacao_alteracoes operacao_nfes operacao_reboques operacao_fornecedores operacao_checklist_fotos condicoes_pagamento_operacao ordens_coleta links_motorista links_motorista_eventos pessoas veiculos documentos_pessoais_imagens contatos_motoristas lancamentos_financeiros documentos_financeiros lancamento_documentos trilha_auditoria pedagio_historico avisos_carga_motorista incidentes_carga auditoria_log cadastro_auditoria parcelas_pagamento_motorista operacao_ciot_vpo ciot_registros alertas_conformidade_revisoes saude_fiscal_achados pontuacao_eventos posicoes_gps rntrc_consultas funcoes_pessoa comercial_perfil assinaturas_motorista bloqueios_acesso_veiculo operacao_cancelamento_passos".split())
MARC=set("clientes clientes_locais_entrega cotacoes cotacao_custos_adicionais cotacao_destinos pre_cotacoes pre_cotacao_itens propostas_publicas oportunidades operacoes operacao_alteracoes operacao_nfes operacao_reboques operacao_fornecedores operacao_checklist_fotos condicoes_pagamento_operacao ordens_coleta links_motorista links_motorista_eventos pessoas veiculos documentos_pessoais_imagens contatos_motoristas lancamentos_financeiros documentos_financeiros lancamento_documentos trilha_auditoria pedagio_historico avisos_carga_motorista incidentes_carga auditoria_log cadastro_auditoria".split())
# cenário A: o que o testador de fato cria (tabelas liberadas a ele)
open('teste_A.sql','w').write('\n'.join(fill('teste',tabs & MARC,MARC & tabs))+'\n')
# cenário B: pior caso, uma linha de teste em TODAS as 120 tabelas
open('teste_B.sql','w').write('\n'.join(fill('teste',None,MARC & tabs))+'\n')
print(len(tabs),'tabelas', len(F),'FKs', len(tabs & MARC),'liberadas ao testador presentes')
