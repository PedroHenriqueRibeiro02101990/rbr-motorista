export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      aceites_termo: {
        Row: {
          aceito_em: string
          clausulas: Json
          hash_texto: string
          id: string
          ip: string | null
          pessoa_id: string
          termo_id: string
          texto_aceito: string
          tipo: string
          user_agent: string | null
          versao_termo: number
        }
        Insert: {
          aceito_em?: string
          clausulas: Json
          hash_texto: string
          id?: string
          ip?: string | null
          pessoa_id: string
          termo_id: string
          texto_aceito: string
          tipo: string
          user_agent?: string | null
          versao_termo: number
        }
        Update: {
          aceito_em?: string
          clausulas?: Json
          hash_texto?: string
          id?: string
          ip?: string | null
          pessoa_id?: string
          termo_id?: string
          texto_aceito?: string
          tipo?: string
          user_agent?: string | null
          versao_termo?: number
        }
        Relationships: [
          {
            foreignKeyName: "aceites_termo_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aceites_termo_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "aceites_termo_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "aceites_termo_termo_id_fkey"
            columns: ["termo_id"]
            isOneToOne: false
            referencedRelation: "termos_contrato"
            referencedColumns: ["id"]
          },
        ]
      }
      aceites_termo_pdf: {
        Row: {
          aceite_id: string
          created_at: string
          gerado_por: string | null
          hash_pdf: string
          pdf_path: string
        }
        Insert: {
          aceite_id: string
          created_at?: string
          gerado_por?: string | null
          hash_pdf: string
          pdf_path: string
        }
        Update: {
          aceite_id?: string
          created_at?: string
          gerado_por?: string | null
          hash_pdf?: string
          pdf_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "aceites_termo_pdf_aceite_id_fkey"
            columns: ["aceite_id"]
            isOneToOne: true
            referencedRelation: "aceites_termo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aceites_termo_pdf_gerado_por_fkey"
            columns: ["gerado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aceites_termo_pdf_gerado_por_fkey"
            columns: ["gerado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "aceites_termo_pdf_gerado_por_fkey"
            columns: ["gerado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      aet_autorizacoes: {
        Row: {
          created_at: string
          documento_url: string | null
          id: string
          rota: string | null
          validade: string | null
          veiculo_id: string
        }
        Insert: {
          created_at?: string
          documento_url?: string | null
          id?: string
          rota?: string | null
          validade?: string | null
          veiculo_id: string
        }
        Update: {
          created_at?: string
          documento_url?: string | null
          id?: string
          rota?: string | null
          validade?: string | null
          veiculo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "aet_autorizacoes_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["veiculo_id"]
          },
          {
            foreignKeyName: "aet_autorizacoes_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: false
            referencedRelation: "veiculos"
            referencedColumns: ["id"]
          },
        ]
      }
      agenciador_faixa_override: {
        Row: {
          id: number
          max_qtd: number | null
          min_qtd: number
          percentual: number
        }
        Insert: {
          id?: never
          max_qtd?: number | null
          min_qtd: number
          percentual: number
        }
        Update: {
          id?: never
          max_qtd?: number | null
          min_qtd?: number
          percentual?: number
        }
        Relationships: []
      }
      alertas_conformidade_revisoes: {
        Row: {
          codigo: string
          observacao: string
          operacao_id: string
          revisado_em: string
          revisado_por: string | null
        }
        Insert: {
          codigo: string
          observacao: string
          operacao_id: string
          revisado_em?: string
          revisado_por?: string | null
        }
        Update: {
          codigo?: string
          observacao?: string
          operacao_id?: string
          revisado_em?: string
          revisado_por?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "alertas_conformidade_revisoes_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alertas_conformidade_revisoes_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "alertas_conformidade_revisoes_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "alertas_conformidade_revisoes_revisado_por_fkey"
            columns: ["revisado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alertas_conformidade_revisoes_revisado_por_fkey"
            columns: ["revisado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "alertas_conformidade_revisoes_revisado_por_fkey"
            columns: ["revisado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      analises_financeiras_ia: {
        Row: {
          base: Json | null
          created_at: string
          criado_por: string | null
          id: string
          modelo: string | null
          resultado: Json
        }
        Insert: {
          base?: Json | null
          created_at?: string
          criado_por?: string | null
          id?: string
          modelo?: string | null
          resultado: Json
        }
        Update: {
          base?: Json | null
          created_at?: string
          criado_por?: string | null
          id?: string
          modelo?: string | null
          resultado?: Json
        }
        Relationships: [
          {
            foreignKeyName: "analises_financeiras_ia_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "analises_financeiras_ia_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "analises_financeiras_ia_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      apolices_seguro: {
        Row: {
          created_at: string
          detalhes: Json | null
          faixa_risco: string | null
          id: string
          numero_apolice: string | null
          premio_minimo_mensal: number | null
          responsavel_seguro: string
          seguradora_cnpj: string | null
          seguradora_nome: string | null
          taxa_tag_seguro: number | null
          teto_cobertura_por_embarque: number
          tipo: string
          vigencia_fim: string | null
          vigencia_inicio: string | null
        }
        Insert: {
          created_at?: string
          detalhes?: Json | null
          faixa_risco?: string | null
          id?: string
          numero_apolice?: string | null
          premio_minimo_mensal?: number | null
          responsavel_seguro?: string
          seguradora_cnpj?: string | null
          seguradora_nome?: string | null
          taxa_tag_seguro?: number | null
          teto_cobertura_por_embarque: number
          tipo?: string
          vigencia_fim?: string | null
          vigencia_inicio?: string | null
        }
        Update: {
          created_at?: string
          detalhes?: Json | null
          faixa_risco?: string | null
          id?: string
          numero_apolice?: string | null
          premio_minimo_mensal?: number | null
          responsavel_seguro?: string
          seguradora_cnpj?: string | null
          seguradora_nome?: string | null
          taxa_tag_seguro?: number | null
          teto_cobertura_por_embarque?: number
          tipo?: string
          vigencia_fim?: string | null
          vigencia_inicio?: string | null
        }
        Relationships: []
      }
      aprovacoes_lancamento: {
        Row: {
          aprovado_em: string | null
          aprovado_por: string | null
          created_at: string
          id: string
          limite_configuravel_excedido: boolean
          referencia_id: string | null
          tipo_lancamento: string
          valor: number
        }
        Insert: {
          aprovado_em?: string | null
          aprovado_por?: string | null
          created_at?: string
          id?: string
          limite_configuravel_excedido?: boolean
          referencia_id?: string | null
          tipo_lancamento: string
          valor: number
        }
        Update: {
          aprovado_em?: string | null
          aprovado_por?: string | null
          created_at?: string
          id?: string
          limite_configuravel_excedido?: boolean
          referencia_id?: string | null
          tipo_lancamento?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "aprovacoes_lancamento_aprovado_por_fkey"
            columns: ["aprovado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "aprovacoes_lancamento_aprovado_por_fkey"
            columns: ["aprovado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "aprovacoes_lancamento_aprovado_por_fkey"
            columns: ["aprovado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      apuracao_impostos: {
        Row: {
          competencia: string
          created_at: string
          faixa_aplicada: string | null
          faturamento_base: number | null
          id: string
          imposto_devido: number | null
        }
        Insert: {
          competencia: string
          created_at?: string
          faixa_aplicada?: string | null
          faturamento_base?: number | null
          id?: string
          imposto_devido?: number | null
        }
        Update: {
          competencia?: string
          created_at?: string
          faixa_aplicada?: string | null
          faturamento_base?: number | null
          id?: string
          imposto_devido?: number | null
        }
        Relationships: []
      }
      assinaturas_motorista: {
        Row: {
          created_at: string
          dia_vencimento: number | null
          forma_cobranca: string
          id: string
          motorista_titular_id: string
          qtd_indicacoes_convertidas: number
          status: Database["public"]["Enums"]["status_assinatura"]
          teto_autorizado: number
          updated_at: string
          valor_atual: number
          valor_base: number
          veiculo_id: string
        }
        Insert: {
          created_at?: string
          dia_vencimento?: number | null
          forma_cobranca?: string
          id?: string
          motorista_titular_id: string
          qtd_indicacoes_convertidas?: number
          status?: Database["public"]["Enums"]["status_assinatura"]
          teto_autorizado: number
          updated_at?: string
          valor_atual?: number
          valor_base?: number
          veiculo_id: string
        }
        Update: {
          created_at?: string
          dia_vencimento?: number | null
          forma_cobranca?: string
          id?: string
          motorista_titular_id?: string
          qtd_indicacoes_convertidas?: number
          status?: Database["public"]["Enums"]["status_assinatura"]
          teto_autorizado?: number
          updated_at?: string
          valor_atual?: number
          valor_base?: number
          veiculo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "assinaturas_motorista_motorista_titular_id_fkey"
            columns: ["motorista_titular_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assinaturas_motorista_motorista_titular_id_fkey"
            columns: ["motorista_titular_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "assinaturas_motorista_motorista_titular_id_fkey"
            columns: ["motorista_titular_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "assinaturas_motorista_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: true
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["veiculo_id"]
          },
          {
            foreignKeyName: "assinaturas_motorista_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: true
            referencedRelation: "veiculos"
            referencedColumns: ["id"]
          },
        ]
      }
      auditoria_financeira: {
        Row: {
          executado_em: string
          executado_por: string | null
          id: number
          operacao_log: string
          payload_antes: Json | null
          payload_depois: Json | null
          registro_id: string
          tabela_origem: string
        }
        Insert: {
          executado_em?: string
          executado_por?: string | null
          id?: never
          operacao_log: string
          payload_antes?: Json | null
          payload_depois?: Json | null
          registro_id: string
          tabela_origem: string
        }
        Update: {
          executado_em?: string
          executado_por?: string | null
          id?: never
          operacao_log?: string
          payload_antes?: Json | null
          payload_depois?: Json | null
          registro_id?: string
          tabela_origem?: string
        }
        Relationships: [
          {
            foreignKeyName: "auditoria_financeira_executado_por_fkey"
            columns: ["executado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "auditoria_financeira_executado_por_fkey"
            columns: ["executado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "auditoria_financeira_executado_por_fkey"
            columns: ["executado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      auditoria_log: {
        Row: {
          acao: string
          created_at: string
          dado_antes: Json | null
          dado_depois: Json | null
          entidade: string
          entidade_id: string | null
          id: number
          papel: string | null
          pessoa_id_ator: string | null
        }
        Insert: {
          acao: string
          created_at?: string
          dado_antes?: Json | null
          dado_depois?: Json | null
          entidade: string
          entidade_id?: string | null
          id?: never
          papel?: string | null
          pessoa_id_ator?: string | null
        }
        Update: {
          acao?: string
          created_at?: string
          dado_antes?: Json | null
          dado_depois?: Json | null
          entidade?: string
          entidade_id?: string | null
          id?: never
          papel?: string | null
          pessoa_id_ator?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "auditoria_log_pessoa_id_ator_fkey"
            columns: ["pessoa_id_ator"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "auditoria_log_pessoa_id_ator_fkey"
            columns: ["pessoa_id_ator"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "auditoria_log_pessoa_id_ator_fkey"
            columns: ["pessoa_id_ator"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      autorizacoes_aet: {
        Row: {
          atualizado_por: string | null
          created_at: string
          created_by: string | null
          data_emissao: string | null
          data_solicitacao: string | null
          data_validade: string | null
          id: string
          itinerario_aprovado: string | null
          numero_aet: string | null
          observacoes: string | null
          operacao_id: string
          prazo_estimado_dias: number
          protocolo_siaet: string | null
          status: Database["public"]["Enums"]["status_aet"]
          updated_at: string
        }
        Insert: {
          atualizado_por?: string | null
          created_at?: string
          created_by?: string | null
          data_emissao?: string | null
          data_solicitacao?: string | null
          data_validade?: string | null
          id?: string
          itinerario_aprovado?: string | null
          numero_aet?: string | null
          observacoes?: string | null
          operacao_id: string
          prazo_estimado_dias?: number
          protocolo_siaet?: string | null
          status?: Database["public"]["Enums"]["status_aet"]
          updated_at?: string
        }
        Update: {
          atualizado_por?: string | null
          created_at?: string
          created_by?: string | null
          data_emissao?: string | null
          data_solicitacao?: string | null
          data_validade?: string | null
          id?: string
          itinerario_aprovado?: string | null
          numero_aet?: string | null
          observacoes?: string | null
          operacao_id?: string
          prazo_estimado_dias?: number
          protocolo_siaet?: string | null
          status?: Database["public"]["Enums"]["status_aet"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "autorizacoes_aet_atualizado_por_fkey"
            columns: ["atualizado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "autorizacoes_aet_atualizado_por_fkey"
            columns: ["atualizado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "autorizacoes_aet_atualizado_por_fkey"
            columns: ["atualizado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "autorizacoes_aet_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "autorizacoes_aet_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "autorizacoes_aet_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "autorizacoes_aet_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: true
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "autorizacoes_aet_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: true
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "autorizacoes_aet_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: true
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
        ]
      }
      averbacoes_negociacao: {
        Row: {
          created_at: string
          id: string
          negociado_por: string | null
          operacao_id: string
          resolvido_em: string | null
          sla_prazo: string | null
          status: Database["public"]["Enums"]["status_averbacao"]
        }
        Insert: {
          created_at?: string
          id?: string
          negociado_por?: string | null
          operacao_id: string
          resolvido_em?: string | null
          sla_prazo?: string | null
          status?: Database["public"]["Enums"]["status_averbacao"]
        }
        Update: {
          created_at?: string
          id?: string
          negociado_por?: string | null
          operacao_id?: string
          resolvido_em?: string | null
          sla_prazo?: string | null
          status?: Database["public"]["Enums"]["status_averbacao"]
        }
        Relationships: [
          {
            foreignKeyName: "averbacoes_negociacao_negociado_por_fkey"
            columns: ["negociado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "averbacoes_negociacao_negociado_por_fkey"
            columns: ["negociado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "averbacoes_negociacao_negociado_por_fkey"
            columns: ["negociado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "averbacoes_negociacao_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "averbacoes_negociacao_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "averbacoes_negociacao_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
        ]
      }
      avisos_carga_motorista: {
        Row: {
          enviado_em: string
          enviado_por: string | null
          id: string
          mensagem_id: string | null
          operacao_id: string
          pessoa_id: string
          texto_final: string
          veiculo_id: string | null
        }
        Insert: {
          enviado_em?: string
          enviado_por?: string | null
          id?: string
          mensagem_id?: string | null
          operacao_id: string
          pessoa_id: string
          texto_final: string
          veiculo_id?: string | null
        }
        Update: {
          enviado_em?: string
          enviado_por?: string | null
          id?: string
          mensagem_id?: string | null
          operacao_id?: string
          pessoa_id?: string
          texto_final?: string
          veiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "avisos_carga_motorista_enviado_por_fkey"
            columns: ["enviado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avisos_carga_motorista_enviado_por_fkey"
            columns: ["enviado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "avisos_carga_motorista_enviado_por_fkey"
            columns: ["enviado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "avisos_carga_motorista_mensagem_id_fkey"
            columns: ["mensagem_id"]
            isOneToOne: false
            referencedRelation: "mensagens_disparo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avisos_carga_motorista_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avisos_carga_motorista_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "avisos_carga_motorista_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "avisos_carga_motorista_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "avisos_carga_motorista_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "avisos_carga_motorista_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "avisos_carga_motorista_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["veiculo_id"]
          },
          {
            foreignKeyName: "avisos_carga_motorista_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: false
            referencedRelation: "veiculos"
            referencedColumns: ["id"]
          },
        ]
      }
      baixas_financeiras: {
        Row: {
          comprovante_documento_id: string | null
          confirmacao_antifraude: string | null
          conta_bancaria_id: string | null
          created_at: string
          criado_por: string | null
          data: string
          desconto: number
          estornada: boolean
          estornada_em: string | null
          estorno_motivo: string | null
          extrato_item_id: string | null
          forma_pagamento: string | null
          id: string
          juros_multa: number
          lancamento_id: string
          observacao: string | null
          valor: number
        }
        Insert: {
          comprovante_documento_id?: string | null
          confirmacao_antifraude?: string | null
          conta_bancaria_id?: string | null
          created_at?: string
          criado_por?: string | null
          data?: string
          desconto?: number
          estornada?: boolean
          estornada_em?: string | null
          estorno_motivo?: string | null
          extrato_item_id?: string | null
          forma_pagamento?: string | null
          id?: string
          juros_multa?: number
          lancamento_id: string
          observacao?: string | null
          valor: number
        }
        Update: {
          comprovante_documento_id?: string | null
          confirmacao_antifraude?: string | null
          conta_bancaria_id?: string | null
          created_at?: string
          criado_por?: string | null
          data?: string
          desconto?: number
          estornada?: boolean
          estornada_em?: string | null
          estorno_motivo?: string | null
          extrato_item_id?: string | null
          forma_pagamento?: string | null
          id?: string
          juros_multa?: number
          lancamento_id?: string
          observacao?: string | null
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "baixas_extrato_item_fk"
            columns: ["extrato_item_id"]
            isOneToOne: false
            referencedRelation: "extrato_itens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "baixas_financeiras_comprovante_documento_id_fkey"
            columns: ["comprovante_documento_id"]
            isOneToOne: false
            referencedRelation: "documentos_financeiros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "baixas_financeiras_conta_bancaria_id_fkey"
            columns: ["conta_bancaria_id"]
            isOneToOne: false
            referencedRelation: "contas_bancarias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "baixas_financeiras_conta_bancaria_id_fkey"
            columns: ["conta_bancaria_id"]
            isOneToOne: false
            referencedRelation: "v_saldos_contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "baixas_financeiras_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "baixas_financeiras_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "baixas_financeiras_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "baixas_financeiras_lancamento_id_fkey"
            columns: ["lancamento_id"]
            isOneToOne: false
            referencedRelation: "lancamentos_financeiros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "baixas_financeiras_lancamento_id_fkey"
            columns: ["lancamento_id"]
            isOneToOne: false
            referencedRelation: "v_lancamentos"
            referencedColumns: ["id"]
          },
        ]
      }
      base_conhecimento_ia: {
        Row: {
          ativo: boolean
          atualizado_em: string
          categoria: string
          conteudo: string
          criado_em: string
          fonte: string | null
          id: string
          tags: string[]
          titulo: string
        }
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          categoria: string
          conteudo: string
          criado_em?: string
          fonte?: string | null
          id?: string
          tags?: string[]
          titulo: string
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          categoria?: string
          conteudo?: string
          criado_em?: string
          fonte?: string | null
          id?: string
          tags?: string[]
          titulo?: string
        }
        Relationships: []
      }
      bloqueios_acesso_veiculo: {
        Row: {
          ativo: boolean
          criado_em: string
          id: string
          motivo: string
          prazo_carencia_dias: number
          resolvido_em: string | null
          veiculo_id: string
        }
        Insert: {
          ativo?: boolean
          criado_em?: string
          id?: string
          motivo: string
          prazo_carencia_dias?: number
          resolvido_em?: string | null
          veiculo_id: string
        }
        Update: {
          ativo?: boolean
          criado_em?: string
          id?: string
          motivo?: string
          prazo_carencia_dias?: number
          resolvido_em?: string | null
          veiculo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bloqueios_acesso_veiculo_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["veiculo_id"]
          },
          {
            foreignKeyName: "bloqueios_acesso_veiculo_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: false
            referencedRelation: "veiculos"
            referencedColumns: ["id"]
          },
        ]
      }
      campos_obrigatorios_fiscais: {
        Row: {
          campo: string
          condicao: string | null
          documentos: string[]
          entidade: string
          id: number
          motivo: string
          ordem: number
          rotulo: string
          tela: string
        }
        Insert: {
          campo: string
          condicao?: string | null
          documentos: string[]
          entidade: string
          id?: never
          motivo: string
          ordem?: number
          rotulo: string
          tela: string
        }
        Update: {
          campo?: string
          condicao?: string | null
          documentos?: string[]
          entidade?: string
          id?: never
          motivo?: string
          ordem?: number
          rotulo?: string
          tela?: string
        }
        Relationships: []
      }
      categorias_financeiras: {
        Row: {
          ativa: boolean
          codigo: string | null
          created_at: string
          grupo: string
          id: string
          natureza: string
          nome: string
          ordem: number
          sistema: boolean
          tipo: string
          tributavel: boolean
        }
        Insert: {
          ativa?: boolean
          codigo?: string | null
          created_at?: string
          grupo: string
          id?: string
          natureza?: string
          nome: string
          ordem?: number
          sistema?: boolean
          tipo: string
          tributavel?: boolean
        }
        Update: {
          ativa?: boolean
          codigo?: string | null
          created_at?: string
          grupo?: string
          id?: string
          natureza?: string
          nome?: string
          ordem?: number
          sistema?: boolean
          tipo?: string
          tributavel?: boolean
        }
        Relationships: []
      }
      ciot_registros: {
        Row: {
          condicao_pagamento_id: string
          emitido_em: string | null
          id: string
          numero_ciot: string | null
          operacao_id: string
          pagador: string
          provedor: string
          status: Database["public"]["Enums"]["status_documento_fiscal"]
        }
        Insert: {
          condicao_pagamento_id: string
          emitido_em?: string | null
          id?: string
          numero_ciot?: string | null
          operacao_id: string
          pagador: string
          provedor?: string
          status?: Database["public"]["Enums"]["status_documento_fiscal"]
        }
        Update: {
          condicao_pagamento_id?: string
          emitido_em?: string | null
          id?: string
          numero_ciot?: string | null
          operacao_id?: string
          pagador?: string
          provedor?: string
          status?: Database["public"]["Enums"]["status_documento_fiscal"]
        }
        Relationships: [
          {
            foreignKeyName: "ciot_registros_condicao_pagamento_id_fkey"
            columns: ["condicao_pagamento_id"]
            isOneToOne: false
            referencedRelation: "condicoes_pagamento_operacao"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ciot_registros_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: true
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ciot_registros_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: true
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "ciot_registros_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: true
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
        ]
      }
      clientes: {
        Row: {
          agenciador_id: string | null
          bairro: string | null
          celular_whatsapp: string | null
          cep: string | null
          cidade: string | null
          cnae: string | null
          cnpj: string | null
          complemento: string | null
          condicoes_pagamento_prazo: string | null
          cpf: string | null
          created_at: string
          deleted_at: string | null
          email: string | null
          id: string
          ie_situacao: string | null
          inscricao_estadual: string | null
          logradouro: string | null
          nome_contato_comercial: string | null
          nome_fantasia: string | null
          numero_endereco: string | null
          origem: string
          razao_social: string | null
          situacao_cadastral: string | null
          status: Database["public"]["Enums"]["status_ciclo_vida"]
          tipo_pessoa_doc: Database["public"]["Enums"]["tipo_pessoa_doc"]
          uf: string | null
          updated_at: string
        }
        Insert: {
          agenciador_id?: string | null
          bairro?: string | null
          celular_whatsapp?: string | null
          cep?: string | null
          cidade?: string | null
          cnae?: string | null
          cnpj?: string | null
          complemento?: string | null
          condicoes_pagamento_prazo?: string | null
          cpf?: string | null
          created_at?: string
          deleted_at?: string | null
          email?: string | null
          id?: string
          ie_situacao?: string | null
          inscricao_estadual?: string | null
          logradouro?: string | null
          nome_contato_comercial?: string | null
          nome_fantasia?: string | null
          numero_endereco?: string | null
          origem?: string
          razao_social?: string | null
          situacao_cadastral?: string | null
          status?: Database["public"]["Enums"]["status_ciclo_vida"]
          tipo_pessoa_doc?: Database["public"]["Enums"]["tipo_pessoa_doc"]
          uf?: string | null
          updated_at?: string
        }
        Update: {
          agenciador_id?: string | null
          bairro?: string | null
          celular_whatsapp?: string | null
          cep?: string | null
          cidade?: string | null
          cnae?: string | null
          cnpj?: string | null
          complemento?: string | null
          condicoes_pagamento_prazo?: string | null
          cpf?: string | null
          created_at?: string
          deleted_at?: string | null
          email?: string | null
          id?: string
          ie_situacao?: string | null
          inscricao_estadual?: string | null
          logradouro?: string | null
          nome_contato_comercial?: string | null
          nome_fantasia?: string | null
          numero_endereco?: string | null
          origem?: string
          razao_social?: string | null
          situacao_cadastral?: string | null
          status?: Database["public"]["Enums"]["status_ciclo_vida"]
          tipo_pessoa_doc?: Database["public"]["Enums"]["tipo_pessoa_doc"]
          uf?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clientes_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clientes_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "clientes_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      comissao_agenciador_eventos: {
        Row: {
          agenciador_id: string
          created_at: string
          data: string
          evento: string
          id: number
          veiculo_id: string | null
        }
        Insert: {
          agenciador_id: string
          created_at?: string
          data: string
          evento: string
          id?: never
          veiculo_id?: string | null
        }
        Update: {
          agenciador_id?: string
          created_at?: string
          data?: string
          evento?: string
          id?: never
          veiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "comissao_agenciador_eventos_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comissao_agenciador_eventos_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "comissao_agenciador_eventos_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "comissao_agenciador_eventos_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["veiculo_id"]
          },
          {
            foreignKeyName: "comissao_agenciador_eventos_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: false
            referencedRelation: "veiculos"
            referencedColumns: ["id"]
          },
        ]
      }
      comissoes_agenciador: {
        Row: {
          agenciador_id: string
          base_ativa_qtd: number
          competencia: string
          created_at: string
          creditado_em: string | null
          id: string
          percentual_aplicado: number
          status: Database["public"]["Enums"]["status_comissao_agenciador"]
          valor_calculado: number
        }
        Insert: {
          agenciador_id: string
          base_ativa_qtd: number
          competencia: string
          created_at?: string
          creditado_em?: string | null
          id?: string
          percentual_aplicado: number
          status?: Database["public"]["Enums"]["status_comissao_agenciador"]
          valor_calculado: number
        }
        Update: {
          agenciador_id?: string
          base_ativa_qtd?: number
          competencia?: string
          created_at?: string
          creditado_em?: string | null
          id?: string
          percentual_aplicado?: number
          status?: Database["public"]["Enums"]["status_comissao_agenciador"]
          valor_calculado?: number
        }
        Relationships: [
          {
            foreignKeyName: "comissoes_agenciador_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comissoes_agenciador_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "comissoes_agenciador_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      conciliacoes_bancarias: {
        Row: {
          banco: string
          conciliado_em: string | null
          created_at: string
          extrato_item_id: string
          id: string
          lancamento_sistema_id: string | null
          status: string
        }
        Insert: {
          banco: string
          conciliado_em?: string | null
          created_at?: string
          extrato_item_id: string
          id?: string
          lancamento_sistema_id?: string | null
          status?: string
        }
        Update: {
          banco?: string
          conciliado_em?: string | null
          created_at?: string
          extrato_item_id?: string
          id?: string
          lancamento_sistema_id?: string | null
          status?: string
        }
        Relationships: []
      }
      condicoes_pagamento_operacao: {
        Row: {
          aceito_pelo_motorista_em: string | null
          created_at: string
          frete_bruto: number | null
          id: string
          inss_aliquota: number | null
          inss_base: number | null
          inss_competencia: string | null
          inss_retido: number
          inss_vencimento_recolhimento: string | null
          meio_pagamento: Database["public"]["Enums"]["meio_pagamento"]
          operacao_id: string
          origem: Database["public"]["Enums"]["origem_operacao"]
          parceiro_id: string | null
          percentual_adiantamento: number | null
          retencao_aplica: boolean
          retencao_avisos: Json
          retencao_calculada_em: string | null
          retencao_motivo: string | null
          saldo_prazo_dias: number
          tipo: Database["public"]["Enums"]["tipo_pagamento_prazo"]
          updated_at: string
          valor_adiantamento: number | null
          valor_liquido: number | null
          valor_total_contrato: number
        }
        Insert: {
          aceito_pelo_motorista_em?: string | null
          created_at?: string
          frete_bruto?: number | null
          id?: string
          inss_aliquota?: number | null
          inss_base?: number | null
          inss_competencia?: string | null
          inss_retido?: number
          inss_vencimento_recolhimento?: string | null
          meio_pagamento: Database["public"]["Enums"]["meio_pagamento"]
          operacao_id: string
          origem: Database["public"]["Enums"]["origem_operacao"]
          parceiro_id?: string | null
          percentual_adiantamento?: number | null
          retencao_aplica?: boolean
          retencao_avisos?: Json
          retencao_calculada_em?: string | null
          retencao_motivo?: string | null
          saldo_prazo_dias?: number
          tipo: Database["public"]["Enums"]["tipo_pagamento_prazo"]
          updated_at?: string
          valor_adiantamento?: number | null
          valor_liquido?: number | null
          valor_total_contrato: number
        }
        Update: {
          aceito_pelo_motorista_em?: string | null
          created_at?: string
          frete_bruto?: number | null
          id?: string
          inss_aliquota?: number | null
          inss_base?: number | null
          inss_competencia?: string | null
          inss_retido?: number
          inss_vencimento_recolhimento?: string | null
          meio_pagamento?: Database["public"]["Enums"]["meio_pagamento"]
          operacao_id?: string
          origem?: Database["public"]["Enums"]["origem_operacao"]
          parceiro_id?: string | null
          percentual_adiantamento?: number | null
          retencao_aplica?: boolean
          retencao_avisos?: Json
          retencao_calculada_em?: string | null
          retencao_motivo?: string | null
          saldo_prazo_dias?: number
          tipo?: Database["public"]["Enums"]["tipo_pagamento_prazo"]
          updated_at?: string
          valor_adiantamento?: number | null
          valor_liquido?: number | null
          valor_total_contrato?: number
        }
        Relationships: [
          {
            foreignKeyName: "condicoes_pagamento_operacao_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: true
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "condicoes_pagamento_operacao_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: true
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "condicoes_pagamento_operacao_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: true
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "condicoes_pagamento_operacao_parceiro_id_fkey"
            columns: ["parceiro_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "condicoes_pagamento_operacao_parceiro_id_fkey"
            columns: ["parceiro_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "condicoes_pagamento_operacao_parceiro_id_fkey"
            columns: ["parceiro_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      condicoes_prazo: {
        Row: {
          ajustar_dia_util: boolean
          aplica_a: string
          ativa: boolean
          base: string
          codigo: string | null
          created_at: string
          descricao: string | null
          dia_fixo: number | null
          forma_padrao: string | null
          id: string
          modo: string
          nome: string
          padrao_pagar: boolean
          padrao_receber: boolean
          parcelas: Json
          updated_at: string
        }
        Insert: {
          ajustar_dia_util?: boolean
          aplica_a?: string
          ativa?: boolean
          base?: string
          codigo?: string | null
          created_at?: string
          descricao?: string | null
          dia_fixo?: number | null
          forma_padrao?: string | null
          id?: string
          modo?: string
          nome: string
          padrao_pagar?: boolean
          padrao_receber?: boolean
          parcelas?: Json
          updated_at?: string
        }
        Update: {
          ajustar_dia_util?: boolean
          aplica_a?: string
          ativa?: boolean
          base?: string
          codigo?: string | null
          created_at?: string
          descricao?: string | null
          dia_fixo?: number | null
          forma_padrao?: string | null
          id?: string
          modo?: string
          nome?: string
          padrao_pagar?: boolean
          padrao_receber?: boolean
          parcelas?: Json
          updated_at?: string
        }
        Relationships: []
      }
      configuracoes_lgpd: {
        Row: {
          chave: string
          valor: string
        }
        Insert: {
          chave: string
          valor: string
        }
        Update: {
          chave?: string
          valor?: string
        }
        Relationships: []
      }
      consultas_externas: {
        Row: {
          cnpj: string
          consultado_por: string | null
          created_at: string
          custo_centavos: number
          fonte: string
          id: string
          resultado: Json | null
          tem_protesto: boolean | null
        }
        Insert: {
          cnpj: string
          consultado_por?: string | null
          created_at?: string
          custo_centavos?: number
          fonte: string
          id?: string
          resultado?: Json | null
          tem_protesto?: boolean | null
        }
        Update: {
          cnpj?: string
          consultado_por?: string | null
          created_at?: string
          custo_centavos?: number
          fonte?: string
          id?: string
          resultado?: Json | null
          tem_protesto?: boolean | null
        }
        Relationships: []
      }
      contas_bancarias: {
        Row: {
          agencia: string | null
          ativa: boolean
          banco_codigo: string | null
          banco_nome: string | null
          conta: string | null
          created_at: string
          id: string
          nome: string
          padrao: boolean
          saldo_inicial: number
          saldo_inicial_em: string
          tipo: string
          updated_at: string
        }
        Insert: {
          agencia?: string | null
          ativa?: boolean
          banco_codigo?: string | null
          banco_nome?: string | null
          conta?: string | null
          created_at?: string
          id?: string
          nome: string
          padrao?: boolean
          saldo_inicial?: number
          saldo_inicial_em?: string
          tipo?: string
          updated_at?: string
        }
        Update: {
          agencia?: string | null
          ativa?: boolean
          banco_codigo?: string | null
          banco_nome?: string | null
          conta?: string | null
          created_at?: string
          id?: string
          nome?: string
          padrao?: boolean
          saldo_inicial?: number
          saldo_inicial_em?: string
          tipo?: string
          updated_at?: string
        }
        Relationships: []
      }
      contatos_motoristas: {
        Row: {
          cadastrado_em: string | null
          celular: string
          chave_telefone: string | null
          created_at: string
          ddd: string | null
          id: string
          nao_enviar: boolean
          nao_enviar_em: string | null
          nao_enviar_motivo: string | null
          nome: string
          observacao: string | null
          origem: string
          pessoa_id: string | null
          regiao: string | null
          status: string
          telefone_alternativo: string | null
          tipo_linha: string
          tipo_veiculo: string | null
          total_envios: number
          uf: string | null
          ultimo_envio_em: string | null
          updated_at: string
        }
        Insert: {
          cadastrado_em?: string | null
          celular: string
          chave_telefone?: string | null
          created_at?: string
          ddd?: string | null
          id?: string
          nao_enviar?: boolean
          nao_enviar_em?: string | null
          nao_enviar_motivo?: string | null
          nome: string
          observacao?: string | null
          origem?: string
          pessoa_id?: string | null
          regiao?: string | null
          status?: string
          telefone_alternativo?: string | null
          tipo_linha?: string
          tipo_veiculo?: string | null
          total_envios?: number
          uf?: string | null
          ultimo_envio_em?: string | null
          updated_at?: string
        }
        Update: {
          cadastrado_em?: string | null
          celular?: string
          chave_telefone?: string | null
          created_at?: string
          ddd?: string | null
          id?: string
          nao_enviar?: boolean
          nao_enviar_em?: string | null
          nao_enviar_motivo?: string | null
          nome?: string
          observacao?: string | null
          origem?: string
          pessoa_id?: string | null
          regiao?: string | null
          status?: string
          telefone_alternativo?: string | null
          tipo_linha?: string
          tipo_veiculo?: string | null
          total_envios?: number
          uf?: string | null
          ultimo_envio_em?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contatos_motoristas_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contatos_motoristas_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "contatos_motoristas_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      contrato_config: {
        Row: {
          chave: string
          descricao: string | null
          tipo: string
          updated_at: string
          valor: string | null
        }
        Insert: {
          chave: string
          descricao?: string | null
          tipo: string
          updated_at?: string
          valor?: string | null
        }
        Update: {
          chave?: string
          descricao?: string | null
          tipo?: string
          updated_at?: string
          valor?: string | null
        }
        Relationships: []
      }
      contratos_aceite: {
        Row: {
          aceito_em: string
          hash_documento: string | null
          id: string
          ip_aceite: string | null
          parte_id: string
          parte_tipo: string
          versao_contrato: string
        }
        Insert: {
          aceito_em?: string
          hash_documento?: string | null
          id?: string
          ip_aceite?: string | null
          parte_id: string
          parte_tipo: string
          versao_contrato: string
        }
        Update: {
          aceito_em?: string
          hash_documento?: string | null
          id?: string
          ip_aceite?: string | null
          parte_id?: string
          parte_tipo?: string
          versao_contrato?: string
        }
        Relationships: [
          {
            foreignKeyName: "contratos_aceite_parte_id_fkey"
            columns: ["parte_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contratos_aceite_parte_id_fkey"
            columns: ["parte_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "contratos_aceite_parte_id_fkey"
            columns: ["parte_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      contratos_agenciador: {
        Row: {
          agenciador_id: string
          arquivo_path: string
          conferencia: Json | null
          enviado_em: string
          hash_sha256: string
          id: string
          motivo: string | null
          status: string
          termo_id: string
          validado_em: string | null
          validado_por: string | null
          versao: number
        }
        Insert: {
          agenciador_id: string
          arquivo_path: string
          conferencia?: Json | null
          enviado_em?: string
          hash_sha256: string
          id?: string
          motivo?: string | null
          status?: string
          termo_id: string
          validado_em?: string | null
          validado_por?: string | null
          versao: number
        }
        Update: {
          agenciador_id?: string
          arquivo_path?: string
          conferencia?: Json | null
          enviado_em?: string
          hash_sha256?: string
          id?: string
          motivo?: string | null
          status?: string
          termo_id?: string
          validado_em?: string | null
          validado_por?: string | null
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "contratos_agenciador_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contratos_agenciador_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "contratos_agenciador_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "contratos_agenciador_termo_id_fkey"
            columns: ["termo_id"]
            isOneToOne: false
            referencedRelation: "termos_contrato"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contratos_agenciador_validado_por_fkey"
            columns: ["validado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contratos_agenciador_validado_por_fkey"
            columns: ["validado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "contratos_agenciador_validado_por_fkey"
            columns: ["validado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      cotacao_custos_adicionais: {
        Row: {
          cotacao_id: string
          created_at: string
          descricao: string | null
          forma_calculo: string
          fornecedor_id: string | null
          id: string
          quantidade: number
          recebedor: string
          tipo_id: string
          updated_at: string
          valor_total: number
          valor_unitario: number
        }
        Insert: {
          cotacao_id: string
          created_at?: string
          descricao?: string | null
          forma_calculo: string
          fornecedor_id?: string | null
          id?: string
          quantidade?: number
          recebedor: string
          tipo_id: string
          updated_at?: string
          valor_total?: number
          valor_unitario?: number
        }
        Update: {
          cotacao_id?: string
          created_at?: string
          descricao?: string | null
          forma_calculo?: string
          fornecedor_id?: string | null
          id?: string
          quantidade?: number
          recebedor?: string
          tipo_id?: string
          updated_at?: string
          valor_total?: number
          valor_unitario?: number
        }
        Relationships: [
          {
            foreignKeyName: "cotacao_custos_adicionais_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "cotacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cotacao_custos_adicionais_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["cotacao_id"]
          },
          {
            foreignKeyName: "cotacao_custos_adicionais_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "v_cotacao_saldo"
            referencedColumns: ["cotacao_id"]
          },
          {
            foreignKeyName: "cotacao_custos_adicionais_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cotacao_custos_adicionais_tipo_id_fkey"
            columns: ["tipo_id"]
            isOneToOne: false
            referencedRelation: "tipos_custo_adicional"
            referencedColumns: ["id"]
          },
        ]
      }
      cotacao_destinos: {
        Row: {
          cargas_previstas: number
          cidade_destino: string | null
          cotacao_id: string
          created_at: string
          custo_financeiro: number
          distancia_km: number | null
          eixos: number | null
          endereco_entrega: string | null
          frete_motorista: number | null
          ibge_destino: string | null
          id: string
          margem_pct: number | null
          ordem: number
          pedagio: number | null
          piso_antt_referencia: number | null
          tabela_antt: string | null
          tipo_carga: string | null
          uf_destino: string | null
          updated_at: string
          valor: number
        }
        Insert: {
          cargas_previstas?: number
          cidade_destino?: string | null
          cotacao_id: string
          created_at?: string
          custo_financeiro?: number
          distancia_km?: number | null
          eixos?: number | null
          endereco_entrega?: string | null
          frete_motorista?: number | null
          ibge_destino?: string | null
          id?: string
          margem_pct?: number | null
          ordem?: number
          pedagio?: number | null
          piso_antt_referencia?: number | null
          tabela_antt?: string | null
          tipo_carga?: string | null
          uf_destino?: string | null
          updated_at?: string
          valor: number
        }
        Update: {
          cargas_previstas?: number
          cidade_destino?: string | null
          cotacao_id?: string
          created_at?: string
          custo_financeiro?: number
          distancia_km?: number | null
          eixos?: number | null
          endereco_entrega?: string | null
          frete_motorista?: number | null
          ibge_destino?: string | null
          id?: string
          margem_pct?: number | null
          ordem?: number
          pedagio?: number | null
          piso_antt_referencia?: number | null
          tabela_antt?: string | null
          tipo_carga?: string | null
          uf_destino?: string | null
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "cotacao_destinos_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "cotacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cotacao_destinos_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["cotacao_id"]
          },
          {
            foreignKeyName: "cotacao_destinos_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "v_cotacao_saldo"
            referencedColumns: ["cotacao_id"]
          },
        ]
      }
      cotacoes: {
        Row: {
          eh_teste: boolean
          dados_antes_teste: Json | null
          agenciador_id: string | null
          aliquota_imposto_pct: number | null
          cancelada_em: string | null
          cancelada_motivo: string | null
          cargas_total: number | null
          checkbox_carga_indivisivel_manual: boolean
          checkbox_carga_perigosa_manual: boolean
          cidade_destino: string | null
          cidade_origem: string | null
          cliente_id: string | null
          condicao_prazo_id: string | null
          created_at: string
          custo_financeiro: number
          custos_adicionais_total: number
          distancia_km: number | null
          eixos: number | null
          endereco_destino: string | null
          faixa_risco_seguro: string | null
          flag_peso_acima_limiar: boolean
          flag_valor_acima_teto_seguro: boolean
          forma_recebimento: string | null
          giro_aporte: number | null
          giro_dias_transito: number | null
          giro_proposta_id: string | null
          giro_repassar: boolean
          giro_repasse_pct: number
          giro_taxa_efetiva: number | null
          ibge_destino: string | null
          ibge_origem: string | null
          id: string
          lucro_pct: number | null
          lucro_rbr: number | null
          margem_ajustada: number | null
          motivo_perda: string | null
          motivo_perda_detalhe: string | null
          natureza_operacao: string | null
          ncms_produtos: string[] | null
          nf_chave_acesso: string | null
          nf_data_emissao: string | null
          nf_destinatario_cnpj: string | null
          nf_destinatario_endereco: Json | null
          nf_destinatario_ie: string | null
          nf_destinatario_razao_social: string | null
          nf_numero: string | null
          nf_produto_predominante: string | null
          nf_quantidade_volumes: number | null
          nf_remetente_cnpj: string | null
          nf_remetente_endereco: Json | null
          nf_remetente_ie: string | null
          nf_remetente_razao_social: string | null
          nf_serie: string | null
          observacoes: string | null
          origem: string
          origem_cep: string | null
          origem_endereco: string | null
          pedagio: number | null
          pedagio_pracas: Json | null
          pedagio_origem: string | null
          pedagio_ida: number | null
          pedagio_volta: number | null
          incluir_volta: boolean
          pedagio_ambiente: string | null
          rota_descricao: string | null
          pedagio_consultado_em: string | null
          perdida_em: string | null
          peso_bruto_kg: number | null
          piso_antt_calculado: number | null
          pontos_coleta_adicionais: string | null
          prazo_entrega: string | null
          prazo_personalizado: Json | null
          prazo_recebimento: string | null
          preco_modo: string
          projeto_id: string | null
          qtd_veiculos: number
          status: Database["public"]["Enums"]["status_cotacao"]
          tabela_antt: string | null
          taxa_seguro_tag_pct: number | null
          tipo_carga: string | null
          tipo_cotacao: string
          tomador_papel: string | null
          uf_destino: string | null
          uf_origem: string | null
          updated_at: string
          validade_dias: number
          valor_frete_motorista: number | null
          valor_imposto: number | null
          valor_nf: number | null
          valor_seguro_tag: number | null
          valor_total: number | null
          valor_total_motorista: number | null
          xml_danfe_url: string | null
        }
        Insert: {
          eh_teste?: boolean
          dados_antes_teste?: Json | null
          agenciador_id?: string | null
          aliquota_imposto_pct?: number | null
          cancelada_em?: string | null
          cancelada_motivo?: string | null
          cargas_total?: number | null
          checkbox_carga_indivisivel_manual?: boolean
          checkbox_carga_perigosa_manual?: boolean
          cidade_destino?: string | null
          cidade_origem?: string | null
          cliente_id?: string | null
          condicao_prazo_id?: string | null
          created_at?: string
          custo_financeiro?: number
          custos_adicionais_total?: number
          distancia_km?: number | null
          eixos?: number | null
          endereco_destino?: string | null
          faixa_risco_seguro?: string | null
          flag_peso_acima_limiar?: boolean
          flag_valor_acima_teto_seguro?: boolean
          forma_recebimento?: string | null
          giro_aporte?: number | null
          giro_dias_transito?: number | null
          giro_proposta_id?: string | null
          giro_repassar?: boolean
          giro_repasse_pct?: number
          giro_taxa_efetiva?: number | null
          ibge_destino?: string | null
          ibge_origem?: string | null
          id?: string
          lucro_pct?: number | null
          lucro_rbr?: number | null
          margem_ajustada?: number | null
          motivo_perda?: string | null
          motivo_perda_detalhe?: string | null
          natureza_operacao?: string | null
          ncms_produtos?: string[] | null
          nf_chave_acesso?: string | null
          nf_data_emissao?: string | null
          nf_destinatario_cnpj?: string | null
          nf_destinatario_endereco?: Json | null
          nf_destinatario_ie?: string | null
          nf_destinatario_razao_social?: string | null
          nf_numero?: string | null
          nf_produto_predominante?: string | null
          nf_quantidade_volumes?: number | null
          nf_remetente_cnpj?: string | null
          nf_remetente_endereco?: Json | null
          nf_remetente_ie?: string | null
          nf_remetente_razao_social?: string | null
          nf_serie?: string | null
          observacoes?: string | null
          origem?: string
          origem_cep?: string | null
          origem_endereco?: string | null
          pedagio?: number | null
          pedagio_pracas?: Json | null
          pedagio_origem?: string | null
          pedagio_ida?: number | null
          pedagio_volta?: number | null
          incluir_volta?: boolean
          pedagio_ambiente?: string | null
          rota_descricao?: string | null
          pedagio_consultado_em?: string | null
          perdida_em?: string | null
          peso_bruto_kg?: number | null
          piso_antt_calculado?: number | null
          pontos_coleta_adicionais?: string | null
          prazo_entrega?: string | null
          prazo_personalizado?: Json | null
          prazo_recebimento?: string | null
          preco_modo?: string
          projeto_id?: string | null
          qtd_veiculos?: number
          status?: Database["public"]["Enums"]["status_cotacao"]
          tabela_antt?: string | null
          taxa_seguro_tag_pct?: number | null
          tipo_carga?: string | null
          tipo_cotacao?: string
          tomador_papel?: string | null
          uf_destino?: string | null
          uf_origem?: string | null
          updated_at?: string
          validade_dias?: number
          valor_frete_motorista?: number | null
          valor_imposto?: number | null
          valor_nf?: number | null
          valor_seguro_tag?: number | null
          valor_total?: number | null
          valor_total_motorista?: number | null
          xml_danfe_url?: string | null
        }
        Update: {
          eh_teste?: boolean
          dados_antes_teste?: Json | null
          agenciador_id?: string | null
          aliquota_imposto_pct?: number | null
          cancelada_em?: string | null
          cancelada_motivo?: string | null
          cargas_total?: number | null
          checkbox_carga_indivisivel_manual?: boolean
          checkbox_carga_perigosa_manual?: boolean
          cidade_destino?: string | null
          cidade_origem?: string | null
          cliente_id?: string | null
          condicao_prazo_id?: string | null
          created_at?: string
          custo_financeiro?: number
          custos_adicionais_total?: number
          distancia_km?: number | null
          eixos?: number | null
          endereco_destino?: string | null
          faixa_risco_seguro?: string | null
          flag_peso_acima_limiar?: boolean
          flag_valor_acima_teto_seguro?: boolean
          forma_recebimento?: string | null
          giro_aporte?: number | null
          giro_dias_transito?: number | null
          giro_proposta_id?: string | null
          giro_repassar?: boolean
          giro_repasse_pct?: number
          giro_taxa_efetiva?: number | null
          ibge_destino?: string | null
          ibge_origem?: string | null
          id?: string
          lucro_pct?: number | null
          lucro_rbr?: number | null
          margem_ajustada?: number | null
          motivo_perda?: string | null
          motivo_perda_detalhe?: string | null
          natureza_operacao?: string | null
          ncms_produtos?: string[] | null
          nf_chave_acesso?: string | null
          nf_data_emissao?: string | null
          nf_destinatario_cnpj?: string | null
          nf_destinatario_endereco?: Json | null
          nf_destinatario_ie?: string | null
          nf_destinatario_razao_social?: string | null
          nf_numero?: string | null
          nf_produto_predominante?: string | null
          nf_quantidade_volumes?: number | null
          nf_remetente_cnpj?: string | null
          nf_remetente_endereco?: Json | null
          nf_remetente_ie?: string | null
          nf_remetente_razao_social?: string | null
          nf_serie?: string | null
          observacoes?: string | null
          origem?: string
          origem_cep?: string | null
          origem_endereco?: string | null
          pedagio?: number | null
          pedagio_pracas?: Json | null
          pedagio_origem?: string | null
          pedagio_ida?: number | null
          pedagio_volta?: number | null
          incluir_volta?: boolean
          pedagio_ambiente?: string | null
          rota_descricao?: string | null
          pedagio_consultado_em?: string | null
          perdida_em?: string | null
          peso_bruto_kg?: number | null
          piso_antt_calculado?: number | null
          pontos_coleta_adicionais?: string | null
          prazo_entrega?: string | null
          prazo_personalizado?: Json | null
          prazo_recebimento?: string | null
          preco_modo?: string
          projeto_id?: string | null
          qtd_veiculos?: number
          status?: Database["public"]["Enums"]["status_cotacao"]
          tabela_antt?: string | null
          taxa_seguro_tag_pct?: number | null
          tipo_carga?: string | null
          tipo_cotacao?: string
          tomador_papel?: string | null
          uf_destino?: string | null
          uf_origem?: string | null
          updated_at?: string
          validade_dias?: number
          valor_frete_motorista?: number | null
          valor_imposto?: number | null
          valor_nf?: number | null
          valor_seguro_tag?: number | null
          valor_total?: number | null
          valor_total_motorista?: number | null
          xml_danfe_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cotacoes_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cotacoes_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "cotacoes_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "cotacoes_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cotacoes_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "v_protesto_cliente"
            referencedColumns: ["cliente_id"]
          },
          {
            foreignKeyName: "cotacoes_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "v_qualidade_cliente"
            referencedColumns: ["cliente_id"]
          },
          {
            foreignKeyName: "cotacoes_condicao_prazo_id_fkey"
            columns: ["condicao_prazo_id"]
            isOneToOne: false
            referencedRelation: "condicoes_prazo"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cotacoes_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
        ]
      }
      declaracoes_carga: {
        Row: {
          agenciador_id: string
          contato_entrega_nome: string
          contato_entrega_telefone: string
          cotacao_id: string
          created_at: string
          declaracoes: Json
          embarcador_documento: string
          embarcador_nome: string
          endereco_coleta: string
          endereco_entrega: string
          hash_texto: string
          id: string
          ip: string | null
          mercadoria: string
          nf_chave: string
          nf_numero: string
          operacao_id: string | null
          quantidade: string
          texto_declarado: string
          user_agent: string | null
          valor: number
          versao_contrato: number | null
        }
        Insert: {
          agenciador_id: string
          contato_entrega_nome: string
          contato_entrega_telefone: string
          cotacao_id: string
          created_at?: string
          declaracoes: Json
          embarcador_documento: string
          embarcador_nome: string
          endereco_coleta: string
          endereco_entrega: string
          hash_texto: string
          id?: string
          ip?: string | null
          mercadoria: string
          nf_chave: string
          nf_numero: string
          operacao_id?: string | null
          quantidade: string
          texto_declarado: string
          user_agent?: string | null
          valor: number
          versao_contrato?: number | null
        }
        Update: {
          agenciador_id?: string
          contato_entrega_nome?: string
          contato_entrega_telefone?: string
          cotacao_id?: string
          created_at?: string
          declaracoes?: Json
          embarcador_documento?: string
          embarcador_nome?: string
          endereco_coleta?: string
          endereco_entrega?: string
          hash_texto?: string
          id?: string
          ip?: string | null
          mercadoria?: string
          nf_chave?: string
          nf_numero?: string
          operacao_id?: string | null
          quantidade?: string
          texto_declarado?: string
          user_agent?: string | null
          valor?: number
          versao_contrato?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "declaracoes_carga_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "declaracoes_carga_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "declaracoes_carga_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "declaracoes_carga_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "cotacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "declaracoes_carga_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["cotacao_id"]
          },
          {
            foreignKeyName: "declaracoes_carga_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "v_cotacao_saldo"
            referencedColumns: ["cotacao_id"]
          },
          {
            foreignKeyName: "declaracoes_carga_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "declaracoes_carga_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "declaracoes_carga_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
        ]
      }
      documentacao_operacao: {
        Row: {
          aceite_manual_motivo: string | null
          ambiente: string | null
          arquivo_enviado_em: string | null
          arquivo_nome: string | null
          arquivo_path: string | null
          atualizado_em: string | null
          chave_acesso: string | null
          conferencia_resultado: Json | null
          conferencia_status: string
          conferido_em: string | null
          conferido_por: string | null
          created_at: string
          dispensa_motivo: string | null
          disponivel_para_agenciador: boolean
          emitido_em: string | null
          encerrado_em: string | null
          encerramento_erro: string | null
          encerramento_origem: string | null
          exigido: boolean
          id: string
          mensagem_erro: string | null
          motivo_exigencia: string | null
          numero_documento: string | null
          operacao_id: string
          payload_enviado: Json | null
          payload_resposta: Json | null
          piso_antt_ok: boolean | null
          provedor: string | null
          referencia: string | null
          rntrc_referenciado: string | null
          status: Database["public"]["Enums"]["status_documento_fiscal"]
          tipo: Database["public"]["Enums"]["tipo_documento_fiscal"]
          url_pdf: string | null
          url_xml: string | null
        }
        Insert: {
          aceite_manual_motivo?: string | null
          ambiente?: string | null
          arquivo_enviado_em?: string | null
          arquivo_nome?: string | null
          arquivo_path?: string | null
          atualizado_em?: string | null
          chave_acesso?: string | null
          conferencia_resultado?: Json | null
          conferencia_status?: string
          conferido_em?: string | null
          conferido_por?: string | null
          created_at?: string
          dispensa_motivo?: string | null
          disponivel_para_agenciador?: boolean
          emitido_em?: string | null
          encerrado_em?: string | null
          encerramento_erro?: string | null
          encerramento_origem?: string | null
          exigido?: boolean
          id?: string
          mensagem_erro?: string | null
          motivo_exigencia?: string | null
          numero_documento?: string | null
          operacao_id: string
          payload_enviado?: Json | null
          payload_resposta?: Json | null
          piso_antt_ok?: boolean | null
          provedor?: string | null
          referencia?: string | null
          rntrc_referenciado?: string | null
          status?: Database["public"]["Enums"]["status_documento_fiscal"]
          tipo: Database["public"]["Enums"]["tipo_documento_fiscal"]
          url_pdf?: string | null
          url_xml?: string | null
        }
        Update: {
          aceite_manual_motivo?: string | null
          ambiente?: string | null
          arquivo_enviado_em?: string | null
          arquivo_nome?: string | null
          arquivo_path?: string | null
          atualizado_em?: string | null
          chave_acesso?: string | null
          conferencia_resultado?: Json | null
          conferencia_status?: string
          conferido_em?: string | null
          conferido_por?: string | null
          created_at?: string
          dispensa_motivo?: string | null
          disponivel_para_agenciador?: boolean
          emitido_em?: string | null
          encerrado_em?: string | null
          encerramento_erro?: string | null
          encerramento_origem?: string | null
          exigido?: boolean
          id?: string
          mensagem_erro?: string | null
          motivo_exigencia?: string | null
          numero_documento?: string | null
          operacao_id?: string
          payload_enviado?: Json | null
          payload_resposta?: Json | null
          piso_antt_ok?: boolean | null
          provedor?: string | null
          referencia?: string | null
          rntrc_referenciado?: string | null
          status?: Database["public"]["Enums"]["status_documento_fiscal"]
          tipo?: Database["public"]["Enums"]["tipo_documento_fiscal"]
          url_pdf?: string | null
          url_xml?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documentacao_operacao_conferido_por_fkey"
            columns: ["conferido_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentacao_operacao_conferido_por_fkey"
            columns: ["conferido_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "documentacao_operacao_conferido_por_fkey"
            columns: ["conferido_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "documentacao_operacao_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentacao_operacao_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "documentacao_operacao_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
        ]
      }
      documento_extracoes: {
        Row: {
          campos: Json
          criado_em: string
          path: string
          tipo: string
        }
        Insert: {
          campos: Json
          criado_em?: string
          path: string
          tipo: string
        }
        Update: {
          campos?: Json
          criado_em?: string
          path?: string
          tipo?: string
        }
        Relationships: []
      }
      documentos_financeiros: {
        Row: {
          arquivo_mime: string | null
          arquivo_nome: string | null
          arquivo_path: string | null
          categoria_id: string | null
          chave_acesso: string | null
          cliente_id: string | null
          created_at: string
          criado_por: string | null
          data_emissao: string | null
          data_vencimento: string | null
          descricao: string | null
          destinatario_documento: string | null
          destinatario_nome: string | null
          direcao: string
          emitente_documento: string | null
          emitente_nome: string | null
          erro_ia: string | null
          extraido: Json | null
          fornecedor_id: string | null
          id: string
          linha_digitavel: string | null
          numero: string | null
          operacao_id: string | null
          pessoa_id: string | null
          pix_copia_cola: string | null
          revisado: boolean
          revisado_em: string | null
          revisado_por: string | null
          serie: string | null
          status_ia: string
          sugestao: Json | null
          tipo: string
          updated_at: string
          valor: number | null
        }
        Insert: {
          arquivo_mime?: string | null
          arquivo_nome?: string | null
          arquivo_path?: string | null
          categoria_id?: string | null
          chave_acesso?: string | null
          cliente_id?: string | null
          created_at?: string
          criado_por?: string | null
          data_emissao?: string | null
          data_vencimento?: string | null
          descricao?: string | null
          destinatario_documento?: string | null
          destinatario_nome?: string | null
          direcao?: string
          emitente_documento?: string | null
          emitente_nome?: string | null
          erro_ia?: string | null
          extraido?: Json | null
          fornecedor_id?: string | null
          id?: string
          linha_digitavel?: string | null
          numero?: string | null
          operacao_id?: string | null
          pessoa_id?: string | null
          pix_copia_cola?: string | null
          revisado?: boolean
          revisado_em?: string | null
          revisado_por?: string | null
          serie?: string | null
          status_ia?: string
          sugestao?: Json | null
          tipo?: string
          updated_at?: string
          valor?: number | null
        }
        Update: {
          arquivo_mime?: string | null
          arquivo_nome?: string | null
          arquivo_path?: string | null
          categoria_id?: string | null
          chave_acesso?: string | null
          cliente_id?: string | null
          created_at?: string
          criado_por?: string | null
          data_emissao?: string | null
          data_vencimento?: string | null
          descricao?: string | null
          destinatario_documento?: string | null
          destinatario_nome?: string | null
          direcao?: string
          emitente_documento?: string | null
          emitente_nome?: string | null
          erro_ia?: string | null
          extraido?: Json | null
          fornecedor_id?: string | null
          id?: string
          linha_digitavel?: string | null
          numero?: string | null
          operacao_id?: string | null
          pessoa_id?: string | null
          pix_copia_cola?: string | null
          revisado?: boolean
          revisado_em?: string | null
          revisado_por?: string | null
          serie?: string | null
          status_ia?: string
          sugestao?: Json | null
          tipo?: string
          updated_at?: string
          valor?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "documentos_financeiros_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias_financeiras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_financeiros_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_financeiros_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "v_protesto_cliente"
            referencedColumns: ["cliente_id"]
          },
          {
            foreignKeyName: "documentos_financeiros_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "v_qualidade_cliente"
            referencedColumns: ["cliente_id"]
          },
          {
            foreignKeyName: "documentos_financeiros_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_financeiros_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "documentos_financeiros_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "documentos_financeiros_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_financeiros_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_financeiros_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "documentos_financeiros_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "documentos_financeiros_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_financeiros_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "documentos_financeiros_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "documentos_financeiros_revisado_por_fkey"
            columns: ["revisado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_financeiros_revisado_por_fkey"
            columns: ["revisado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "documentos_financeiros_revisado_por_fkey"
            columns: ["revisado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      documentos_pessoais_imagens: {
        Row: {
          arquivo_url: string | null
          campos_extraidos: Json | null
          created_at: string
          extraido_em: string | null
          id: string
          inativado_em: string | null
          motivo_inativacao: string | null
          pessoa_id: string | null
          status: Database["public"]["Enums"]["status_ciclo_vida"]
          tipo: string
          veiculo_id: string | null
        }
        Insert: {
          arquivo_url?: string | null
          campos_extraidos?: Json | null
          created_at?: string
          extraido_em?: string | null
          id?: string
          inativado_em?: string | null
          motivo_inativacao?: string | null
          pessoa_id?: string | null
          status?: Database["public"]["Enums"]["status_ciclo_vida"]
          tipo: string
          veiculo_id?: string | null
        }
        Update: {
          arquivo_url?: string | null
          campos_extraidos?: Json | null
          created_at?: string
          extraido_em?: string | null
          id?: string
          inativado_em?: string | null
          motivo_inativacao?: string | null
          pessoa_id?: string | null
          status?: Database["public"]["Enums"]["status_ciclo_vida"]
          tipo?: string
          veiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documentos_pessoais_imagens_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documentos_pessoais_imagens_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "documentos_pessoais_imagens_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "documentos_pessoais_imagens_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["veiculo_id"]
          },
          {
            foreignKeyName: "documentos_pessoais_imagens_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: false
            referencedRelation: "veiculos"
            referencedColumns: ["id"]
          },
        ]
      }
      duplas_checagens_pagamento: {
        Row: {
          aprovado_em: string | null
          aprovador_1: string | null
          aprovador_2: string | null
          created_at: string
          gatilho: string
          id: string
          pagamento_id: string
        }
        Insert: {
          aprovado_em?: string | null
          aprovador_1?: string | null
          aprovador_2?: string | null
          created_at?: string
          gatilho: string
          id?: string
          pagamento_id: string
        }
        Update: {
          aprovado_em?: string | null
          aprovador_1?: string | null
          aprovador_2?: string | null
          created_at?: string
          gatilho?: string
          id?: string
          pagamento_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "duplas_checagens_pagamento_aprovador_1_fkey"
            columns: ["aprovador_1"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_checagens_pagamento_aprovador_1_fkey"
            columns: ["aprovador_1"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "duplas_checagens_pagamento_aprovador_1_fkey"
            columns: ["aprovador_1"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "duplas_checagens_pagamento_aprovador_2_fkey"
            columns: ["aprovador_2"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duplas_checagens_pagamento_aprovador_2_fkey"
            columns: ["aprovador_2"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "duplas_checagens_pagamento_aprovador_2_fkey"
            columns: ["aprovador_2"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "duplas_checagens_pagamento_pagamento_id_fkey"
            columns: ["pagamento_id"]
            isOneToOne: false
            referencedRelation: "pagamentos_motorista"
            referencedColumns: ["id"]
          },
        ]
      }
      envios_whatsapp: {
        Row: {
          contato_id: string
          enviado_em: string
          enviado_por: string | null
          id: string
          mensagem_id: string
          texto_final: string
        }
        Insert: {
          contato_id: string
          enviado_em?: string
          enviado_por?: string | null
          id?: string
          mensagem_id: string
          texto_final: string
        }
        Update: {
          contato_id?: string
          enviado_em?: string
          enviado_por?: string | null
          id?: string
          mensagem_id?: string
          texto_final?: string
        }
        Relationships: [
          {
            foreignKeyName: "envios_whatsapp_contato_id_fkey"
            columns: ["contato_id"]
            isOneToOne: false
            referencedRelation: "contatos_motoristas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "envios_whatsapp_enviado_por_fkey"
            columns: ["enviado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "envios_whatsapp_enviado_por_fkey"
            columns: ["enviado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "envios_whatsapp_enviado_por_fkey"
            columns: ["enviado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "envios_whatsapp_mensagem_id_fkey"
            columns: ["mensagem_id"]
            isOneToOne: false
            referencedRelation: "mensagens_disparo"
            referencedColumns: ["id"]
          },
        ]
      }
      eventos_fiscais_operacao: {
        Row: {
          ator_id: string | null
          created_at: string
          evento: string
          id: string
          mensagem: string | null
          operacao_id: string
          origem: string
          requisicao: Json | null
          resposta: Json | null
          sucesso: boolean
          tipo_documento: string
        }
        Insert: {
          ator_id?: string | null
          created_at?: string
          evento: string
          id?: string
          mensagem?: string | null
          operacao_id: string
          origem: string
          requisicao?: Json | null
          resposta?: Json | null
          sucesso: boolean
          tipo_documento: string
        }
        Update: {
          ator_id?: string | null
          created_at?: string
          evento?: string
          id?: string
          mensagem?: string | null
          operacao_id?: string
          origem?: string
          requisicao?: Json | null
          resposta?: Json | null
          sucesso?: boolean
          tipo_documento?: string
        }
        Relationships: [
          {
            foreignKeyName: "eventos_fiscais_operacao_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "eventos_fiscais_operacao_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "eventos_fiscais_operacao_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
        ]
      }
      extrato_itens: {
        Row: {
          baixa_id: string | null
          conta_bancaria_id: string
          created_at: string
          data: string
          descricao: string
          documento_ref: string | null
          extrato_id: string
          hash: string
          id: string
          ignorado_motivo: string | null
          status: string
          sugestao: Json | null
          transferencia_id: string | null
          valor: number
        }
        Insert: {
          baixa_id?: string | null
          conta_bancaria_id: string
          created_at?: string
          data: string
          descricao: string
          documento_ref?: string | null
          extrato_id: string
          hash: string
          id?: string
          ignorado_motivo?: string | null
          status?: string
          sugestao?: Json | null
          transferencia_id?: string | null
          valor: number
        }
        Update: {
          baixa_id?: string | null
          conta_bancaria_id?: string
          created_at?: string
          data?: string
          descricao?: string
          documento_ref?: string | null
          extrato_id?: string
          hash?: string
          id?: string
          ignorado_motivo?: string | null
          status?: string
          sugestao?: Json | null
          transferencia_id?: string | null
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "extrato_itens_baixa_id_fkey"
            columns: ["baixa_id"]
            isOneToOne: false
            referencedRelation: "baixas_financeiras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extrato_itens_conta_bancaria_id_fkey"
            columns: ["conta_bancaria_id"]
            isOneToOne: false
            referencedRelation: "contas_bancarias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extrato_itens_conta_bancaria_id_fkey"
            columns: ["conta_bancaria_id"]
            isOneToOne: false
            referencedRelation: "v_saldos_contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extrato_itens_extrato_id_fkey"
            columns: ["extrato_id"]
            isOneToOne: false
            referencedRelation: "extratos_bancarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extrato_itens_transferencia_id_fkey"
            columns: ["transferencia_id"]
            isOneToOne: false
            referencedRelation: "transferencias_contas"
            referencedColumns: ["id"]
          },
        ]
      }
      extratos_bancarios: {
        Row: {
          arquivo_nome: string | null
          conta_bancaria_id: string
          created_at: string
          formato: string | null
          id: string
          importado_por: string | null
          periodo_fim: string | null
          periodo_inicio: string | null
          qtd_itens: number
          saldo_final: number | null
        }
        Insert: {
          arquivo_nome?: string | null
          conta_bancaria_id: string
          created_at?: string
          formato?: string | null
          id?: string
          importado_por?: string | null
          periodo_fim?: string | null
          periodo_inicio?: string | null
          qtd_itens?: number
          saldo_final?: number | null
        }
        Update: {
          arquivo_nome?: string | null
          conta_bancaria_id?: string
          created_at?: string
          formato?: string | null
          id?: string
          importado_por?: string | null
          periodo_fim?: string | null
          periodo_inicio?: string | null
          qtd_itens?: number
          saldo_final?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "extratos_bancarios_conta_bancaria_id_fkey"
            columns: ["conta_bancaria_id"]
            isOneToOne: false
            referencedRelation: "contas_bancarias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extratos_bancarios_conta_bancaria_id_fkey"
            columns: ["conta_bancaria_id"]
            isOneToOne: false
            referencedRelation: "v_saldos_contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extratos_bancarios_importado_por_fkey"
            columns: ["importado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "extratos_bancarios_importado_por_fkey"
            columns: ["importado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "extratos_bancarios_importado_por_fkey"
            columns: ["importado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      faturas: {
        Row: {
          atraso_confirmacao_obs: string | null
          atraso_confirmado_banco: boolean
          boleto_documento_id: string | null
          boleto_emitido_em: string | null
          cancelada_motivo: string | null
          cliente_id: string
          cotacao_id: string | null
          created_at: string
          criado_por: string | null
          data_emissao: string
          data_pagamento: string | null
          data_vencimento: string
          enviada_em: string | null
          forma_cobranca: string
          id: string
          linha_digitavel: string | null
          numero: number | null
          observacoes: string | null
          operacao_id: string | null
          pix_copia_cola: string | null
          pix_txid: string | null
          status: Database["public"]["Enums"]["status_fatura"]
          updated_at: string
          valor_total: number
          vencimento_ajuste: string | null
          vencimento_original: string | null
        }
        Insert: {
          atraso_confirmacao_obs?: string | null
          atraso_confirmado_banco?: boolean
          boleto_documento_id?: string | null
          boleto_emitido_em?: string | null
          cancelada_motivo?: string | null
          cliente_id: string
          cotacao_id?: string | null
          created_at?: string
          criado_por?: string | null
          data_emissao?: string
          data_pagamento?: string | null
          data_vencimento: string
          enviada_em?: string | null
          forma_cobranca?: string
          id?: string
          linha_digitavel?: string | null
          numero?: number | null
          observacoes?: string | null
          operacao_id?: string | null
          pix_copia_cola?: string | null
          pix_txid?: string | null
          status?: Database["public"]["Enums"]["status_fatura"]
          updated_at?: string
          valor_total: number
          vencimento_ajuste?: string | null
          vencimento_original?: string | null
        }
        Update: {
          atraso_confirmacao_obs?: string | null
          atraso_confirmado_banco?: boolean
          boleto_documento_id?: string | null
          boleto_emitido_em?: string | null
          cancelada_motivo?: string | null
          cliente_id?: string
          cotacao_id?: string | null
          created_at?: string
          criado_por?: string | null
          data_emissao?: string
          data_pagamento?: string | null
          data_vencimento?: string
          enviada_em?: string | null
          forma_cobranca?: string
          id?: string
          linha_digitavel?: string | null
          numero?: number | null
          observacoes?: string | null
          operacao_id?: string | null
          pix_copia_cola?: string | null
          pix_txid?: string | null
          status?: Database["public"]["Enums"]["status_fatura"]
          updated_at?: string
          valor_total?: number
          vencimento_ajuste?: string | null
          vencimento_original?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "faturas_boleto_documento_id_fkey"
            columns: ["boleto_documento_id"]
            isOneToOne: false
            referencedRelation: "documentos_financeiros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faturas_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faturas_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "v_protesto_cliente"
            referencedColumns: ["cliente_id"]
          },
          {
            foreignKeyName: "faturas_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "v_qualidade_cliente"
            referencedColumns: ["cliente_id"]
          },
          {
            foreignKeyName: "faturas_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "cotacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faturas_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["cotacao_id"]
          },
          {
            foreignKeyName: "faturas_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "v_cotacao_saldo"
            referencedColumns: ["cotacao_id"]
          },
          {
            foreignKeyName: "faturas_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faturas_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "faturas_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "faturas_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faturas_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "faturas_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
        ]
      }
      faturas_assinatura: {
        Row: {
          competencia: string
          created_at: string
          data_pagamento: string | null
          data_vencimento: string | null
          id: string
          motorista_titular_id: string
          status: Database["public"]["Enums"]["status_fatura"]
          valor_total: number
        }
        Insert: {
          competencia: string
          created_at?: string
          data_pagamento?: string | null
          data_vencimento?: string | null
          id?: string
          motorista_titular_id: string
          status?: Database["public"]["Enums"]["status_fatura"]
          valor_total: number
        }
        Update: {
          competencia?: string
          created_at?: string
          data_pagamento?: string | null
          data_vencimento?: string | null
          id?: string
          motorista_titular_id?: string
          status?: Database["public"]["Enums"]["status_fatura"]
          valor_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "faturas_assinatura_motorista_titular_id_fkey"
            columns: ["motorista_titular_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faturas_assinatura_motorista_titular_id_fkey"
            columns: ["motorista_titular_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "faturas_assinatura_motorista_titular_id_fkey"
            columns: ["motorista_titular_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      faturas_assinatura_itens: {
        Row: {
          assinatura_motorista_id: string
          fatura_assinatura_id: string
          id: string
          valor_no_ciclo: number
        }
        Insert: {
          assinatura_motorista_id: string
          fatura_assinatura_id: string
          id?: string
          valor_no_ciclo: number
        }
        Update: {
          assinatura_motorista_id?: string
          fatura_assinatura_id?: string
          id?: string
          valor_no_ciclo?: number
        }
        Relationships: [
          {
            foreignKeyName: "faturas_assinatura_itens_assinatura_motorista_id_fkey"
            columns: ["assinatura_motorista_id"]
            isOneToOne: false
            referencedRelation: "assinaturas_motorista"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faturas_assinatura_itens_fatura_assinatura_id_fkey"
            columns: ["fatura_assinatura_id"]
            isOneToOne: false
            referencedRelation: "faturas_assinatura"
            referencedColumns: ["id"]
          },
        ]
      }
      feriados: {
        Row: {
          data: string
          escopo: string
          fonte: string | null
          municipio_ibge: string | null
          nome: string
          uf: string | null
        }
        Insert: {
          data: string
          escopo?: string
          fonte?: string | null
          municipio_ibge?: string | null
          nome: string
          uf?: string | null
        }
        Update: {
          data?: string
          escopo?: string
          fonte?: string | null
          municipio_ibge?: string | null
          nome?: string
          uf?: string | null
        }
        Relationships: []
      }
      fornecedores: {
        Row: {
          banco_agencia: string | null
          banco_codigo: string | null
          banco_conta: string | null
          banco_tipo_conta: string | null
          categoria_id: string | null
          celular: string | null
          cnpj: string | null
          condicao_prazo_id: string | null
          cpf: string | null
          created_at: string
          dados_bancarios_alterados_em: string | null
          email: string | null
          id: string
          inscricao_estadual: string | null
          nome: string | null
          pix: string | null
          razao_social: string | null
          status: Database["public"]["Enums"]["status_ciclo_vida"]
          tipo_pessoa_doc: Database["public"]["Enums"]["tipo_pessoa_doc"]
          tipo_servico_fornecido: string | null
          updated_at: string
        }
        Insert: {
          banco_agencia?: string | null
          banco_codigo?: string | null
          banco_conta?: string | null
          banco_tipo_conta?: string | null
          categoria_id?: string | null
          celular?: string | null
          cnpj?: string | null
          condicao_prazo_id?: string | null
          cpf?: string | null
          created_at?: string
          dados_bancarios_alterados_em?: string | null
          email?: string | null
          id?: string
          inscricao_estadual?: string | null
          nome?: string | null
          pix?: string | null
          razao_social?: string | null
          status?: Database["public"]["Enums"]["status_ciclo_vida"]
          tipo_pessoa_doc?: Database["public"]["Enums"]["tipo_pessoa_doc"]
          tipo_servico_fornecido?: string | null
          updated_at?: string
        }
        Update: {
          banco_agencia?: string | null
          banco_codigo?: string | null
          banco_conta?: string | null
          banco_tipo_conta?: string | null
          categoria_id?: string | null
          celular?: string | null
          cnpj?: string | null
          condicao_prazo_id?: string | null
          cpf?: string | null
          created_at?: string
          dados_bancarios_alterados_em?: string | null
          email?: string | null
          id?: string
          inscricao_estadual?: string | null
          nome?: string | null
          pix?: string | null
          razao_social?: string | null
          status?: Database["public"]["Enums"]["status_ciclo_vida"]
          tipo_pessoa_doc?: Database["public"]["Enums"]["tipo_pessoa_doc"]
          tipo_servico_fornecido?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fornecedores_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias_financeiras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fornecedores_condicao_prazo_id_fkey"
            columns: ["condicao_prazo_id"]
            isOneToOne: false
            referencedRelation: "condicoes_prazo"
            referencedColumns: ["id"]
          },
        ]
      }
      giro_aportes: {
        Row: {
          created_at: string
          credor: string
          darf_pago: boolean
          darf_vencimento: string | null
          data_aporte: string
          data_devolucao: string | null
          id: string
          ir_retido: number | null
          juros_liquidos: number | null
          observacoes: string | null
          operacao_id: string | null
          status: string
          updated_at: string
          valor: number
          valor_devolvido: number | null
        }
        Insert: {
          created_at?: string
          credor?: string
          darf_pago?: boolean
          darf_vencimento?: string | null
          data_aporte?: string
          data_devolucao?: string | null
          id?: string
          ir_retido?: number | null
          juros_liquidos?: number | null
          observacoes?: string | null
          operacao_id?: string | null
          status?: string
          updated_at?: string
          valor: number
          valor_devolvido?: number | null
        }
        Update: {
          created_at?: string
          credor?: string
          darf_pago?: boolean
          darf_vencimento?: string | null
          data_aporte?: string
          data_devolucao?: string | null
          id?: string
          ir_retido?: number | null
          juros_liquidos?: number | null
          observacoes?: string | null
          operacao_id?: string | null
          status?: string
          updated_at?: string
          valor?: number
          valor_devolvido?: number | null
        }
        Relationships: []
      }
      incidentes_carga: {
        Row: {
          agenciador_id: string | null
          descricao: string
          dossie_gerado_em: string | null
          dossie_gerado_por: string | null
          dossie_hash: string | null
          dossie_path: string | null
          embarcador_documento: string | null
          encerrado_em: string | null
          encerrado_por: string | null
          encerramento_motivo: string | null
          id: string
          operacao_id: string
          prestador_id: string | null
          registrado_em: string
          registrado_por: string | null
          status: string
        }
        Insert: {
          agenciador_id?: string | null
          descricao: string
          dossie_gerado_em?: string | null
          dossie_gerado_por?: string | null
          dossie_hash?: string | null
          dossie_path?: string | null
          embarcador_documento?: string | null
          encerrado_em?: string | null
          encerrado_por?: string | null
          encerramento_motivo?: string | null
          id?: string
          operacao_id: string
          prestador_id?: string | null
          registrado_em?: string
          registrado_por?: string | null
          status?: string
        }
        Update: {
          agenciador_id?: string | null
          descricao?: string
          dossie_gerado_em?: string | null
          dossie_gerado_por?: string | null
          dossie_hash?: string | null
          dossie_path?: string | null
          embarcador_documento?: string | null
          encerrado_em?: string | null
          encerrado_por?: string | null
          encerramento_motivo?: string | null
          id?: string
          operacao_id?: string
          prestador_id?: string | null
          registrado_em?: string
          registrado_por?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "incidentes_carga_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "incidentes_carga_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "incidentes_carga_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "incidentes_carga_dossie_gerado_por_fkey"
            columns: ["dossie_gerado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "incidentes_carga_dossie_gerado_por_fkey"
            columns: ["dossie_gerado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "incidentes_carga_dossie_gerado_por_fkey"
            columns: ["dossie_gerado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "incidentes_carga_encerrado_por_fkey"
            columns: ["encerrado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "incidentes_carga_encerrado_por_fkey"
            columns: ["encerrado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "incidentes_carga_encerrado_por_fkey"
            columns: ["encerrado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "incidentes_carga_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "incidentes_carga_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "incidentes_carga_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "incidentes_carga_prestador_id_fkey"
            columns: ["prestador_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "incidentes_carga_prestador_id_fkey"
            columns: ["prestador_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "incidentes_carga_prestador_id_fkey"
            columns: ["prestador_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "incidentes_carga_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "incidentes_carga_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "incidentes_carga_registrado_por_fkey"
            columns: ["registrado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      incidentes_seguranca: {
        Row: {
          created_at: string
          dados_afetados: string | null
          descricao: string
          detectado_em: string
          id: string
          notificado_anpd_em: string | null
          notificado_titulares_em: string | null
          pessoas_afetadas_qtd: number | null
          status: string
        }
        Insert: {
          created_at?: string
          dados_afetados?: string | null
          descricao: string
          detectado_em?: string
          id?: string
          notificado_anpd_em?: string | null
          notificado_titulares_em?: string | null
          pessoas_afetadas_qtd?: number | null
          status?: string
        }
        Update: {
          created_at?: string
          dados_afetados?: string | null
          descricao?: string
          detectado_em?: string
          id?: string
          notificado_anpd_em?: string | null
          notificado_titulares_em?: string | null
          pessoas_afetadas_qtd?: number | null
          status?: string
        }
        Relationships: []
      }
      indicacoes_motorista: {
        Row: {
          agenciador_id: string
          created_at: string
          id: string
          motivo_recusa: string | null
          motorista_id: string
          operacao_id: string
          resolvido_em: string | null
          resolvido_por: string | null
          status: string
          veiculo_id: string | null
        }
        Insert: {
          agenciador_id: string
          created_at?: string
          id?: string
          motivo_recusa?: string | null
          motorista_id: string
          operacao_id: string
          resolvido_em?: string | null
          resolvido_por?: string | null
          status?: string
          veiculo_id?: string | null
        }
        Update: {
          agenciador_id?: string
          created_at?: string
          id?: string
          motivo_recusa?: string | null
          motorista_id?: string
          operacao_id?: string
          resolvido_em?: string | null
          resolvido_por?: string | null
          status?: string
          veiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "indicacoes_motorista_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "indicacoes_motorista_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "indicacoes_motorista_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "indicacoes_motorista_motorista_id_fkey"
            columns: ["motorista_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "indicacoes_motorista_motorista_id_fkey"
            columns: ["motorista_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "indicacoes_motorista_motorista_id_fkey"
            columns: ["motorista_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "indicacoes_motorista_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "indicacoes_motorista_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "indicacoes_motorista_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "indicacoes_motorista_resolvido_por_fkey"
            columns: ["resolvido_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "indicacoes_motorista_resolvido_por_fkey"
            columns: ["resolvido_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "indicacoes_motorista_resolvido_por_fkey"
            columns: ["resolvido_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "indicacoes_motorista_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["veiculo_id"]
          },
          {
            foreignKeyName: "indicacoes_motorista_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: false
            referencedRelation: "veiculos"
            referencedColumns: ["id"]
          },
        ]
      }
      integracao_averbacao: {
        Row: {
          ativo: boolean
          atualizado_em: string
          caixa_postal: string | null
          codigo_atm: string | null
          criado_em: string
          id: string
          observacoes: string | null
          provedor: string
          senha_integracao_vault_secret_id: string | null
          usuario_integracao: string | null
          usuario_portal: string | null
        }
        Insert: {
          ativo?: boolean
          atualizado_em?: string
          caixa_postal?: string | null
          codigo_atm?: string | null
          criado_em?: string
          id?: string
          observacoes?: string | null
          provedor?: string
          senha_integracao_vault_secret_id?: string | null
          usuario_integracao?: string | null
          usuario_portal?: string | null
        }
        Update: {
          ativo?: boolean
          atualizado_em?: string
          caixa_postal?: string | null
          codigo_atm?: string | null
          criado_em?: string
          id?: string
          observacoes?: string | null
          provedor?: string
          senha_integracao_vault_secret_id?: string | null
          usuario_integracao?: string | null
          usuario_portal?: string | null
        }
        Relationships: []
      }
      interacoes: {
        Row: {
          id: string
          lead_id: string
          tipo: string
          direcao: string | null
          ocorreu_em: string
          conteudo: string | null
          autor_id: string | null
          criado_em: string
        }
        Insert: {
          id?: string
          lead_id: string
          tipo: string
          direcao?: string | null
          ocorreu_em?: string
          conteudo?: string | null
          autor_id?: string | null
          criado_em?: string
        }
        Update: {
          id?: string
          lead_id?: string
          tipo?: string
          direcao?: string | null
          ocorreu_em?: string
          conteudo?: string | null
          autor_id?: string | null
          criado_em?: string
        }
        Relationships: [
          {
            foreignKeyName: "interacoes_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      lancamento_documentos: {
        Row: {
          created_at: string
          documento_id: string
          lancamento_id: string
          papel: string
        }
        Insert: {
          created_at?: string
          documento_id: string
          lancamento_id: string
          papel?: string
        }
        Update: {
          created_at?: string
          documento_id?: string
          lancamento_id?: string
          papel?: string
        }
        Relationships: [
          {
            foreignKeyName: "lancamento_documentos_documento_id_fkey"
            columns: ["documento_id"]
            isOneToOne: false
            referencedRelation: "documentos_financeiros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamento_documentos_lancamento_id_fkey"
            columns: ["lancamento_id"]
            isOneToOne: false
            referencedRelation: "lancamentos_financeiros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamento_documentos_lancamento_id_fkey"
            columns: ["lancamento_id"]
            isOneToOne: false
            referencedRelation: "v_lancamentos"
            referencedColumns: ["id"]
          },
        ]
      }
      lancamentos_financeiros: {
        Row: {
          ajustado_manualmente: boolean
          cancelado_em: string | null
          cancelado_motivo: string | null
          categoria_id: string | null
          chave_pix_destino: string | null
          cliente_id: string | null
          competencia: string
          conta_bancaria_id: string | null
          contraparte_documento: string | null
          contraparte_nome: string | null
          cotacao_id: string | null
          created_at: string
          criado_por: string | null
          data_emissao: string
          data_pagamento: string | null
          data_vencimento: string
          data_vencimento_original: string | null
          desconto: number
          descricao: string
          fatura_id: string | null
          forma_pagamento: string | null
          fornecedor_id: string | null
          id: string
          juros_multa: number
          linha_digitavel: string | null
          numero_documento: string | null
          observacoes: string | null
          operacao_id: string | null
          origem: string
          origem_chave: string | null
          parcela_numero: number | null
          parcela_total: number | null
          pessoa_id: string | null
          pix_copia_cola: string | null
          recorrencia_id: string | null
          status: string
          tipo: string
          updated_at: string
          valor: number
          valor_pago: number
          vencimento_estimado: boolean
        }
        Insert: {
          ajustado_manualmente?: boolean
          cancelado_em?: string | null
          cancelado_motivo?: string | null
          categoria_id?: string | null
          chave_pix_destino?: string | null
          cliente_id?: string | null
          competencia?: string
          conta_bancaria_id?: string | null
          contraparte_documento?: string | null
          contraparte_nome?: string | null
          cotacao_id?: string | null
          created_at?: string
          criado_por?: string | null
          data_emissao?: string
          data_pagamento?: string | null
          data_vencimento: string
          data_vencimento_original?: string | null
          desconto?: number
          descricao: string
          fatura_id?: string | null
          forma_pagamento?: string | null
          fornecedor_id?: string | null
          id?: string
          juros_multa?: number
          linha_digitavel?: string | null
          numero_documento?: string | null
          observacoes?: string | null
          operacao_id?: string | null
          origem?: string
          origem_chave?: string | null
          parcela_numero?: number | null
          parcela_total?: number | null
          pessoa_id?: string | null
          pix_copia_cola?: string | null
          recorrencia_id?: string | null
          status?: string
          tipo: string
          updated_at?: string
          valor: number
          valor_pago?: number
          vencimento_estimado?: boolean
        }
        Update: {
          ajustado_manualmente?: boolean
          cancelado_em?: string | null
          cancelado_motivo?: string | null
          categoria_id?: string | null
          chave_pix_destino?: string | null
          cliente_id?: string | null
          competencia?: string
          conta_bancaria_id?: string | null
          contraparte_documento?: string | null
          contraparte_nome?: string | null
          cotacao_id?: string | null
          created_at?: string
          criado_por?: string | null
          data_emissao?: string
          data_pagamento?: string | null
          data_vencimento?: string
          data_vencimento_original?: string | null
          desconto?: number
          descricao?: string
          fatura_id?: string | null
          forma_pagamento?: string | null
          fornecedor_id?: string | null
          id?: string
          juros_multa?: number
          linha_digitavel?: string | null
          numero_documento?: string | null
          observacoes?: string | null
          operacao_id?: string | null
          origem?: string
          origem_chave?: string | null
          parcela_numero?: number | null
          parcela_total?: number | null
          pessoa_id?: string | null
          pix_copia_cola?: string | null
          recorrencia_id?: string | null
          status?: string
          tipo?: string
          updated_at?: string
          valor?: number
          valor_pago?: number
          vencimento_estimado?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "lanc_fin_recorrencia_fk"
            columns: ["recorrencia_id"]
            isOneToOne: false
            referencedRelation: "recorrencias_financeiras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias_financeiras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "v_protesto_cliente"
            referencedColumns: ["cliente_id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "v_qualidade_cliente"
            referencedColumns: ["cliente_id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_conta_bancaria_id_fkey"
            columns: ["conta_bancaria_id"]
            isOneToOne: false
            referencedRelation: "contas_bancarias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_conta_bancaria_id_fkey"
            columns: ["conta_bancaria_id"]
            isOneToOne: false
            referencedRelation: "v_saldos_contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "cotacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["cotacao_id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "v_cotacao_saldo"
            referencedColumns: ["cotacao_id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_fatura_id_fkey"
            columns: ["fatura_id"]
            isOneToOne: false
            referencedRelation: "faturas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_fatura_id_fkey"
            columns: ["fatura_id"]
            isOneToOne: false
            referencedRelation: "v_faturas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_fatura_id_fkey"
            columns: ["fatura_id"]
            isOneToOne: false
            referencedRelation: "v_historico_pagamento_cliente"
            referencedColumns: ["fatura_id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      leads: {
        Row: {
          id: string
          criado_em: string
          atualizado_em: string
          nome: string
          empresa: string | null
          cnpj: string | null
          tipo_pessoa: string | null
          whatsapp: string | null
          email: string | null
          origem_cidade: string | null
          origem_uf: string | null
          destino_cidade: string | null
          destino_uf: string | null
          veiculo: string | null
          mensagem: string | null
          origem: string
          gclid: string | null
          utm_source: string | null
          utm_medium: string | null
          utm_campaign: string | null
          utm_term: string | null
          utm_content: string | null
          pagina: string | null
          status: string
          motivo_perda: string | null
          responsavel_id: string | null
          proxima_acao: string | null
          proxima_acao_em: string | null
          primeiro_contato_em: string | null
          cliente_id: string | null
        }
        Insert: {
          id?: string
          criado_em?: string
          atualizado_em?: string
          nome: string
          empresa?: string | null
          cnpj?: string | null
          tipo_pessoa?: string | null
          whatsapp?: string | null
          email?: string | null
          origem_cidade?: string | null
          origem_uf?: string | null
          destino_cidade?: string | null
          destino_uf?: string | null
          veiculo?: string | null
          mensagem?: string | null
          origem?: string
          gclid?: string | null
          utm_source?: string | null
          utm_medium?: string | null
          utm_campaign?: string | null
          utm_term?: string | null
          utm_content?: string | null
          pagina?: string | null
          status?: string
          motivo_perda?: string | null
          responsavel_id?: string | null
          proxima_acao?: string | null
          proxima_acao_em?: string | null
          primeiro_contato_em?: string | null
          cliente_id?: string | null
        }
        Update: {
          id?: string
          criado_em?: string
          atualizado_em?: string
          nome?: string
          empresa?: string | null
          cnpj?: string | null
          tipo_pessoa?: string | null
          whatsapp?: string | null
          email?: string | null
          origem_cidade?: string | null
          origem_uf?: string | null
          destino_cidade?: string | null
          destino_uf?: string | null
          veiculo?: string | null
          mensagem?: string | null
          origem?: string
          gclid?: string | null
          utm_source?: string | null
          utm_medium?: string | null
          utm_campaign?: string | null
          utm_term?: string | null
          utm_content?: string | null
          pagina?: string | null
          status?: string
          motivo_perda?: string | null
          responsavel_id?: string | null
          proxima_acao?: string | null
          proxima_acao_em?: string | null
          primeiro_contato_em?: string | null
          cliente_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
        ]
      }
      limites_peso_pbtc_eixos: {
        Row: {
          confiabilidade: string
          eixos: number
          limite_kg: number
          observacao: string | null
          tipo_peso: string
          tipo_veiculo_referencia: string | null
          updated_at: string
        }
        Insert: {
          confiabilidade?: string
          eixos: number
          limite_kg: number
          observacao?: string | null
          tipo_peso?: string
          tipo_veiculo_referencia?: string | null
          updated_at?: string
        }
        Update: {
          confiabilidade?: string
          eixos?: number
          limite_kg?: number
          observacao?: string | null
          tipo_peso?: string
          tipo_veiculo_referencia?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      mensagens_disparo: {
        Row: {
          ativa: boolean
          created_at: string
          id: string
          texto: string
          tipo: string
          ultimo_uso_em: string | null
          updated_at: string
          vezes_usada: number
        }
        Insert: {
          ativa?: boolean
          created_at?: string
          id?: string
          texto: string
          tipo?: string
          ultimo_uso_em?: string | null
          updated_at?: string
          vezes_usada?: number
        }
        Update: {
          ativa?: boolean
          created_at?: string
          id?: string
          texto?: string
          tipo?: string
          ultimo_uso_em?: string | null
          updated_at?: string
          vezes_usada?: number
        }
        Relationships: []
      }
      municipios_coordenadas: {
        Row: {
          capital: boolean
          codigo_ibge: string
          lat: number
          lng: number
          nome: string
          nome_norm: string
          uf: string
        }
        Insert: {
          capital?: boolean
          codigo_ibge: string
          lat: number
          lng: number
          nome: string
          nome_norm: string
          uf: string
        }
        Update: {
          capital?: boolean
          codigo_ibge?: string
          lat?: number
          lng?: number
          nome?: string
          nome_norm?: string
          uf?: string
        }
        Relationships: []
      }
      municipios_ibge: {
        Row: {
          aliquota_iss_transporte: number | null
          cidade: string
          codigo_ibge: string
          created_at: string
          eh_sede_rbr: boolean
          uf: string
        }
        Insert: {
          aliquota_iss_transporte?: number | null
          cidade: string
          codigo_ibge: string
          created_at?: string
          eh_sede_rbr?: boolean
          uf: string
        }
        Update: {
          aliquota_iss_transporte?: number | null
          cidade?: string
          codigo_ibge?: string
          created_at?: string
          eh_sede_rbr?: boolean
          uf?: string
        }
        Relationships: []
      }
      nfse_comissao: {
        Row: {
          competencia: string | null
          created_at: string
          id: string
          numero_nfse: string | null
          provedor: string | null
          referencia_id: string | null
          status: string
          valor: number | null
        }
        Insert: {
          competencia?: string | null
          created_at?: string
          id?: string
          numero_nfse?: string | null
          provedor?: string | null
          referencia_id?: string | null
          status?: string
          valor?: number | null
        }
        Update: {
          competencia?: string | null
          created_at?: string
          id?: string
          numero_nfse?: string | null
          provedor?: string | null
          referencia_id?: string | null
          status?: string
          valor?: number | null
        }
        Relationships: []
      }
      notas_parceiro: {
        Row: {
          arquivo_url: string | null
          competencia: string
          criado_em: string
          criado_por: string | null
          data_emissao: string
          id: string
          numero: string
          observacao: string | null
          parceiro_id: string
          valor: number
        }
        Insert: {
          arquivo_url?: string | null
          competencia: string
          criado_em?: string
          criado_por?: string | null
          data_emissao: string
          id?: string
          numero: string
          observacao?: string | null
          parceiro_id: string
          valor: number
        }
        Update: {
          arquivo_url?: string | null
          competencia?: string
          criado_em?: string
          criado_por?: string | null
          data_emissao?: string
          id?: string
          numero?: string
          observacao?: string | null
          parceiro_id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "notas_parceiro_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notas_parceiro_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "notas_parceiro_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "notas_parceiro_parceiro_id_fkey"
            columns: ["parceiro_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notas_parceiro_parceiro_id_fkey"
            columns: ["parceiro_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "notas_parceiro_parceiro_id_fkey"
            columns: ["parceiro_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      notas_parceiro_operacoes: {
        Row: {
          nota_id: string
          operacao_id: string
        }
        Insert: {
          nota_id: string
          operacao_id: string
        }
        Update: {
          nota_id?: string
          operacao_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notas_parceiro_operacoes_nota_id_fkey"
            columns: ["nota_id"]
            isOneToOne: false
            referencedRelation: "notas_parceiro"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notas_parceiro_operacoes_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notas_parceiro_operacoes_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "notas_parceiro_operacoes_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
        ]
      }
      notificacoes: {
        Row: {
          canal: Database["public"]["Enums"]["canal_notificacao"]
          conteudo: string | null
          criado_em: string
          entregue_em: string | null
          id: string
          pessoa_id: string
          referencia_id: string | null
          status_entrega: Database["public"]["Enums"]["status_entrega_notificacao"]
          tentativas: number
          tipo: string
        }
        Insert: {
          canal: Database["public"]["Enums"]["canal_notificacao"]
          conteudo?: string | null
          criado_em?: string
          entregue_em?: string | null
          id?: string
          pessoa_id: string
          referencia_id?: string | null
          status_entrega?: Database["public"]["Enums"]["status_entrega_notificacao"]
          tentativas?: number
          tipo: string
        }
        Update: {
          canal?: Database["public"]["Enums"]["canal_notificacao"]
          conteudo?: string | null
          criado_em?: string
          entregue_em?: string | null
          id?: string
          pessoa_id?: string
          referencia_id?: string | null
          status_entrega?: Database["public"]["Enums"]["status_entrega_notificacao"]
          tentativas?: number
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "notificacoes_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificacoes_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "notificacoes_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      operacao_checklist_fotos: {
        Row: {
          created_at: string
          etapa: Database["public"]["Enums"]["etapa_checklist"]
          foto_url: string
          id: string
          legivel: boolean | null
          operacao_id: string
          validado_por_ia: boolean
        }
        Insert: {
          created_at?: string
          etapa: Database["public"]["Enums"]["etapa_checklist"]
          foto_url: string
          id?: string
          legivel?: boolean | null
          operacao_id: string
          validado_por_ia?: boolean
        }
        Update: {
          created_at?: string
          etapa?: Database["public"]["Enums"]["etapa_checklist"]
          foto_url?: string
          id?: string
          legivel?: boolean | null
          operacao_id?: string
          validado_por_ia?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "operacao_checklist_fotos_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operacao_checklist_fotos_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "operacao_checklist_fotos_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
        ]
      }
      operacao_ciot_vpo: {
        Row: {
          ciot_ambiente: string | null
          ciot_emitido_em: string | null
          ciot_protocolo: string | null
          ciot_verificador: string | null
          ciot: string | null
          ciot_cancelado_em: string | null
          ciot_cnpj_responsavel: string | null
          ciot_encerrado_em: string | null
          ciot_fim_previsto: string | null
          ciot_inicio_previsto: string | null
          ciot_origem: string | null
          ciot_prazo_pagamento: string | null
          ciot_status: string
          created_at: string
          id: string
          numero_averbacao: string | null
          averbacao_rcv_status: string | null
          averbacao_rcv_numero: string | null
          averbacao_rcv_erro: string | null
          averbacao_rcv_resposta: Json | null
          averbacao_rcv_em: string | null
          operacao_id: string
          origem: string
          pagto_agencia: string | null
          pagto_banco: string | null
          pagto_cnpj_ipef: string | null
          pagto_parcelas: Json | null
          pagto_pix: string | null
          updated_at: string
          vpo_categoria_combinacao: string | null
          vpo_cnpj_fornecedora: string | null
          vpo_idvpo: string | null
          vpo_tipo: string | null
          vpo_valor: number | null
        }
        Insert: {
          ciot_ambiente?: string | null
          ciot_emitido_em?: string | null
          ciot_protocolo?: string | null
          ciot_verificador?: string | null
          ciot?: string | null
          ciot_cancelado_em?: string | null
          ciot_cnpj_responsavel?: string | null
          ciot_encerrado_em?: string | null
          ciot_fim_previsto?: string | null
          ciot_inicio_previsto?: string | null
          ciot_origem?: string | null
          ciot_prazo_pagamento?: string | null
          ciot_status?: string
          created_at?: string
          id?: string
          numero_averbacao?: string | null
          averbacao_rcv_status?: string | null
          averbacao_rcv_numero?: string | null
          averbacao_rcv_erro?: string | null
          averbacao_rcv_resposta?: Json | null
          averbacao_rcv_em?: string | null
          operacao_id: string
          origem?: string
          pagto_agencia?: string | null
          pagto_banco?: string | null
          pagto_cnpj_ipef?: string | null
          pagto_parcelas?: Json | null
          pagto_pix?: string | null
          updated_at?: string
          vpo_categoria_combinacao?: string | null
          vpo_cnpj_fornecedora?: string | null
          vpo_idvpo?: string | null
          vpo_tipo?: string | null
          vpo_valor?: number | null
        }
        Update: {
          ciot_ambiente?: string | null
          ciot_emitido_em?: string | null
          ciot_protocolo?: string | null
          ciot_verificador?: string | null
          ciot?: string | null
          ciot_cancelado_em?: string | null
          ciot_cnpj_responsavel?: string | null
          ciot_encerrado_em?: string | null
          ciot_fim_previsto?: string | null
          ciot_inicio_previsto?: string | null
          ciot_origem?: string | null
          ciot_prazo_pagamento?: string | null
          ciot_status?: string
          created_at?: string
          id?: string
          numero_averbacao?: string | null
          averbacao_rcv_status?: string | null
          averbacao_rcv_numero?: string | null
          averbacao_rcv_erro?: string | null
          averbacao_rcv_resposta?: Json | null
          averbacao_rcv_em?: string | null
          operacao_id?: string
          origem?: string
          pagto_agencia?: string | null
          pagto_banco?: string | null
          pagto_cnpj_ipef?: string | null
          pagto_parcelas?: Json | null
          pagto_pix?: string | null
          updated_at?: string
          vpo_categoria_combinacao?: string | null
          vpo_cnpj_fornecedora?: string | null
          vpo_idvpo?: string | null
          vpo_tipo?: string | null
          vpo_valor?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "operacao_ciot_vpo_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: true
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operacao_ciot_vpo_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: true
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "operacao_ciot_vpo_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: true
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
        ]
      }
      operacao_manual_relatorios_cliente: {
        Row: {
          arquivo_url: string | null
          enviado_em: string
          enviado_para_email: string | null
          id: string
          motorista_id: string
          operacao_id: string
        }
        Insert: {
          arquivo_url?: string | null
          enviado_em?: string
          enviado_para_email?: string | null
          id?: string
          motorista_id: string
          operacao_id: string
        }
        Update: {
          arquivo_url?: string | null
          enviado_em?: string
          enviado_para_email?: string | null
          id?: string
          motorista_id?: string
          operacao_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "operacao_manual_relatorios_cliente_motorista_id_fkey"
            columns: ["motorista_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operacao_manual_relatorios_cliente_motorista_id_fkey"
            columns: ["motorista_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "operacao_manual_relatorios_cliente_motorista_id_fkey"
            columns: ["motorista_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "operacao_manual_relatorios_cliente_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operacao_manual_relatorios_cliente_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "operacao_manual_relatorios_cliente_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
        ]
      }
      operacao_nfes: {
        Row: {
          arquivo_xml_path: string | null
          chave_acesso: string
          created_at: string
          criado_por: string | null
          data_emissao: string | null
          destinatario_cnpj: string | null
          destinatario_nome: string | null
          emitente_cnpj: string | null
          emitente_nome: string | null
          id: string
          municipio_destino: string | null
          municipio_origem: string | null
          ncm: string | null
          ncms: string[] | null
          numero: string | null
          operacao_id: string
          origem: string
          peso_kg: number | null
          produto_predominante: string | null
          quantidade_volumes: number | null
          serie: string | null
          uf_destino: string | null
          uf_origem: string | null
          valor: number | null
          xml_url: string | null
        }
        Insert: {
          arquivo_xml_path?: string | null
          chave_acesso: string
          created_at?: string
          criado_por?: string | null
          data_emissao?: string | null
          destinatario_cnpj?: string | null
          destinatario_nome?: string | null
          emitente_cnpj?: string | null
          emitente_nome?: string | null
          id?: string
          municipio_destino?: string | null
          municipio_origem?: string | null
          ncm?: string | null
          ncms?: string[] | null
          numero?: string | null
          operacao_id: string
          origem?: string
          peso_kg?: number | null
          produto_predominante?: string | null
          quantidade_volumes?: number | null
          serie?: string | null
          uf_destino?: string | null
          uf_origem?: string | null
          valor?: number | null
          xml_url?: string | null
        }
        Update: {
          arquivo_xml_path?: string | null
          chave_acesso?: string
          created_at?: string
          criado_por?: string | null
          data_emissao?: string | null
          destinatario_cnpj?: string | null
          destinatario_nome?: string | null
          emitente_cnpj?: string | null
          emitente_nome?: string | null
          id?: string
          municipio_destino?: string | null
          municipio_origem?: string | null
          ncm?: string | null
          ncms?: string[] | null
          numero?: string | null
          operacao_id?: string
          origem?: string
          peso_kg?: number | null
          produto_predominante?: string | null
          quantidade_volumes?: number | null
          serie?: string | null
          uf_destino?: string | null
          uf_origem?: string | null
          valor?: number | null
          xml_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "operacao_nfes_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operacao_nfes_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "operacao_nfes_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
        ]
      }
      operacao_reboques: {
        Row: {
          created_at: string
          id: string
          operacao_id: string
          ordem: number
          veiculo_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          operacao_id: string
          ordem?: number
          veiculo_id: string
        }
        Update: {
          created_at?: string
          id?: string
          operacao_id?: string
          ordem?: number
          veiculo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "operacao_reboques_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operacao_reboques_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "operacao_reboques_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "operacao_reboques_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["veiculo_id"]
          },
          {
            foreignKeyName: "operacao_reboques_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: false
            referencedRelation: "veiculos"
            referencedColumns: ["id"]
          },
        ]
      }
      ordens_coleta: {
        Row: {
          id: string
          operacao_id: string
          versao: number
          endereco_carregamento: string
          cep_carregamento: string | null
          cidade_carregamento: string
          uf_carregamento: string
          contato_nome: string | null
          contato_telefone: string | null
          coleta_prevista_em: string | null
          carga_descricao: string | null
          peso_kg: number | null
          volumes: number | null
          documentos: Json
          observacoes: string | null
          pdf_path: string | null
          gerada_por: string | null
          gerada_em: string
          enviada_motorista_em: string | null
          cancelada_em: string | null
          cancelada_motivo: string | null
        }
        Insert: {
          id?: string
          operacao_id: string
          versao?: number
          endereco_carregamento: string
          cep_carregamento?: string | null
          cidade_carregamento: string
          uf_carregamento: string
          contato_nome?: string | null
          contato_telefone?: string | null
          coleta_prevista_em?: string | null
          carga_descricao?: string | null
          peso_kg?: number | null
          volumes?: number | null
          documentos?: Json
          observacoes?: string | null
          pdf_path?: string | null
          gerada_por?: string | null
          gerada_em?: string
          enviada_motorista_em?: string | null
          cancelada_em?: string | null
          cancelada_motivo?: string | null
        }
        Update: {
          id?: string
          operacao_id?: string
          versao?: number
          endereco_carregamento?: string
          cep_carregamento?: string | null
          cidade_carregamento?: string
          uf_carregamento?: string
          contato_nome?: string | null
          contato_telefone?: string | null
          coleta_prevista_em?: string | null
          carga_descricao?: string | null
          peso_kg?: number | null
          volumes?: number | null
          documentos?: Json
          observacoes?: string | null
          pdf_path?: string | null
          gerada_por?: string | null
          gerada_em?: string
          enviada_motorista_em?: string | null
          cancelada_em?: string | null
          cancelada_motivo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ordens_coleta_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      operacoes: {
        Row: {
          eh_teste: boolean
          cliente_antes_teste: string | null
          condicao_antes_teste: Json | null
          agenciador_id: string | null
          altura_cm: number | null
          bloqueio_fiscal: boolean
          bloqueio_fiscal_motivo: string | null
          cancelada_em: string | null
          cancelada_por: string | null
          carga_complexa: boolean | null
          carga_complexa_eixo1_perigosa: boolean
          carga_complexa_eixo2_superdimensionada: boolean
          carga_complexa_eixo3_seguro_excedido: boolean
          carga_complexa_eixo4_pontuacao_insuficiente: boolean
          checkbox_indivisivel_manual: boolean
          cliente_id: string | null
          coleta_em: string | null
          coleta_prevista: string | null
          comprimento_cm: number | null
          confirmado_em: string | null
          confirmado_por: string | null
          congelada_em: string | null
          congelada_motivo: string | null
          cotacao_destino_id: string | null
          cotacao_id: string | null
          created_at: string
          deleted_at: string | null
          entrega_prevista: string | null
          entregue_em: string | null
          fechamento_motivo: string | null
          finalizada_em: string | null
          grupo_saida_id: string | null
          id: string
          largura_cm: number | null
          liberada_em: string | null
          liberada_por: string | null
          motivo_cancelamento: string | null
          ncm: string | null
          numero_onu: string | null
          origem: Database["public"]["Enums"]["origem_operacao"]
          pagamento_pos_entrega_confirmado: boolean
          pagamento_pos_entrega_confirmado_em: string | null
          pagamento_pos_entrega_confirmado_por: string | null
          peso_bruto: number | null
          pessoa_alocada_id: string | null
          piso_minimo_valor: number | null
          pix_adiantamento_expira_em: string | null
          projeto_id: string | null
          sequencia: number
          status: Database["public"]["Enums"]["status_operacao"]
          tipo_documento_aviso: string | null
          tipo_documento_cliente: string | null
          tipo_documento_detectado_em: string | null
          tipo_documento_mudou_em: string | null
          updated_at: string
          valor_declarado_nfe: number | null
          veiculo_id: string | null
        }
        Insert: {
          eh_teste?: boolean
          cliente_antes_teste?: string | null
          condicao_antes_teste?: Json | null
          agenciador_id?: string | null
          altura_cm?: number | null
          bloqueio_fiscal?: boolean
          bloqueio_fiscal_motivo?: string | null
          cancelada_em?: string | null
          cancelada_por?: string | null
          carga_complexa?: boolean | null
          carga_complexa_eixo1_perigosa?: boolean
          carga_complexa_eixo2_superdimensionada?: boolean
          carga_complexa_eixo3_seguro_excedido?: boolean
          carga_complexa_eixo4_pontuacao_insuficiente?: boolean
          checkbox_indivisivel_manual?: boolean
          cliente_id?: string | null
          coleta_em?: string | null
          coleta_prevista?: string | null
          comprimento_cm?: number | null
          confirmado_em?: string | null
          confirmado_por?: string | null
          congelada_em?: string | null
          congelada_motivo?: string | null
          cotacao_destino_id?: string | null
          cotacao_id?: string | null
          created_at?: string
          deleted_at?: string | null
          entrega_prevista?: string | null
          entregue_em?: string | null
          fechamento_motivo?: string | null
          finalizada_em?: string | null
          grupo_saida_id?: string | null
          id?: string
          largura_cm?: number | null
          liberada_em?: string | null
          liberada_por?: string | null
          motivo_cancelamento?: string | null
          ncm?: string | null
          numero_onu?: string | null
          origem?: Database["public"]["Enums"]["origem_operacao"]
          pagamento_pos_entrega_confirmado?: boolean
          pagamento_pos_entrega_confirmado_em?: string | null
          pagamento_pos_entrega_confirmado_por?: string | null
          peso_bruto?: number | null
          pessoa_alocada_id?: string | null
          piso_minimo_valor?: number | null
          pix_adiantamento_expira_em?: string | null
          projeto_id?: string | null
          sequencia?: number
          status?: Database["public"]["Enums"]["status_operacao"]
          tipo_documento_aviso?: string | null
          tipo_documento_cliente?: string | null
          tipo_documento_detectado_em?: string | null
          tipo_documento_mudou_em?: string | null
          updated_at?: string
          valor_declarado_nfe?: number | null
          veiculo_id?: string | null
        }
        Update: {
          eh_teste?: boolean
          cliente_antes_teste?: string | null
          condicao_antes_teste?: Json | null
          agenciador_id?: string | null
          altura_cm?: number | null
          bloqueio_fiscal?: boolean
          bloqueio_fiscal_motivo?: string | null
          cancelada_em?: string | null
          cancelada_por?: string | null
          carga_complexa?: boolean | null
          carga_complexa_eixo1_perigosa?: boolean
          carga_complexa_eixo2_superdimensionada?: boolean
          carga_complexa_eixo3_seguro_excedido?: boolean
          carga_complexa_eixo4_pontuacao_insuficiente?: boolean
          checkbox_indivisivel_manual?: boolean
          cliente_id?: string | null
          coleta_em?: string | null
          coleta_prevista?: string | null
          comprimento_cm?: number | null
          confirmado_em?: string | null
          confirmado_por?: string | null
          congelada_em?: string | null
          congelada_motivo?: string | null
          cotacao_destino_id?: string | null
          cotacao_id?: string | null
          created_at?: string
          deleted_at?: string | null
          entrega_prevista?: string | null
          entregue_em?: string | null
          fechamento_motivo?: string | null
          finalizada_em?: string | null
          grupo_saida_id?: string | null
          id?: string
          largura_cm?: number | null
          liberada_em?: string | null
          liberada_por?: string | null
          motivo_cancelamento?: string | null
          ncm?: string | null
          numero_onu?: string | null
          origem?: Database["public"]["Enums"]["origem_operacao"]
          pagamento_pos_entrega_confirmado?: boolean
          pagamento_pos_entrega_confirmado_em?: string | null
          pagamento_pos_entrega_confirmado_por?: string | null
          peso_bruto?: number | null
          pessoa_alocada_id?: string | null
          piso_minimo_valor?: number | null
          pix_adiantamento_expira_em?: string | null
          projeto_id?: string | null
          sequencia?: number
          status?: Database["public"]["Enums"]["status_operacao"]
          tipo_documento_aviso?: string | null
          tipo_documento_cliente?: string | null
          tipo_documento_detectado_em?: string | null
          tipo_documento_mudou_em?: string | null
          updated_at?: string
          valor_declarado_nfe?: number | null
          veiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "operacoes_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operacoes_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "operacoes_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "operacoes_cancelada_por_fkey"
            columns: ["cancelada_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operacoes_cancelada_por_fkey"
            columns: ["cancelada_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "operacoes_cancelada_por_fkey"
            columns: ["cancelada_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "operacoes_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operacoes_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "v_protesto_cliente"
            referencedColumns: ["cliente_id"]
          },
          {
            foreignKeyName: "operacoes_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "v_qualidade_cliente"
            referencedColumns: ["cliente_id"]
          },
          {
            foreignKeyName: "operacoes_confirmado_por_fkey"
            columns: ["confirmado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operacoes_confirmado_por_fkey"
            columns: ["confirmado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "operacoes_confirmado_por_fkey"
            columns: ["confirmado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "operacoes_cotacao_destino_id_fkey"
            columns: ["cotacao_destino_id"]
            isOneToOne: false
            referencedRelation: "cotacao_destinos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operacoes_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "cotacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operacoes_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["cotacao_id"]
          },
          {
            foreignKeyName: "operacoes_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "v_cotacao_saldo"
            referencedColumns: ["cotacao_id"]
          },
          {
            foreignKeyName: "operacoes_liberada_por_fkey"
            columns: ["liberada_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operacoes_liberada_por_fkey"
            columns: ["liberada_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "operacoes_liberada_por_fkey"
            columns: ["liberada_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "operacoes_pagamento_pos_entrega_confirmado_por_fkey"
            columns: ["pagamento_pos_entrega_confirmado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operacoes_pagamento_pos_entrega_confirmado_por_fkey"
            columns: ["pagamento_pos_entrega_confirmado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "operacoes_pagamento_pos_entrega_confirmado_por_fkey"
            columns: ["pagamento_pos_entrega_confirmado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "operacoes_pessoa_alocada_id_fkey"
            columns: ["pessoa_alocada_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operacoes_pessoa_alocada_id_fkey"
            columns: ["pessoa_alocada_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "operacoes_pessoa_alocada_id_fkey"
            columns: ["pessoa_alocada_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "operacoes_projeto_id_fkey"
            columns: ["projeto_id"]
            isOneToOne: false
            referencedRelation: "projetos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operacoes_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["veiculo_id"]
          },
          {
            foreignKeyName: "operacoes_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: false
            referencedRelation: "veiculos"
            referencedColumns: ["id"]
          },
        ]
      }
      oportunidades: {
        Row: {
          id: string
          lead_id: string | null
          cliente_id: string | null
          cotacao_id: string | null
          etapa: string
          valor_estimado: number | null
          previsao_fechamento: string | null
          motivo_perda: string | null
          responsavel_id: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          lead_id?: string | null
          cliente_id?: string | null
          cotacao_id?: string | null
          etapa?: string
          valor_estimado?: number | null
          previsao_fechamento?: string | null
          motivo_perda?: string | null
          responsavel_id?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          lead_id?: string | null
          cliente_id?: string | null
          cotacao_id?: string | null
          etapa?: string
          valor_estimado?: number | null
          previsao_fechamento?: string | null
          motivo_perda?: string | null
          responsavel_id?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [
          {
            foreignKeyName: "oportunidades_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oportunidades_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "cotacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      pagamentos_motorista: {
        Row: {
          chave_idempotencia: string
          confirmado_manualmente_em: string | null
          confirmado_manualmente_por: string | null
          created_at: string
          data_pagamento: string | null
          data_prevista: string | null
          id: string
          motorista_id: string
          operacao_id: string
          origem_carga: Database["public"]["Enums"]["origem_operacao"]
          percentual_config: number | null
          status: Database["public"]["Enums"]["status_pagamento_motorista"]
          tipo: Database["public"]["Enums"]["tipo_pagamento_motorista"]
          updated_at: string
          valor: number
          veiculo_id: string
        }
        Insert: {
          chave_idempotencia: string
          confirmado_manualmente_em?: string | null
          confirmado_manualmente_por?: string | null
          created_at?: string
          data_pagamento?: string | null
          data_prevista?: string | null
          id?: string
          motorista_id: string
          operacao_id: string
          origem_carga: Database["public"]["Enums"]["origem_operacao"]
          percentual_config?: number | null
          status?: Database["public"]["Enums"]["status_pagamento_motorista"]
          tipo: Database["public"]["Enums"]["tipo_pagamento_motorista"]
          updated_at?: string
          valor: number
          veiculo_id: string
        }
        Update: {
          chave_idempotencia?: string
          confirmado_manualmente_em?: string | null
          confirmado_manualmente_por?: string | null
          created_at?: string
          data_pagamento?: string | null
          data_prevista?: string | null
          id?: string
          motorista_id?: string
          operacao_id?: string
          origem_carga?: Database["public"]["Enums"]["origem_operacao"]
          percentual_config?: number | null
          status?: Database["public"]["Enums"]["status_pagamento_motorista"]
          tipo?: Database["public"]["Enums"]["tipo_pagamento_motorista"]
          updated_at?: string
          valor?: number
          veiculo_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pagamentos_motorista_confirmado_manualmente_por_fkey"
            columns: ["confirmado_manualmente_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagamentos_motorista_confirmado_manualmente_por_fkey"
            columns: ["confirmado_manualmente_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "pagamentos_motorista_confirmado_manualmente_por_fkey"
            columns: ["confirmado_manualmente_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "pagamentos_motorista_motorista_id_fkey"
            columns: ["motorista_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagamentos_motorista_motorista_id_fkey"
            columns: ["motorista_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "pagamentos_motorista_motorista_id_fkey"
            columns: ["motorista_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "pagamentos_motorista_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagamentos_motorista_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "pagamentos_motorista_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "pagamentos_motorista_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["veiculo_id"]
          },
          {
            foreignKeyName: "pagamentos_motorista_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: false
            referencedRelation: "veiculos"
            referencedColumns: ["id"]
          },
        ]
      }
      parametros_fiscais: {
        Row: {
          ambiente: string
          ativo: boolean
          cnpj: string
          created_at: string
          csosn: string | null
          email_contato: string | null
          endereco_bairro: string | null
          endereco_cep: string | null
          endereco_codigo_municipio: string | null
          endereco_complemento: string | null
          endereco_logradouro: string | null
          endereco_numero: string | null
          endereco_uf: string | null
          icms_aliquota_credito_simples: number | null
          icms_aliquota_intraestadual_sp: number | null
          id: string
          inscricao_estadual: string | null
          inscricao_municipal: string | null
          item_lista_servico_transporte_municipal: string | null
          nfse_nacional_habilitada: boolean
          provedor: string
          razao_social: string
          responsavel_tecnico_cnpj: string | null
          responsavel_tecnico_contato: string | null
          responsavel_tecnico_email: string | null
          responsavel_tecnico_telefone: string | null
          rntrc: string | null
          telefone_contato: string | null
          token_homologacao_vault_secret_id: string | null
          token_producao_vault_secret_id: string | null
          updated_at: string
          webmania_conta_identificador: string | null
          webmania_token_vault_secret_id: string | null
        }
        Insert: {
          ambiente?: string
          ativo?: boolean
          cnpj: string
          created_at?: string
          csosn?: string | null
          email_contato?: string | null
          endereco_bairro?: string | null
          endereco_cep?: string | null
          endereco_codigo_municipio?: string | null
          endereco_complemento?: string | null
          endereco_logradouro?: string | null
          endereco_numero?: string | null
          endereco_uf?: string | null
          icms_aliquota_credito_simples?: number | null
          icms_aliquota_intraestadual_sp?: number | null
          id?: string
          inscricao_estadual?: string | null
          inscricao_municipal?: string | null
          item_lista_servico_transporte_municipal?: string | null
          nfse_nacional_habilitada?: boolean
          provedor?: string
          razao_social: string
          responsavel_tecnico_cnpj?: string | null
          responsavel_tecnico_contato?: string | null
          responsavel_tecnico_email?: string | null
          responsavel_tecnico_telefone?: string | null
          rntrc?: string | null
          telefone_contato?: string | null
          token_homologacao_vault_secret_id?: string | null
          token_producao_vault_secret_id?: string | null
          updated_at?: string
          webmania_conta_identificador?: string | null
          webmania_token_vault_secret_id?: string | null
        }
        Update: {
          ambiente?: string
          ativo?: boolean
          cnpj?: string
          created_at?: string
          csosn?: string | null
          email_contato?: string | null
          endereco_bairro?: string | null
          endereco_cep?: string | null
          endereco_codigo_municipio?: string | null
          endereco_complemento?: string | null
          endereco_logradouro?: string | null
          endereco_numero?: string | null
          endereco_uf?: string | null
          icms_aliquota_credito_simples?: number | null
          icms_aliquota_intraestadual_sp?: number | null
          id?: string
          inscricao_estadual?: string | null
          inscricao_municipal?: string | null
          item_lista_servico_transporte_municipal?: string | null
          nfse_nacional_habilitada?: boolean
          provedor?: string
          razao_social?: string
          responsavel_tecnico_cnpj?: string | null
          responsavel_tecnico_contato?: string | null
          responsavel_tecnico_email?: string | null
          responsavel_tecnico_telefone?: string | null
          rntrc?: string | null
          telefone_contato?: string | null
          token_homologacao_vault_secret_id?: string | null
          token_producao_vault_secret_id?: string | null
          updated_at?: string
          webmania_conta_identificador?: string | null
          webmania_token_vault_secret_id?: string | null
        }
        Relationships: []
      }
      parametros_sistema: {
        Row: {
          chave: string
          descricao: string | null
          updated_at: string
          valor: Json
        }
        Insert: {
          chave: string
          descricao?: string | null
          updated_at?: string
          valor: Json
        }
        Update: {
          chave?: string
          descricao?: string | null
          updated_at?: string
          valor?: Json
        }
        Relationships: []
      }
      parcelas_pagamento_motorista: {
        Row: {
          condicao_pagamento_id: string
          data_vencimento: string
          id: string
          numero_parcela: number
          status: Database["public"]["Enums"]["status_parcela"]
          valor: number
        }
        Insert: {
          condicao_pagamento_id: string
          data_vencimento: string
          id?: string
          numero_parcela: number
          status?: Database["public"]["Enums"]["status_parcela"]
          valor: number
        }
        Update: {
          condicao_pagamento_id?: string
          data_vencimento?: string
          id?: string
          numero_parcela?: number
          status?: Database["public"]["Enums"]["status_parcela"]
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "parcelas_pagamento_motorista_condicao_pagamento_id_fkey"
            columns: ["condicao_pagamento_id"]
            isOneToOne: false
            referencedRelation: "condicoes_pagamento_operacao"
            referencedColumns: ["id"]
          },
        ]
      }
      pedagio_categorias_antt: {
        Row: {
          categoria: number
          descricao: string
          eixos: number | null
        }
        Insert: {
          categoria: number
          descricao: string
          eixos?: number | null
        }
        Update: {
          categoria?: number
          descricao?: string
          eixos?: number | null
        }
        Relationships: []
      }
      pedagio_historico: {
        Row: {
          cidade_destino: string
          cidade_origem: string
          cotacao_id: string | null
          created_at: string
          eixos: number
          fonte: string
          id: string
          operacao_id: string | null
          uf_destino: string
          uf_origem: string
          valor: number
        }
        Insert: {
          cidade_destino: string
          cidade_origem: string
          cotacao_id?: string | null
          created_at?: string
          eixos: number
          fonte?: string
          id?: string
          operacao_id?: string | null
          uf_destino: string
          uf_origem: string
          valor: number
        }
        Update: {
          cidade_destino?: string
          cidade_origem?: string
          cotacao_id?: string | null
          created_at?: string
          eixos?: number
          fonte?: string
          id?: string
          operacao_id?: string | null
          uf_destino?: string
          uf_origem?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "pedagio_historico_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "cotacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pedagio_historico_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["cotacao_id"]
          },
          {
            foreignKeyName: "pedagio_historico_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "v_cotacao_saldo"
            referencedColumns: ["cotacao_id"]
          },
          {
            foreignKeyName: "pedagio_historico_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pedagio_historico_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "pedagio_historico_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
        ]
      }
      perfis_veiculo: {
        Row: {
          apelidos: string[]
          artigo: string
          descricao: string | null
          eixos_tipicos: number[]
          tipo_veiculo: string
          updated_at: string
        }
        Insert: {
          apelidos?: string[]
          artigo?: string
          descricao?: string | null
          eixos_tipicos: number[]
          tipo_veiculo: string
          updated_at?: string
        }
        Update: {
          apelidos?: string[]
          artigo?: string
          descricao?: string | null
          eixos_tipicos?: number[]
          tipo_veiculo?: string
          updated_at?: string
        }
        Relationships: []
      }
      pessoas: {
        Row: {
          eh_teste: boolean
          acesso_bloqueado: boolean
          aprovacao_em: string | null
          aprovacao_hash: string | null
          aprovacao_motivo: string | null
          aprovacao_origem: string | null
          aprovacao_por: string | null
          aprovacao_status: string
          auth_user_id: string | null
          bairro: string | null
          banco_agencia: string | null
          banco_codigo: string | null
          banco_conta: string | null
          banco_tipo_conta: string | null
          celular: string | null
          cep: string | null
          cidade: string | null
          classificacao_ciot: string | null
          cnh_categoria: string | null
          cnh_ear: boolean | null
          cnh_extraido_por_ia: boolean
          cnh_foto_url: string | null
          cnh_numero_registro: string | null
          cnh_preenchido_manualmente: boolean
          cnh_validade: string | null
          cnpj: string | null
          complemento: string | null
          comprovante_residencia_data: string | null
          comprovante_residencia_url: string | null
          consentimento_antecedentes_em: string | null
          consentimento_consulta_antecedentes: boolean
          cpf: string | null
          created_at: string
          dados_bancarios_alterados_em: string | null
          data_comunicacao_inss_direto: string | null
          data_nascimento: string | null
          deleted_at: string | null
          email: string | null
          id: string
          inscricao_estadual: string | null
          logradouro: string | null
          nivel_confianca: string
          nome: string
          numero_endereco: string | null
          opcao_inss_direto: boolean
          origem_cadastro: string | null
          papel: Database["public"]["Enums"]["papel_pessoa"]
          pix: string | null
          qtd_veiculos_rntrc: number | null
          responsavel_cpf: string | null
          responsavel_nome: string | null
          retention_until: string | null
          rntrc_numero: string | null
          rntrc_status: string | null
          rntrc_validade: string | null
          status: Database["public"]["Enums"]["status_ciclo_vida"]
          status_contrato_agenciador: string
          status_contrato_em: string | null
          status_contrato_motivo: string | null
          status_online: boolean
          status_online_atualizado_em: string | null
          suspensao_motivo: string | null
          suspenso_em: string | null
          tipo_parceiro: string | null
          tipo_pessoa_doc: Database["public"]["Enums"]["tipo_pessoa_doc"]
          titular_id: string | null
          uf: string | null
          updated_at: string
          validade_exame_toxicologico: string | null
          verificacao: Json
          verificado_em: string | null
          vinculo: string | null
        }
        Insert: {
          eh_teste?: boolean
          acesso_bloqueado?: boolean
          aprovacao_em?: string | null
          aprovacao_hash?: string | null
          aprovacao_motivo?: string | null
          aprovacao_origem?: string | null
          aprovacao_por?: string | null
          aprovacao_status?: string
          auth_user_id?: string | null
          bairro?: string | null
          banco_agencia?: string | null
          banco_codigo?: string | null
          banco_conta?: string | null
          banco_tipo_conta?: string | null
          celular?: string | null
          cep?: string | null
          cidade?: string | null
          classificacao_ciot?: string | null
          cnh_categoria?: string | null
          cnh_ear?: boolean | null
          cnh_extraido_por_ia?: boolean
          cnh_foto_url?: string | null
          cnh_numero_registro?: string | null
          cnh_preenchido_manualmente?: boolean
          cnh_validade?: string | null
          cnpj?: string | null
          complemento?: string | null
          comprovante_residencia_data?: string | null
          comprovante_residencia_url?: string | null
          consentimento_antecedentes_em?: string | null
          consentimento_consulta_antecedentes?: boolean
          cpf?: string | null
          created_at?: string
          dados_bancarios_alterados_em?: string | null
          data_comunicacao_inss_direto?: string | null
          data_nascimento?: string | null
          deleted_at?: string | null
          email?: string | null
          id?: string
          inscricao_estadual?: string | null
          logradouro?: string | null
          nivel_confianca?: string
          nome: string
          numero_endereco?: string | null
          opcao_inss_direto?: boolean
          origem_cadastro?: string | null
          papel: Database["public"]["Enums"]["papel_pessoa"]
          pix?: string | null
          qtd_veiculos_rntrc?: number | null
          responsavel_cpf?: string | null
          responsavel_nome?: string | null
          retention_until?: string | null
          rntrc_numero?: string | null
          rntrc_status?: string | null
          rntrc_validade?: string | null
          status?: Database["public"]["Enums"]["status_ciclo_vida"]
          status_contrato_agenciador?: string
          status_contrato_em?: string | null
          status_contrato_motivo?: string | null
          status_online?: boolean
          status_online_atualizado_em?: string | null
          suspensao_motivo?: string | null
          suspenso_em?: string | null
          tipo_parceiro?: string | null
          tipo_pessoa_doc?: Database["public"]["Enums"]["tipo_pessoa_doc"]
          titular_id?: string | null
          uf?: string | null
          updated_at?: string
          validade_exame_toxicologico?: string | null
          verificacao?: Json
          verificado_em?: string | null
          vinculo?: string | null
        }
        Update: {
          eh_teste?: boolean
          acesso_bloqueado?: boolean
          aprovacao_em?: string | null
          aprovacao_hash?: string | null
          aprovacao_motivo?: string | null
          aprovacao_origem?: string | null
          aprovacao_por?: string | null
          aprovacao_status?: string
          auth_user_id?: string | null
          bairro?: string | null
          banco_agencia?: string | null
          banco_codigo?: string | null
          banco_conta?: string | null
          banco_tipo_conta?: string | null
          celular?: string | null
          cep?: string | null
          cidade?: string | null
          classificacao_ciot?: string | null
          cnh_categoria?: string | null
          cnh_ear?: boolean | null
          cnh_extraido_por_ia?: boolean
          cnh_foto_url?: string | null
          cnh_numero_registro?: string | null
          cnh_preenchido_manualmente?: boolean
          cnh_validade?: string | null
          cnpj?: string | null
          complemento?: string | null
          comprovante_residencia_data?: string | null
          comprovante_residencia_url?: string | null
          consentimento_antecedentes_em?: string | null
          consentimento_consulta_antecedentes?: boolean
          cpf?: string | null
          created_at?: string
          dados_bancarios_alterados_em?: string | null
          data_comunicacao_inss_direto?: string | null
          data_nascimento?: string | null
          deleted_at?: string | null
          email?: string | null
          id?: string
          inscricao_estadual?: string | null
          logradouro?: string | null
          nivel_confianca?: string
          nome?: string
          numero_endereco?: string | null
          opcao_inss_direto?: boolean
          origem_cadastro?: string | null
          papel?: Database["public"]["Enums"]["papel_pessoa"]
          pix?: string | null
          qtd_veiculos_rntrc?: number | null
          responsavel_cpf?: string | null
          responsavel_nome?: string | null
          retention_until?: string | null
          rntrc_numero?: string | null
          rntrc_status?: string | null
          rntrc_validade?: string | null
          status?: Database["public"]["Enums"]["status_ciclo_vida"]
          status_contrato_agenciador?: string
          status_contrato_em?: string | null
          status_contrato_motivo?: string | null
          status_online?: boolean
          status_online_atualizado_em?: string | null
          suspensao_motivo?: string | null
          suspenso_em?: string | null
          tipo_parceiro?: string | null
          tipo_pessoa_doc?: Database["public"]["Enums"]["tipo_pessoa_doc"]
          titular_id?: string | null
          uf?: string | null
          updated_at?: string
          validade_exame_toxicologico?: string | null
          verificacao?: Json
          verificado_em?: string | null
          vinculo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pessoas_aprovacao_por_fkey"
            columns: ["aprovacao_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pessoas_aprovacao_por_fkey"
            columns: ["aprovacao_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "pessoas_aprovacao_por_fkey"
            columns: ["aprovacao_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "pessoas_titular_id_fkey"
            columns: ["titular_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pessoas_titular_id_fkey"
            columns: ["titular_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "pessoas_titular_id_fkey"
            columns: ["titular_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      piso_antt_coeficientes: {
        Row: {
          a_confirmar: boolean
          observacao: string | null
          vigencia_fim: string | null
          cc_fixo: number
          ccd_por_km: number
          criado_em: string
          data_vigencia: string
          eixos: number
          fonte: string
          id: string
          tabela: string
          tabela_descricao: string
          tipo_carga: string
        }
        Insert: {
          a_confirmar?: boolean
          observacao?: string | null
          vigencia_fim?: string | null
          cc_fixo: number
          ccd_por_km: number
          criado_em?: string
          data_vigencia: string
          eixos: number
          fonte: string
          id?: string
          tabela: string
          tabela_descricao: string
          tipo_carga: string
        }
        Update: {
          a_confirmar?: boolean
          observacao?: string | null
          vigencia_fim?: string | null
          cc_fixo?: number
          ccd_por_km?: number
          criado_em?: string
          data_vigencia?: string
          eixos?: number
          fonte?: string
          id?: string
          tabela?: string
          tabela_descricao?: string
          tipo_carga?: string
        }
        Relationships: []
      }
      pix_cobrancas_agenciador: {
        Row: {
          agenciador_id: string
          chave_pix: string | null
          confirmado_em: string | null
          created_at: string
          id: string
          janela_expira_em: string | null
          operacao_id: string
          qrcode: string | null
          status: Database["public"]["Enums"]["status_pix_agenciador"]
          valor: number
          webhook_payload: Json | null
        }
        Insert: {
          agenciador_id: string
          chave_pix?: string | null
          confirmado_em?: string | null
          created_at?: string
          id?: string
          janela_expira_em?: string | null
          operacao_id: string
          qrcode?: string | null
          status?: Database["public"]["Enums"]["status_pix_agenciador"]
          valor: number
          webhook_payload?: Json | null
        }
        Update: {
          agenciador_id?: string
          chave_pix?: string | null
          confirmado_em?: string | null
          created_at?: string
          id?: string
          janela_expira_em?: string | null
          operacao_id?: string
          qrcode?: string | null
          status?: Database["public"]["Enums"]["status_pix_agenciador"]
          valor?: number
          webhook_payload?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "pix_cobrancas_agenciador_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pix_cobrancas_agenciador_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "pix_cobrancas_agenciador_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "pix_cobrancas_agenciador_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pix_cobrancas_agenciador_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "pix_cobrancas_agenciador_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
        ]
      }
      pontuacao_contestacoes: {
        Row: {
          anexo_url: string | null
          created_at: string
          decidido_em: string | null
          decidido_por: string | null
          id: string
          motivo_decisao: string | null
          pessoa_id: string
          pontuacao_evento_id: string
          sla_limite: string | null
          status: Database["public"]["Enums"]["status_contestacao"]
          texto_contestacao: string
        }
        Insert: {
          anexo_url?: string | null
          created_at?: string
          decidido_em?: string | null
          decidido_por?: string | null
          id?: string
          motivo_decisao?: string | null
          pessoa_id: string
          pontuacao_evento_id: string
          sla_limite?: string | null
          status?: Database["public"]["Enums"]["status_contestacao"]
          texto_contestacao: string
        }
        Update: {
          anexo_url?: string | null
          created_at?: string
          decidido_em?: string | null
          decidido_por?: string | null
          id?: string
          motivo_decisao?: string | null
          pessoa_id?: string
          pontuacao_evento_id?: string
          sla_limite?: string | null
          status?: Database["public"]["Enums"]["status_contestacao"]
          texto_contestacao?: string
        }
        Relationships: [
          {
            foreignKeyName: "pontuacao_contestacoes_decidido_por_fkey"
            columns: ["decidido_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pontuacao_contestacoes_decidido_por_fkey"
            columns: ["decidido_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "pontuacao_contestacoes_decidido_por_fkey"
            columns: ["decidido_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "pontuacao_contestacoes_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pontuacao_contestacoes_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "pontuacao_contestacoes_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "pontuacao_contestacoes_pontuacao_evento_id_fkey"
            columns: ["pontuacao_evento_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_eventos"
            referencedColumns: ["id"]
          },
        ]
      }
      pontuacao_eventos: {
        Row: {
          aplicado_em: string
          created_at: string
          dado_origem: Json | null
          id: string
          motivo_texto: string | null
          operacao_id: string | null
          pessoa_id: string
          pontos: number
          regra_aplicada: string | null
          revertido_por_contestacao_id: string | null
          sinal: Database["public"]["Enums"]["sinal_pontuacao"]
          tipo_criterio: string
        }
        Insert: {
          aplicado_em?: string
          created_at?: string
          dado_origem?: Json | null
          id?: string
          motivo_texto?: string | null
          operacao_id?: string | null
          pessoa_id: string
          pontos: number
          regra_aplicada?: string | null
          revertido_por_contestacao_id?: string | null
          sinal: Database["public"]["Enums"]["sinal_pontuacao"]
          tipo_criterio: string
        }
        Update: {
          aplicado_em?: string
          created_at?: string
          dado_origem?: Json | null
          id?: string
          motivo_texto?: string | null
          operacao_id?: string | null
          pessoa_id?: string
          pontos?: number
          regra_aplicada?: string | null
          revertido_por_contestacao_id?: string | null
          sinal?: Database["public"]["Enums"]["sinal_pontuacao"]
          tipo_criterio?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_pontuacao_reversao"
            columns: ["revertido_por_contestacao_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_contestacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pontuacao_eventos_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pontuacao_eventos_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "pontuacao_eventos_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "pontuacao_eventos_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pontuacao_eventos_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "pontuacao_eventos_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      posicoes_gps: {
        Row: {
          capturado_em: string
          created_at: string
          fonte: Database["public"]["Enums"]["fonte_gps"]
          id: number
          latitude: number
          longitude: number
          operacao_id: string | null
          pessoa_id: string
          retention_until: string | null
          veiculo_id: string | null
        }
        Insert: {
          capturado_em: string
          created_at?: string
          fonte: Database["public"]["Enums"]["fonte_gps"]
          id?: never
          latitude: number
          longitude: number
          operacao_id?: string | null
          pessoa_id: string
          retention_until?: string | null
          veiculo_id?: string | null
        }
        Update: {
          capturado_em?: string
          created_at?: string
          fonte?: Database["public"]["Enums"]["fonte_gps"]
          id?: never
          latitude?: number
          longitude?: number
          operacao_id?: string | null
          pessoa_id?: string
          retention_until?: string | null
          veiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "posicoes_gps_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posicoes_gps_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "posicoes_gps_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "posicoes_gps_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posicoes_gps_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "posicoes_gps_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "posicoes_gps_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["veiculo_id"]
          },
          {
            foreignKeyName: "posicoes_gps_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: false
            referencedRelation: "veiculos"
            referencedColumns: ["id"]
          },
        ]
      }
      pracas_pedagio: {
        Row: {
          concessionaria: string | null
          created_at: string
          data_pesquisa: string
          data_vigencia: string | null
          fonte: string | null
          id: string
          km: number | null
          lat: number | null
          legenda_categoria: string | null
          lng: number | null
          nome: string
          observacoes: string | null
          regiao: string | null
          rodovia: string
          sentido: string | null
          tarifas: Json
          tipo_rodovia: string
          uf: string
          updated_at: string
        }
        Insert: {
          concessionaria?: string | null
          created_at?: string
          data_pesquisa?: string
          data_vigencia?: string | null
          fonte?: string | null
          id?: string
          km?: number | null
          lat?: number | null
          legenda_categoria?: string | null
          lng?: number | null
          nome: string
          observacoes?: string | null
          regiao?: string | null
          rodovia: string
          sentido?: string | null
          tarifas?: Json
          tipo_rodovia: string
          uf: string
          updated_at?: string
        }
        Update: {
          concessionaria?: string | null
          created_at?: string
          data_pesquisa?: string
          data_vigencia?: string | null
          fonte?: string | null
          id?: string
          km?: number | null
          lat?: number | null
          legenda_categoria?: string | null
          lng?: number | null
          nome?: string
          observacoes?: string | null
          regiao?: string | null
          rodovia?: string
          sentido?: string | null
          tarifas?: Json
          tipo_rodovia?: string
          uf?: string
          updated_at?: string
        }
        Relationships: []
      }
      pre_cotacao_itens: {
        Row: {
          cidade_destino: string
          cidade_origem: string
          cotacao_id: string | null
          created_at: string
          eixos: number | null
          ibge_destino: string | null
          ibge_origem: string | null
          id: string
          ordem: number
          pedagio: number | null
          pedagio_base: string | null
          pre_cotacao_id: string
          preco_viagem: number | null
          status: string
          tipo_veiculo: string | null
          uf_destino: string
          uf_origem: string
          valor_mercadoria: number | null
          valor_mercadoria_base: string | null
          viagens: number
        }
        Insert: {
          cidade_destino: string
          cidade_origem: string
          cotacao_id?: string | null
          created_at?: string
          eixos?: number | null
          ibge_destino?: string | null
          ibge_origem?: string | null
          id?: string
          ordem?: number
          pedagio?: number | null
          pedagio_base?: string | null
          pre_cotacao_id: string
          preco_viagem?: number | null
          status?: string
          tipo_veiculo?: string | null
          uf_destino: string
          uf_origem: string
          valor_mercadoria?: number | null
          valor_mercadoria_base?: string | null
          viagens?: number
        }
        Update: {
          cidade_destino?: string
          cidade_origem?: string
          cotacao_id?: string | null
          created_at?: string
          eixos?: number | null
          ibge_destino?: string | null
          ibge_origem?: string | null
          id?: string
          ordem?: number
          pedagio?: number | null
          pedagio_base?: string | null
          pre_cotacao_id?: string
          preco_viagem?: number | null
          status?: string
          tipo_veiculo?: string | null
          uf_destino?: string
          uf_origem?: string
          valor_mercadoria?: number | null
          valor_mercadoria_base?: string | null
          viagens?: number
        }
        Relationships: [
          {
            foreignKeyName: "pre_cotacao_itens_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "cotacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pre_cotacao_itens_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["cotacao_id"]
          },
          {
            foreignKeyName: "pre_cotacao_itens_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "v_cotacao_saldo"
            referencedColumns: ["cotacao_id"]
          },
          {
            foreignKeyName: "pre_cotacao_itens_pre_cotacao_id_fkey"
            columns: ["pre_cotacao_id"]
            isOneToOne: false
            referencedRelation: "pre_cotacoes"
            referencedColumns: ["id"]
          },
        ]
      }
      pre_cotacoes: {
        Row: {
          cliente_id: string | null
          cliente_nome_livre: string | null
          created_at: string
          criado_por: string | null
          enviada_em: string | null
          id: string
          numero: number
          observacoes: string | null
          status: string
          updated_at: string
          validade_dias: number
        }
        Insert: {
          cliente_id?: string | null
          cliente_nome_livre?: string | null
          created_at?: string
          criado_por?: string | null
          enviada_em?: string | null
          id?: string
          numero?: number
          observacoes?: string | null
          status?: string
          updated_at?: string
          validade_dias?: number
        }
        Update: {
          cliente_id?: string | null
          cliente_nome_livre?: string | null
          created_at?: string
          criado_por?: string | null
          enviada_em?: string | null
          id?: string
          numero?: number
          observacoes?: string | null
          status?: string
          updated_at?: string
          validade_dias?: number
        }
        Relationships: [
          {
            foreignKeyName: "pre_cotacoes_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pre_cotacoes_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "v_protesto_cliente"
            referencedColumns: ["cliente_id"]
          },
          {
            foreignKeyName: "pre_cotacoes_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "v_qualidade_cliente"
            referencedColumns: ["cliente_id"]
          },
        ]
      }
      prestadores_parceiros: {
        Row: {
          celular: string | null
          cnh_ou_cnpj_validado: boolean
          cnpj: string | null
          condicoes_comerciais: string | null
          cpf: string | null
          created_at: string
          email: string | null
          id: string
          inscricao_estadual: string | null
          nome: string | null
          pessoa_id: string | null
          razao_social: string | null
          rntrc_numero: string | null
          rntrc_status: string | null
          rntrc_validade: string | null
          status: Database["public"]["Enums"]["status_ciclo_vida"]
          tipo_pessoa_doc: Database["public"]["Enums"]["tipo_pessoa_doc"]
          updated_at: string
        }
        Insert: {
          celular?: string | null
          cnh_ou_cnpj_validado?: boolean
          cnpj?: string | null
          condicoes_comerciais?: string | null
          cpf?: string | null
          created_at?: string
          email?: string | null
          id?: string
          inscricao_estadual?: string | null
          nome?: string | null
          pessoa_id?: string | null
          razao_social?: string | null
          rntrc_numero?: string | null
          rntrc_status?: string | null
          rntrc_validade?: string | null
          status?: Database["public"]["Enums"]["status_ciclo_vida"]
          tipo_pessoa_doc?: Database["public"]["Enums"]["tipo_pessoa_doc"]
          updated_at?: string
        }
        Update: {
          celular?: string | null
          cnh_ou_cnpj_validado?: boolean
          cnpj?: string | null
          condicoes_comerciais?: string | null
          cpf?: string | null
          created_at?: string
          email?: string | null
          id?: string
          inscricao_estadual?: string | null
          nome?: string | null
          pessoa_id?: string | null
          razao_social?: string | null
          rntrc_numero?: string | null
          rntrc_status?: string | null
          rntrc_validade?: string | null
          status?: Database["public"]["Enums"]["status_ciclo_vida"]
          tipo_pessoa_doc?: Database["public"]["Enums"]["tipo_pessoa_doc"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "prestadores_parceiros_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "prestadores_parceiros_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "prestadores_parceiros_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      projetos: {
        Row: {
          agenciador_id: string | null
          cidade_destino: string | null
          cidade_origem: string | null
          cliente_id: string | null
          created_at: string
          data_fim_prevista: string | null
          data_inicio: string | null
          id: string
          nome: string
          observacoes: string | null
          quantidade_cargas_planejada: number | null
          status: string
          uf_destino: string | null
          uf_origem: string | null
          updated_at: string
        }
        Insert: {
          agenciador_id?: string | null
          cidade_destino?: string | null
          cidade_origem?: string | null
          cliente_id?: string | null
          created_at?: string
          data_fim_prevista?: string | null
          data_inicio?: string | null
          id?: string
          nome: string
          observacoes?: string | null
          quantidade_cargas_planejada?: number | null
          status?: string
          uf_destino?: string | null
          uf_origem?: string | null
          updated_at?: string
        }
        Update: {
          agenciador_id?: string | null
          cidade_destino?: string | null
          cidade_origem?: string | null
          cliente_id?: string | null
          created_at?: string
          data_fim_prevista?: string | null
          data_inicio?: string | null
          id?: string
          nome?: string
          observacoes?: string | null
          quantidade_cargas_planejada?: number | null
          status?: string
          uf_destino?: string | null
          uf_origem?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "projetos_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projetos_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "projetos_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "projetos_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projetos_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "v_protesto_cliente"
            referencedColumns: ["cliente_id"]
          },
          {
            foreignKeyName: "projetos_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "v_qualidade_cliente"
            referencedColumns: ["cliente_id"]
          },
        ]
      }
      radar_regulatorio_execucoes: {
        Row: {
          created_at: string
          encontrou_atualizacao: boolean
          executado_em: string
          fontes_consultadas: string[]
          id: string
          numero_critico_alterado: boolean
          resumo: string
          tema_id: string | null
          tipo: string
        }
        Insert: {
          created_at?: string
          encontrou_atualizacao?: boolean
          executado_em?: string
          fontes_consultadas?: string[]
          id?: string
          numero_critico_alterado?: boolean
          resumo: string
          tema_id?: string | null
          tipo: string
        }
        Update: {
          created_at?: string
          encontrou_atualizacao?: boolean
          executado_em?: string
          fontes_consultadas?: string[]
          id?: string
          numero_critico_alterado?: boolean
          resumo?: string
          tema_id?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "radar_regulatorio_execucoes_tema_id_fkey"
            columns: ["tema_id"]
            isOneToOne: false
            referencedRelation: "radar_regulatorio_temas"
            referencedColumns: ["id"]
          },
        ]
      }
      radar_regulatorio_temas: {
        Row: {
          ativo: boolean
          categoria_base_conhecimento: string
          chave: string
          created_at: string
          descricao: string
          fontes_oficiais: string[]
          frequencia_dias: number
          id: string
          prioridade: number
          proxima_verificacao_em: string
          status: Database["public"]["Enums"]["status_radar_tema"]
          titulo: string
          ultima_verificacao_em: string | null
          ultimo_resumo: string | null
          updated_at: string
        }
        Insert: {
          ativo?: boolean
          categoria_base_conhecimento: string
          chave: string
          created_at?: string
          descricao: string
          fontes_oficiais?: string[]
          frequencia_dias?: number
          id?: string
          prioridade?: number
          proxima_verificacao_em?: string
          status?: Database["public"]["Enums"]["status_radar_tema"]
          titulo: string
          ultima_verificacao_em?: string | null
          ultimo_resumo?: string | null
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          categoria_base_conhecimento?: string
          chave?: string
          created_at?: string
          descricao?: string
          fontes_oficiais?: string[]
          frequencia_dias?: number
          id?: string
          prioridade?: number
          proxima_verificacao_em?: string
          status?: Database["public"]["Enums"]["status_radar_tema"]
          titulo?: string
          ultima_verificacao_em?: string | null
          ultimo_resumo?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      recorrencias_financeiras: {
        Row: {
          ativa: boolean
          categoria_id: string | null
          cliente_id: string | null
          conta_bancaria_id: string | null
          contraparte_nome: string | null
          created_at: string
          descricao: string
          dia_vencimento: number
          fim: string | null
          forma_pagamento: string | null
          fornecedor_id: string | null
          frequencia: string
          id: string
          inicio: string
          tipo: string
          updated_at: string
          valor: number
          valor_variavel: boolean
        }
        Insert: {
          ativa?: boolean
          categoria_id?: string | null
          cliente_id?: string | null
          conta_bancaria_id?: string | null
          contraparte_nome?: string | null
          created_at?: string
          descricao: string
          dia_vencimento?: number
          fim?: string | null
          forma_pagamento?: string | null
          fornecedor_id?: string | null
          frequencia?: string
          id?: string
          inicio?: string
          tipo: string
          updated_at?: string
          valor: number
          valor_variavel?: boolean
        }
        Update: {
          ativa?: boolean
          categoria_id?: string | null
          cliente_id?: string | null
          conta_bancaria_id?: string | null
          contraparte_nome?: string | null
          created_at?: string
          descricao?: string
          dia_vencimento?: number
          fim?: string | null
          forma_pagamento?: string | null
          fornecedor_id?: string | null
          frequencia?: string
          id?: string
          inicio?: string
          tipo?: string
          updated_at?: string
          valor?: number
          valor_variavel?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "recorrencias_financeiras_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias_financeiras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recorrencias_financeiras_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recorrencias_financeiras_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "v_protesto_cliente"
            referencedColumns: ["cliente_id"]
          },
          {
            foreignKeyName: "recorrencias_financeiras_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "v_qualidade_cliente"
            referencedColumns: ["cliente_id"]
          },
          {
            foreignKeyName: "recorrencias_financeiras_conta_bancaria_id_fkey"
            columns: ["conta_bancaria_id"]
            isOneToOne: false
            referencedRelation: "contas_bancarias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recorrencias_financeiras_conta_bancaria_id_fkey"
            columns: ["conta_bancaria_id"]
            isOneToOne: false
            referencedRelation: "v_saldos_contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recorrencias_financeiras_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
        ]
      }
      regras_categorizacao: {
        Row: {
          campo: string
          categoria_id: string | null
          contraparte_nome: string | null
          created_at: string
          criado_por: string | null
          fornecedor_id: string | null
          id: string
          padrao: string
          tipo: string | null
          vezes_usada: number
        }
        Insert: {
          campo?: string
          categoria_id?: string | null
          contraparte_nome?: string | null
          created_at?: string
          criado_por?: string | null
          fornecedor_id?: string | null
          id?: string
          padrao: string
          tipo?: string | null
          vezes_usada?: number
        }
        Update: {
          campo?: string
          categoria_id?: string | null
          contraparte_nome?: string | null
          created_at?: string
          criado_por?: string | null
          fornecedor_id?: string | null
          id?: string
          padrao?: string
          tipo?: string | null
          vezes_usada?: number
        }
        Relationships: [
          {
            foreignKeyName: "regras_categorizacao_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias_financeiras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "regras_categorizacao_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "regras_categorizacao_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "regras_categorizacao_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "regras_categorizacao_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
        ]
      }
      regua_cobranca_eventos: {
        Row: {
          canal: string
          enviado_em: string
          fatura_id: string
          id: string
          tipo: string
        }
        Insert: {
          canal: string
          enviado_em?: string
          fatura_id: string
          id?: string
          tipo: string
        }
        Update: {
          canal?: string
          enviado_em?: string
          fatura_id?: string
          id?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "regua_cobranca_eventos_fatura_id_fkey"
            columns: ["fatura_id"]
            isOneToOne: false
            referencedRelation: "faturas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "regua_cobranca_eventos_fatura_id_fkey"
            columns: ["fatura_id"]
            isOneToOne: false
            referencedRelation: "v_faturas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "regua_cobranca_eventos_fatura_id_fkey"
            columns: ["fatura_id"]
            isOneToOne: false
            referencedRelation: "v_historico_pagamento_cliente"
            referencedColumns: ["fatura_id"]
          },
        ]
      }
      retencoes_apuracao: {
        Row: {
          alvo: string
          comissao_id: string | null
          criado_em: string
          criado_por: string | null
          data_limite: string
          id: string
          incidente_id: string | null
          motivo: string
          operacao_id: string | null
          pessoa_id: string
          status: string
        }
        Insert: {
          alvo: string
          comissao_id?: string | null
          criado_em?: string
          criado_por?: string | null
          data_limite: string
          id?: string
          incidente_id?: string | null
          motivo: string
          operacao_id?: string | null
          pessoa_id: string
          status?: string
        }
        Update: {
          alvo?: string
          comissao_id?: string | null
          criado_em?: string
          criado_por?: string | null
          data_limite?: string
          id?: string
          incidente_id?: string | null
          motivo?: string
          operacao_id?: string | null
          pessoa_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "retencoes_apuracao_comissao_id_fkey"
            columns: ["comissao_id"]
            isOneToOne: false
            referencedRelation: "comissoes_agenciador"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retencoes_apuracao_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retencoes_apuracao_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "retencoes_apuracao_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "retencoes_apuracao_incidente_fk"
            columns: ["incidente_id"]
            isOneToOne: false
            referencedRelation: "incidentes_carga"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retencoes_apuracao_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retencoes_apuracao_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "retencoes_apuracao_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "retencoes_apuracao_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retencoes_apuracao_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "retencoes_apuracao_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      retencoes_eventos: {
        Row: {
          acao: string
          data_limite: string | null
          em: string
          id: string
          motivo: string
          por: string | null
          retencao_id: string
        }
        Insert: {
          acao: string
          data_limite?: string | null
          em?: string
          id?: string
          motivo: string
          por?: string | null
          retencao_id: string
        }
        Update: {
          acao?: string
          data_limite?: string | null
          em?: string
          id?: string
          motivo?: string
          por?: string | null
          retencao_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "retencoes_eventos_por_fkey"
            columns: ["por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "retencoes_eventos_por_fkey"
            columns: ["por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "retencoes_eventos_por_fkey"
            columns: ["por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "retencoes_eventos_retencao_id_fkey"
            columns: ["retencao_id"]
            isOneToOne: false
            referencedRelation: "retencoes_apuracao"
            referencedColumns: ["id"]
          },
        ]
      }
      rntrc_consultas: {
        Row: {
          categoria: string | null
          data_ultima_consulta: string
          entidade_tipo: string
          id: string
          pessoa_id: string | null
          rntrc_numero: string | null
          situacao: string | null
          validade: string | null
          veiculo_id: string | null
        }
        Insert: {
          categoria?: string | null
          data_ultima_consulta?: string
          entidade_tipo: string
          id?: string
          pessoa_id?: string | null
          rntrc_numero?: string | null
          situacao?: string | null
          validade?: string | null
          veiculo_id?: string | null
        }
        Update: {
          categoria?: string | null
          data_ultima_consulta?: string
          entidade_tipo?: string
          id?: string
          pessoa_id?: string | null
          rntrc_numero?: string | null
          situacao?: string | null
          validade?: string | null
          veiculo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rntrc_consultas_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rntrc_consultas_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "rntrc_consultas_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "rntrc_consultas_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["veiculo_id"]
          },
          {
            foreignKeyName: "rntrc_consultas_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: false
            referencedRelation: "veiculos"
            referencedColumns: ["id"]
          },
        ]
      }
      saldos_projetados_caixa: {
        Row: {
          alerta_disparado: boolean
          created_at: string
          data: string
          entradas_previstas: number
          id: string
          saidas_previstas: number
          saldo_projetado: number
        }
        Insert: {
          alerta_disparado?: boolean
          created_at?: string
          data: string
          entradas_previstas?: number
          id?: string
          saidas_previstas?: number
          saldo_projetado: number
        }
        Update: {
          alerta_disparado?: boolean
          created_at?: string
          data?: string
          entradas_previstas?: number
          id?: string
          saidas_previstas?: number
          saldo_projetado?: number
        }
        Relationships: []
      }
      sefaz_tipos_veiculo: {
        Row: {
          codigo: string
          descricao: string
          tipo: string
        }
        Insert: {
          codigo: string
          descricao: string
          tipo: string
        }
        Update: {
          codigo?: string
          descricao?: string
          tipo?: string
        }
        Relationships: []
      }
      solicitacoes_exclusao_dados: {
        Row: {
          created_at: string
          executado_por: string | null
          grupo_a_retido: Json | null
          grupo_b_excluido: Json | null
          id: string
          identidade_confirmada: boolean
          motivo: string | null
          pessoa_id: string | null
          prazo_limite: string | null
          resposta_enviada_em: string | null
          resposta_texto: string | null
          solicitado_em: string
          status: Database["public"]["Enums"]["status_exclusao_lgpd"]
        }
        Insert: {
          created_at?: string
          executado_por?: string | null
          grupo_a_retido?: Json | null
          grupo_b_excluido?: Json | null
          id?: string
          identidade_confirmada?: boolean
          motivo?: string | null
          pessoa_id?: string | null
          prazo_limite?: string | null
          resposta_enviada_em?: string | null
          resposta_texto?: string | null
          solicitado_em?: string
          status?: Database["public"]["Enums"]["status_exclusao_lgpd"]
        }
        Update: {
          created_at?: string
          executado_por?: string | null
          grupo_a_retido?: Json | null
          grupo_b_excluido?: Json | null
          id?: string
          identidade_confirmada?: boolean
          motivo?: string | null
          pessoa_id?: string | null
          prazo_limite?: string | null
          resposta_enviada_em?: string | null
          resposta_texto?: string | null
          solicitado_em?: string
          status?: Database["public"]["Enums"]["status_exclusao_lgpd"]
        }
        Relationships: [
          {
            foreignKeyName: "solicitacoes_exclusao_dados_executado_por_fkey"
            columns: ["executado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_exclusao_dados_executado_por_fkey"
            columns: ["executado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "solicitacoes_exclusao_dados_executado_por_fkey"
            columns: ["executado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "solicitacoes_exclusao_dados_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "solicitacoes_exclusao_dados_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "solicitacoes_exclusao_dados_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      spreads_agenciador: {
        Row: {
          agenciador_id: string
          created_at: string
          id: string
          operacao_id: string
          valor_bruto: number
          valor_liquido: number | null
          valor_taxa_tecnologia: number
        }
        Insert: {
          agenciador_id: string
          created_at?: string
          id?: string
          operacao_id: string
          valor_bruto: number
          valor_liquido?: number | null
          valor_taxa_tecnologia: number
        }
        Update: {
          agenciador_id?: string
          created_at?: string
          id?: string
          operacao_id?: string
          valor_bruto?: number
          valor_liquido?: number | null
          valor_taxa_tecnologia?: number
        }
        Relationships: [
          {
            foreignKeyName: "spreads_agenciador_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spreads_agenciador_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "spreads_agenciador_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "spreads_agenciador_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: true
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spreads_agenciador_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: true
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "spreads_agenciador_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: true
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
        ]
      }
      taxas_tecnologia: {
        Row: {
          agenciador_id: string
          created_at: string
          descontada_do_spread: boolean
          id: string
          operacao_id: string
          valor: number
        }
        Insert: {
          agenciador_id: string
          created_at?: string
          descontada_do_spread?: boolean
          id?: string
          operacao_id: string
          valor?: number
        }
        Update: {
          agenciador_id?: string
          created_at?: string
          descontada_do_spread?: boolean
          id?: string
          operacao_id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "taxas_tecnologia_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taxas_tecnologia_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "taxas_tecnologia_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "taxas_tecnologia_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: true
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "taxas_tecnologia_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: true
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "taxas_tecnologia_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: true
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
        ]
      }
      tentativas_acesso_publico: {
        Row: {
          acao: string
          chave: string
          criado_em: string
          id: number
        }
        Insert: {
          acao: string
          chave: string
          criado_em?: string
          id?: number
        }
        Update: {
          acao?: string
          chave?: string
          criado_em?: string
          id?: number
        }
        Relationships: []
      }
      termos_contrato: {
        Row: {
          created_at: string
          id: string
          minuta: boolean
          publicado_em: string | null
          publicado_por: string | null
          status: string
          texto: string
          tipo: string
          titulo: string
          updated_at: string
          versao: number
        }
        Insert: {
          created_at?: string
          id?: string
          minuta?: boolean
          publicado_em?: string | null
          publicado_por?: string | null
          status?: string
          texto: string
          tipo: string
          titulo: string
          updated_at?: string
          versao: number
        }
        Update: {
          created_at?: string
          id?: string
          minuta?: boolean
          publicado_em?: string | null
          publicado_por?: string | null
          status?: string
          texto?: string
          tipo?: string
          titulo?: string
          updated_at?: string
          versao?: number
        }
        Relationships: [
          {
            foreignKeyName: "termos_contrato_publicado_por_fkey"
            columns: ["publicado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "termos_contrato_publicado_por_fkey"
            columns: ["publicado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "termos_contrato_publicado_por_fkey"
            columns: ["publicado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      termos_contrato_clausulas: {
        Row: {
          codigo: string
          id: string
          ordem: number
          termo_id: string
          texto: string
        }
        Insert: {
          codigo: string
          id?: string
          ordem: number
          termo_id: string
          texto: string
        }
        Update: {
          codigo?: string
          id?: string
          ordem?: number
          termo_id?: string
          texto?: string
        }
        Relationships: [
          {
            foreignKeyName: "termos_contrato_clausulas_termo_id_fkey"
            columns: ["termo_id"]
            isOneToOne: false
            referencedRelation: "termos_contrato"
            referencedColumns: ["id"]
          },
        ]
      }
      tipos_custo_adicional: {
        Row: {
          ativo: boolean
          categoria_id: string | null
          codigo: string
          created_at: string
          descricao: string | null
          forma_calculo: string
          id: string
          nome: string
          obrigatorio: boolean
          ordem: number
          recebedor: string
          sugerir_quando: string[]
          updated_at: string
          valor_padrao: number | null
        }
        Insert: {
          ativo?: boolean
          categoria_id?: string | null
          codigo: string
          created_at?: string
          descricao?: string | null
          forma_calculo: string
          id?: string
          nome: string
          obrigatorio?: boolean
          ordem?: number
          recebedor: string
          sugerir_quando?: string[]
          updated_at?: string
          valor_padrao?: number | null
        }
        Update: {
          ativo?: boolean
          categoria_id?: string | null
          codigo?: string
          created_at?: string
          descricao?: string | null
          forma_calculo?: string
          id?: string
          nome?: string
          obrigatorio?: boolean
          ordem?: number
          recebedor?: string
          sugerir_quando?: string[]
          updated_at?: string
          valor_padrao?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "tipos_custo_adicional_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias_financeiras"
            referencedColumns: ["id"]
          },
        ]
      }
      transferencias_contas: {
        Row: {
          conta_destino_id: string
          conta_origem_id: string
          created_at: string
          criado_por: string | null
          data: string
          descricao: string | null
          id: string
          valor: number
        }
        Insert: {
          conta_destino_id: string
          conta_origem_id: string
          created_at?: string
          criado_por?: string | null
          data?: string
          descricao?: string | null
          id?: string
          valor: number
        }
        Update: {
          conta_destino_id?: string
          conta_origem_id?: string
          created_at?: string
          criado_por?: string | null
          data?: string
          descricao?: string | null
          id?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "transferencias_contas_conta_destino_id_fkey"
            columns: ["conta_destino_id"]
            isOneToOne: false
            referencedRelation: "contas_bancarias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transferencias_contas_conta_destino_id_fkey"
            columns: ["conta_destino_id"]
            isOneToOne: false
            referencedRelation: "v_saldos_contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transferencias_contas_conta_origem_id_fkey"
            columns: ["conta_origem_id"]
            isOneToOne: false
            referencedRelation: "contas_bancarias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transferencias_contas_conta_origem_id_fkey"
            columns: ["conta_origem_id"]
            isOneToOne: false
            referencedRelation: "v_saldos_contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transferencias_contas_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transferencias_contas_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "transferencias_contas_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      validacoes_titularidade_pix: {
        Row: {
          chave_pix: string
          cpf_cnpj_cadastrado: string | null
          cpf_cnpj_retornado_dict: string | null
          created_at: string
          destinatario_id: string
          id: string
          tipo_destinatario: string
          validado: boolean
          validado_em: string | null
        }
        Insert: {
          chave_pix: string
          cpf_cnpj_cadastrado?: string | null
          cpf_cnpj_retornado_dict?: string | null
          created_at?: string
          destinatario_id: string
          id?: string
          tipo_destinatario: string
          validado?: boolean
          validado_em?: string | null
        }
        Update: {
          chave_pix?: string
          cpf_cnpj_cadastrado?: string | null
          cpf_cnpj_retornado_dict?: string | null
          created_at?: string
          destinatario_id?: string
          id?: string
          tipo_destinatario?: string
          validado?: boolean
          validado_em?: string | null
        }
        Relationships: []
      }
      veiculos: {
        Row: {
          eh_teste: boolean
          ano: number | null
          aprovacao_em: string | null
          aprovacao_hash: string | null
          aprovacao_motivo: string | null
          aprovacao_origem: string | null
          aprovacao_por: string | null
          aprovacao_status: string
          ativo: boolean
          capacidade_carga: number | null
          chassi: string | null
          combustivel: string | null
          cor: string | null
          created_at: string
          crlv_exercicio: number | null
          crlv_extraido_por_ia: boolean
          crlv_foto_url: string | null
          crlv_preenchido_manualmente: boolean
          deleted_at: string | null
          e_reboque: boolean
          id: string
          is_veiculo_proprio: boolean
          marca_modelo: string | null
          placa: string
          potencia_cv: number | null
          quantidade_eixos: number | null
          quantidade_pneus: number | null
          rastreador_ativo: boolean
          rastreador_identificador: string | null
          rastreador_instalado_em: string | null
          rastreador_tipo: string
          renavam: string
          rntrc_numero: string | null
          rntrc_status: string | null
          rntrc_validade: string | null
          seguro_veiculo_apolice_numero: string | null
          seguro_veiculo_seguradora: string | null
          seguro_veiculo_vencimento: string | null
          tara_kg: number | null
          tipo_carroceria: string | null
          tipo_veiculo: string | null
          titular_id: string
          uf_licenciamento: string | null
          updated_at: string
          verificacao: Json
          verificado_em: string | null
        }
        Insert: {
          eh_teste?: boolean
          ano?: number | null
          aprovacao_em?: string | null
          aprovacao_hash?: string | null
          aprovacao_motivo?: string | null
          aprovacao_origem?: string | null
          aprovacao_por?: string | null
          aprovacao_status?: string
          ativo?: boolean
          capacidade_carga?: number | null
          chassi?: string | null
          combustivel?: string | null
          cor?: string | null
          created_at?: string
          crlv_exercicio?: number | null
          crlv_extraido_por_ia?: boolean
          crlv_foto_url?: string | null
          crlv_preenchido_manualmente?: boolean
          deleted_at?: string | null
          e_reboque?: boolean
          id?: string
          is_veiculo_proprio?: boolean
          marca_modelo?: string | null
          placa: string
          potencia_cv?: number | null
          quantidade_eixos?: number | null
          quantidade_pneus?: number | null
          rastreador_ativo?: boolean
          rastreador_identificador?: string | null
          rastreador_instalado_em?: string | null
          rastreador_tipo?: string
          renavam: string
          rntrc_numero?: string | null
          rntrc_status?: string | null
          rntrc_validade?: string | null
          seguro_veiculo_apolice_numero?: string | null
          seguro_veiculo_seguradora?: string | null
          seguro_veiculo_vencimento?: string | null
          tara_kg?: number | null
          tipo_carroceria?: string | null
          tipo_veiculo?: string | null
          titular_id: string
          uf_licenciamento?: string | null
          updated_at?: string
          verificacao?: Json
          verificado_em?: string | null
        }
        Update: {
          eh_teste?: boolean
          ano?: number | null
          aprovacao_em?: string | null
          aprovacao_hash?: string | null
          aprovacao_motivo?: string | null
          aprovacao_origem?: string | null
          aprovacao_por?: string | null
          aprovacao_status?: string
          ativo?: boolean
          capacidade_carga?: number | null
          chassi?: string | null
          combustivel?: string | null
          cor?: string | null
          created_at?: string
          crlv_exercicio?: number | null
          crlv_extraido_por_ia?: boolean
          crlv_foto_url?: string | null
          crlv_preenchido_manualmente?: boolean
          deleted_at?: string | null
          e_reboque?: boolean
          id?: string
          is_veiculo_proprio?: boolean
          marca_modelo?: string | null
          placa?: string
          potencia_cv?: number | null
          quantidade_eixos?: number | null
          quantidade_pneus?: number | null
          rastreador_ativo?: boolean
          rastreador_identificador?: string | null
          rastreador_instalado_em?: string | null
          rastreador_tipo?: string
          renavam?: string
          rntrc_numero?: string | null
          rntrc_status?: string | null
          rntrc_validade?: string | null
          seguro_veiculo_apolice_numero?: string | null
          seguro_veiculo_seguradora?: string | null
          seguro_veiculo_vencimento?: string | null
          tara_kg?: number | null
          tipo_carroceria?: string | null
          tipo_veiculo?: string | null
          titular_id?: string
          uf_licenciamento?: string | null
          updated_at?: string
          verificacao?: Json
          verificado_em?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "veiculos_aprovacao_por_fkey"
            columns: ["aprovacao_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "veiculos_aprovacao_por_fkey"
            columns: ["aprovacao_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "veiculos_aprovacao_por_fkey"
            columns: ["aprovacao_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "veiculos_titular_id_fkey"
            columns: ["titular_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "veiculos_titular_id_fkey"
            columns: ["titular_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "veiculos_titular_id_fkey"
            columns: ["titular_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      vinculos_agenciador_motorista: {
        Row: {
          agenciador_id: string
          created_at: string
          id: string
          motorista_id: string
          resolvido_em: string | null
          status: Database["public"]["Enums"]["status_vinculo_agenciador"]
        }
        Insert: {
          agenciador_id: string
          created_at?: string
          id?: string
          motorista_id: string
          resolvido_em?: string | null
          status?: Database["public"]["Enums"]["status_vinculo_agenciador"]
        }
        Update: {
          agenciador_id?: string
          created_at?: string
          id?: string
          motorista_id?: string
          resolvido_em?: string | null
          status?: Database["public"]["Enums"]["status_vinculo_agenciador"]
        }
        Relationships: [
          {
            foreignKeyName: "vinculos_agenciador_motorista_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vinculos_agenciador_motorista_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "vinculos_agenciador_motorista_agenciador_id_fkey"
            columns: ["agenciador_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "vinculos_agenciador_motorista_motorista_id_fkey"
            columns: ["motorista_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vinculos_agenciador_motorista_motorista_id_fkey"
            columns: ["motorista_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "vinculos_agenciador_motorista_motorista_id_fkey"
            columns: ["motorista_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      fornecedores_fiscais: {
        Row: {
          id: string
          nome: string
          atende: string[]
          ativo: boolean
          ambiente: string
          adaptador: string
          conta: string | null
          created_at: string
        }
        Insert: {
          id: string
          nome: string
          atende: string[]
          ativo?: boolean
          ambiente?: string
          adaptador: string
          conta?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          nome?: string
          atende?: string[]
          ativo?: boolean
          ambiente?: string
          adaptador?: string
          conta?: string | null
          created_at?: string
        }
        Relationships: []
      }
      operacao_fornecedores: {
        Row: {
          id: string
          operacao_id: string
          tipo: string
          fornecedor_id: string
          escolhido_por: string | null
          escolhido_em: string
        }
        Insert: {
          id?: string
          operacao_id: string
          tipo: string
          fornecedor_id: string
          escolhido_por?: string | null
          escolhido_em?: string
        }
        Update: {
          id?: string
          operacao_id?: string
          tipo?: string
          fornecedor_id?: string
          escolhido_por?: string | null
          escolhido_em?: string
        }
        Relationships: []
      }
      repom_operacoes: {
        Row: {
          id: string
          operacao_id: string
          tipo: string
          ambiente: string
          estado: string
          tentativa: number
          chave_externa: string
          codigo_viagem: string | null
          codigo_viagem_repom: string | null
          idvpo: string | null
          codigo_contrato: string | null
          ciot: string | null
          operation_key: string | null
          valor: number | null
          payload_sanitizado: Json | null
          resposta_sanitizada: Json | null
          erro: string | null
          confirmado_por: string | null
          confirmado_em: string | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          operacao_id: string
          tipo: string
          ambiente: string
          estado: string
          tentativa?: number
          chave_externa: string
          codigo_viagem?: string | null
          codigo_viagem_repom?: string | null
          idvpo?: string | null
          codigo_contrato?: string | null
          ciot?: string | null
          operation_key?: string | null
          valor?: number | null
          payload_sanitizado?: Json | null
          resposta_sanitizada?: Json | null
          erro?: string | null
          confirmado_por?: string | null
          confirmado_em?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          operacao_id?: string
          tipo?: string
          ambiente?: string
          estado?: string
          tentativa?: number
          chave_externa?: string
          codigo_viagem?: string | null
          codigo_viagem_repom?: string | null
          idvpo?: string | null
          codigo_contrato?: string | null
          ciot?: string | null
          operation_key?: string | null
          valor?: number | null
          payload_sanitizado?: Json | null
          resposta_sanitizada?: Json | null
          erro?: string | null
          confirmado_por?: string | null
          confirmado_em?: string | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: []
      }
      repom_registros_manuais: {
        Row: {
          id: string
          operacao_id: string
          tipo: string
          idvpo: string | null
          codigo_viagem: string | null
          valor: number | null
          ciot: string | null
          data_pagamento: string | null
          comprovante_path: string | null
          registrado_por: string | null
          registrado_em: string
        }
        Insert: {
          id?: string
          operacao_id: string
          tipo: string
          idvpo?: string | null
          codigo_viagem?: string | null
          valor?: number | null
          ciot?: string | null
          data_pagamento?: string | null
          comprovante_path?: string | null
          registrado_por?: string | null
          registrado_em?: string
        }
        Update: {
          id?: string
          operacao_id?: string
          tipo?: string
          idvpo?: string | null
          codigo_viagem?: string | null
          valor?: number | null
          ciot?: string | null
          data_pagamento?: string | null
          comprovante_path?: string | null
          registrado_por?: string | null
          registrado_em?: string
        }
        Relationships: []
      }
      repom_saldo_manual: {
        Row: {
          id: string
          conta: string
          ambiente: string
          valor: number
          informado_por: string
          informado_por_pessoa: string | null
          informado_em: string
        }
        Insert: {
          id?: string
          conta: string
          ambiente?: string
          valor: number
          informado_por: string
          informado_por_pessoa?: string | null
          informado_em?: string
        }
        Update: {
          id?: string
          conta?: string
          ambiente?: string
          valor?: number
          informado_por?: string
          informado_por_pessoa?: string | null
          informado_em?: string
        }
        Relationships: []
      }
      vpo_requisicoes: {
        Row: {
          acao: string
          ambiente: string
          criado_em: string
          criado_por: string | null
          erro: string | null
          http_status: number | null
          id: string
          id_recibo: string | null
          id_vpo_antt: string | null
          idempotency_key: string
          numero_viagem: string | null
          operacao_id: string
          request_json: Json | null
          response_json: Json | null
          total_viagem: number | null
        }
        Insert: {
          acao: string
          ambiente: string
          criado_em?: string
          criado_por?: string | null
          erro?: string | null
          http_status?: number | null
          id?: string
          id_recibo?: string | null
          id_vpo_antt?: string | null
          idempotency_key: string
          numero_viagem?: string | null
          operacao_id: string
          request_json?: Json | null
          response_json?: Json | null
          total_viagem?: number | null
        }
        Update: {
          acao?: string
          ambiente?: string
          criado_em?: string
          criado_por?: string | null
          erro?: string | null
          http_status?: number | null
          id?: string
          id_recibo?: string | null
          id_vpo_antt?: string | null
          idempotency_key?: string
          numero_viagem?: string | null
          operacao_id?: string
          request_json?: Json | null
          response_json?: Json | null
          total_viagem?: number | null
        }
        Relationships: []
      }
      saude_fiscal_achados: {
        Row: {
          criado_em: string
          gravidade: string
          id: string
          mensagem: string
          operacao_id: string | null
          resolvido_em: string | null
          robo: string
        }
        Insert: {
          criado_em?: string
          gravidade: string
          id?: string
          mensagem: string
          operacao_id?: string | null
          resolvido_em?: string | null
          robo: string
        }
        Update: {
          criado_em?: string
          gravidade?: string
          id?: string
          mensagem?: string
          operacao_id?: string | null
          resolvido_em?: string | null
          robo?: string
        }
        Relationships: []
      }
    }
    Views: {
      pontuacao_saldo: {
        Row: {
          papel: Database["public"]["Enums"]["papel_pessoa"] | null
          pessoa_id: string | null
          saldo: number | null
          sem_historico: boolean | null
          titular_id: string | null
          total_eventos: number | null
        }
        Relationships: [
          {
            foreignKeyName: "pessoas_titular_id_fkey"
            columns: ["titular_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pessoas_titular_id_fkey"
            columns: ["titular_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "pessoas_titular_id_fkey"
            columns: ["titular_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      v_alertas_ciot: {
        Row: {
          codigo: string | null
          gravidade: string | null
          limite: string | null
          mensagem: string | null
          operacao_id: string | null
        }
        Relationships: []
      }
      v_checklist_prontidao: {
        Row: {
          ambiente_fiscal: string | null
          apolice_teto: number | null
          averbacao_status:
            | Database["public"]["Enums"]["status_averbacao"]
            | null
          bloqueio_fiscal: boolean | null
          bloqueio_fiscal_motivo: string | null
          carga_complexa: boolean | null
          carga_complexa_eixo1_perigosa: boolean | null
          carga_complexa_eixo2_superdimensionada: boolean | null
          carga_complexa_eixo3_seguro_excedido: boolean | null
          cidade_destino: string | null
          cidade_origem: string | null
          ciot_status:
            | Database["public"]["Enums"]["status_documento_fiscal"]
            | null
          cotacao_id: string | null
          cte_erro: string | null
          cte_numero: string | null
          cte_status:
            | Database["public"]["Enums"]["status_documento_fiscal"]
            | null
          destinatario_bairro: string | null
          destinatario_cep: string | null
          destinatario_cidade: string | null
          destinatario_complemento: string | null
          destinatario_email: string | null
          destinatario_logradouro: string | null
          destinatario_numero: string | null
          destinatario_telefone: string | null
          destinatario_uf: string | null
          eixos_cotados: number | null
          emitente_cnpj: string | null
          emitente_ie: string | null
          emitente_razao_social: string | null
          excede_teto_seguro: boolean | null
          forma_pagamento_tipo:
            | Database["public"]["Enums"]["tipo_pagamento_prazo"]
            | null
          frete_motorista: number | null
          ie_configurada: boolean | null
          mdfe_erro: string | null
          mdfe_numero: string | null
          mdfe_status:
            | Database["public"]["Enums"]["status_documento_fiscal"]
            | null
          meio_pagamento: Database["public"]["Enums"]["meio_pagamento"] | null
          motorista_cpf: string | null
          motorista_id: string | null
          motorista_nome: string | null
          motorista_rntrc_ativo: boolean | null
          motorista_rntrc_numero: string | null
          natureza_operacao: string | null
          nf_chave_acesso: string | null
          nf_destinatario_cnpj: string | null
          nf_destinatario_razao_social: string | null
          nf_remetente_cnpj: string | null
          nf_remetente_razao_social: string | null
          numero_ciot: string | null
          operacao_id: string | null
          parametros_fiscais_id: string | null
          piso_antt_calculado: number | null
          placa: string | null
          quantidade_eixos: number | null
          rastreio_exigido: boolean | null
          rastreio_status:
            | Database["public"]["Enums"]["status_documento_fiscal"]
            | null
          status_operacao: Database["public"]["Enums"]["status_operacao"] | null
          tipo_carga: string | null
          uf_destino: string | null
          uf_origem: string | null
          valor_adiantamento: number | null
          valor_declarado_nfe: number | null
          valor_nf: number | null
          valor_total_cotacao: number | null
          veiculo_id: string | null
          veiculo_rntrc_ativo: boolean | null
          veiculo_rntrc_numero: string | null
        }
        Relationships: []
      }
      v_cotacao_saldo: {
        Row: {
          cargas_abertas: number | null
          cargas_total: number | null
          cotacao_id: string | null
          tipo_cotacao: string | null
        }
        Insert: {
          cargas_abertas?: never
          cargas_total?: never
          cotacao_id?: string | null
          tipo_cotacao?: string | null
        }
        Update: {
          cargas_abertas?: never
          cargas_total?: never
          cotacao_id?: string | null
          tipo_cotacao?: string | null
        }
        Relationships: []
      }
      v_faturas: {
        Row: {
          boleto_documento_id: string | null
          cancelada_motivo: string | null
          cliente_cnpj: string | null
          cliente_cpf: string | null
          cliente_email: string | null
          cliente_id: string | null
          cliente_nome: string | null
          cliente_whatsapp: string | null
          cotacao_id: string | null
          created_at: string | null
          criado_por: string | null
          data_emissao: string | null
          data_pagamento: string | null
          data_vencimento: string | null
          enviada_em: string | null
          forma_cobranca: string | null
          id: string | null
          linha_digitavel: string | null
          numero: number | null
          observacoes: string | null
          operacao_id: string | null
          pix_copia_cola: string | null
          pix_txid: string | null
          qtd_lancamentos: number | null
          saldo_aberto: number | null
          situacao: string | null
          status: Database["public"]["Enums"]["status_fatura"] | null
          updated_at: string | null
          valor_total: number | null
        }
        Relationships: [
          {
            foreignKeyName: "faturas_boleto_documento_id_fkey"
            columns: ["boleto_documento_id"]
            isOneToOne: false
            referencedRelation: "documentos_financeiros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faturas_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faturas_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "v_protesto_cliente"
            referencedColumns: ["cliente_id"]
          },
          {
            foreignKeyName: "faturas_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "v_qualidade_cliente"
            referencedColumns: ["cliente_id"]
          },
          {
            foreignKeyName: "faturas_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "cotacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faturas_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["cotacao_id"]
          },
          {
            foreignKeyName: "faturas_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "v_cotacao_saldo"
            referencedColumns: ["cotacao_id"]
          },
          {
            foreignKeyName: "faturas_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faturas_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "faturas_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "faturas_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faturas_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "faturas_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
        ]
      }
      v_fila_do_dia: {
        Row: {
          id: string | null
          criado_em: string | null
          atualizado_em: string | null
          nome: string | null
          empresa: string | null
          cnpj: string | null
          tipo_pessoa: string | null
          whatsapp: string | null
          email: string | null
          origem_cidade: string | null
          origem_uf: string | null
          destino_cidade: string | null
          destino_uf: string | null
          veiculo: string | null
          mensagem: string | null
          origem: string | null
          gclid: string | null
          utm_source: string | null
          utm_medium: string | null
          utm_campaign: string | null
          utm_term: string | null
          utm_content: string | null
          pagina: string | null
          status: string | null
          motivo_perda: string | null
          responsavel_id: string | null
          proxima_acao: string | null
          proxima_acao_em: string | null
          primeiro_contato_em: string | null
          cliente_id: string | null
          acao_vencida: boolean | null
          sem_contato: boolean | null
        }
        Relationships: []
      }
      v_frete_pago_parceiro: {
        Row: {
          competencia: string | null
          frete: number | null
          operacao_id: string | null
          pago_em: string | null
          parceiro_id: string | null
          tem_nota: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "lancamentos_financeiros_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_pessoa_id_fkey"
            columns: ["parceiro_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_pessoa_id_fkey"
            columns: ["parceiro_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_pessoa_id_fkey"
            columns: ["parceiro_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      v_historico_pagamento_cliente: {
        Row: {
          atraso_confirmacao_obs: string | null
          atraso_confirmado_banco: boolean | null
          boleto_emitido_em: string | null
          cliente_id: string | null
          dias_atraso: number | null
          fatura_id: string | null
          numero: number | null
          operacao_id: string | null
          pago_em: string | null
          prazo_dias: number | null
          situacao_pagamento: string | null
          status: Database["public"]["Enums"]["status_fatura"] | null
          valor_total: number | null
          vencimento: string | null
          vencimento_efetivo: string | null
        }
        Insert: {
          atraso_confirmacao_obs?: string | null
          atraso_confirmado_banco?: boolean | null
          boleto_emitido_em?: never
          cliente_id?: string | null
          dias_atraso?: never
          fatura_id?: string | null
          numero?: number | null
          operacao_id?: string | null
          pago_em?: never
          prazo_dias?: never
          situacao_pagamento?: never
          status?: Database["public"]["Enums"]["status_fatura"] | null
          valor_total?: number | null
          vencimento?: string | null
          vencimento_efetivo?: never
        }
        Update: {
          atraso_confirmacao_obs?: string | null
          atraso_confirmado_banco?: boolean | null
          boleto_emitido_em?: never
          cliente_id?: string | null
          dias_atraso?: never
          fatura_id?: string | null
          numero?: number | null
          operacao_id?: string | null
          pago_em?: never
          prazo_dias?: never
          situacao_pagamento?: never
          status?: Database["public"]["Enums"]["status_fatura"] | null
          valor_total?: number | null
          vencimento?: string | null
          vencimento_efetivo?: never
        }
        Relationships: [
          {
            foreignKeyName: "faturas_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faturas_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "v_protesto_cliente"
            referencedColumns: ["cliente_id"]
          },
          {
            foreignKeyName: "faturas_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "v_qualidade_cliente"
            referencedColumns: ["cliente_id"]
          },
          {
            foreignKeyName: "faturas_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "faturas_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "faturas_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
        ]
      }
      v_inss_retido_mensal: {
        Row: {
          base: number | null
          competencia: string | null
          frete_bruto: number | null
          inss_retido: number | null
          operacao_ids: string[] | null
          operacoes: number | null
          parceiro_cpf: string | null
          parceiro_id: string | null
          parceiro_nome: string | null
          vencimento: string | null
        }
        Relationships: [
          {
            foreignKeyName: "condicoes_pagamento_operacao_parceiro_id_fkey"
            columns: ["parceiro_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "condicoes_pagamento_operacao_parceiro_id_fkey"
            columns: ["parceiro_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "condicoes_pagamento_operacao_parceiro_id_fkey"
            columns: ["parceiro_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      v_lancamentos: {
        Row: {
          ajustado_manualmente: boolean | null
          cancelado_em: string | null
          cancelado_motivo: string | null
          categoria_codigo: string | null
          categoria_grupo: string | null
          categoria_id: string | null
          categoria_nome: string | null
          chave_pix_destino: string | null
          cliente_id: string | null
          competencia: string | null
          conta_bancaria_id: string | null
          contraparte: string | null
          contraparte_doc: string | null
          contraparte_documento: string | null
          contraparte_email: string | null
          contraparte_nome: string | null
          contraparte_pix: string | null
          contraparte_whatsapp: string | null
          cotacao_id: string | null
          created_at: string | null
          criado_por: string | null
          dados_bancarios_alterados_em: string | null
          data_emissao: string | null
          data_pagamento: string | null
          data_vencimento: string | null
          data_vencimento_original: string | null
          desconto: number | null
          descricao: string | null
          dias_atraso: number | null
          fatura_id: string | null
          fatura_numero: number | null
          forma_pagamento: string | null
          fornecedor_id: string | null
          id: string | null
          juros_multa: number | null
          linha_digitavel: string | null
          numero_documento: string | null
          observacoes: string | null
          operacao_id: string | null
          origem: string | null
          origem_chave: string | null
          parcela_numero: number | null
          parcela_total: number | null
          pessoa_id: string | null
          pix_copia_cola: string | null
          qtd_documentos: number | null
          recorrencia_id: string | null
          saldo_aberto: number | null
          situacao: string | null
          status: string | null
          tipo: string | null
          updated_at: string | null
          valor: number | null
          valor_pago: number | null
          vencimento_estimado: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "lanc_fin_recorrencia_fk"
            columns: ["recorrencia_id"]
            isOneToOne: false
            referencedRelation: "recorrencias_financeiras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_categoria_id_fkey"
            columns: ["categoria_id"]
            isOneToOne: false
            referencedRelation: "categorias_financeiras"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "v_protesto_cliente"
            referencedColumns: ["cliente_id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "v_qualidade_cliente"
            referencedColumns: ["cliente_id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_conta_bancaria_id_fkey"
            columns: ["conta_bancaria_id"]
            isOneToOne: false
            referencedRelation: "contas_bancarias"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_conta_bancaria_id_fkey"
            columns: ["conta_bancaria_id"]
            isOneToOne: false
            referencedRelation: "v_saldos_contas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "cotacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["cotacao_id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_cotacao_id_fkey"
            columns: ["cotacao_id"]
            isOneToOne: false
            referencedRelation: "v_cotacao_saldo"
            referencedColumns: ["cotacao_id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_criado_por_fkey"
            columns: ["criado_por"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_fatura_id_fkey"
            columns: ["fatura_id"]
            isOneToOne: false
            referencedRelation: "faturas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_fatura_id_fkey"
            columns: ["fatura_id"]
            isOneToOne: false
            referencedRelation: "v_faturas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_fatura_id_fkey"
            columns: ["fatura_id"]
            isOneToOne: false
            referencedRelation: "v_historico_pagamento_cliente"
            referencedColumns: ["fatura_id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_fornecedor_id_fkey"
            columns: ["fornecedor_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "operacoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_operacao_id_fkey"
            columns: ["operacao_id"]
            isOneToOne: false
            referencedRelation: "v_resultado_operacoes"
            referencedColumns: ["operacao_id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_pessoa_id_fkey"
            columns: ["pessoa_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      v_notas_parceiro_pendentes: {
        Row: {
          competencia: string | null
          frete_total: number | null
          operacao_ids: string[] | null
          operacoes: number | null
          parceiro_celular: string | null
          parceiro_cnpj: string | null
          parceiro_cpf: string | null
          parceiro_id: string | null
          parceiro_nome: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lancamentos_financeiros_pessoa_id_fkey"
            columns: ["parceiro_id"]
            isOneToOne: false
            referencedRelation: "pessoas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_pessoa_id_fkey"
            columns: ["parceiro_id"]
            isOneToOne: false
            referencedRelation: "pontuacao_saldo"
            referencedColumns: ["pessoa_id"]
          },
          {
            foreignKeyName: "lancamentos_financeiros_pessoa_id_fkey"
            columns: ["parceiro_id"]
            isOneToOne: false
            referencedRelation: "v_checklist_prontidao"
            referencedColumns: ["motorista_id"]
          },
        ]
      }
      v_pendencias_painel: {
        Row: {
          gravidade: string | null
          grupo: string | null
          modulo: string | null
          ref_id: string | null
          ref_tipo: string | null
          titulo: string | null
        }
        Relationships: []
      }
      v_protesto_cliente: {
        Row: {
          cliente_id: string | null
          consultado_em: string | null
          custo_centavos: number | null
          dias_desde_consulta: number | null
          selo: string | null
          tem_protesto: boolean | null
        }
        Relationships: []
      }
      v_qualidade_cliente: {
        Row: {
          atraso_medio_dias: number | null
          cliente: string | null
          cliente_id: string | null
          custo_do_prazo: number | null
          faturas: number | null
          faturas_com_atraso: number | null
          faturas_em_dia: number | null
          leitura: string | null
          lucro_gerado: number | null
          lucro_liquido: number | null
          lucro_medio_operacao: number | null
          maior_atraso_dias: number | null
          operacoes: number | null
          pct_lucro_consumido_pelo_prazo: number | null
          prazo_medio_dias: number | null
          valor_em_atraso: number | null
        }
        Relationships: []
      }
      v_resultado_operacoes: {
        Row: {
          a_pagar: number | null
          a_receber: number | null
          cliente_id: string | null
          cliente_nome: string | null
          created_at: string | null
          custos_reais: number | null
          entregue_em: string | null
          imposto_estimado: number | null
          imposto_previsto: number | null
          lucro_previsto: number | null
          lucro_real: number | null
          margem_prevista: number | null
          margem_real: number | null
          operacao_id: string | null
          pago: number | null
          recebido: number | null
          receita_prevista: number | null
          receita_real: number | null
          rota: string | null
          status: Database["public"]["Enums"]["status_operacao"] | null
        }
        Relationships: [
          {
            foreignKeyName: "operacoes_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operacoes_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "v_protesto_cliente"
            referencedColumns: ["cliente_id"]
          },
          {
            foreignKeyName: "operacoes_cliente_id_fkey"
            columns: ["cliente_id"]
            isOneToOne: false
            referencedRelation: "v_qualidade_cliente"
            referencedColumns: ["cliente_id"]
          },
        ]
      }
      v_saldos_contas: {
        Row: {
          agencia: string | null
          ativa: boolean | null
          banco_codigo: string | null
          banco_nome: string | null
          conta: string | null
          created_at: string | null
          id: string | null
          itens_extrato_pendentes: number | null
          nome: string | null
          padrao: boolean | null
          saldo_atual: number | null
          saldo_inicial: number | null
          saldo_inicial_em: string | null
          tipo: string | null
          ultimo_extrato_em: string | null
          ultimo_saldo_extrato: number | null
          updated_at: string | null
        }
        Insert: {
          agencia?: string | null
          ativa?: boolean | null
          banco_codigo?: string | null
          banco_nome?: string | null
          conta?: string | null
          created_at?: string | null
          id?: string | null
          itens_extrato_pendentes?: never
          nome?: string | null
          padrao?: boolean | null
          saldo_atual?: never
          saldo_inicial?: number | null
          saldo_inicial_em?: string | null
          tipo?: string | null
          ultimo_extrato_em?: never
          ultimo_saldo_extrato?: never
          updated_at?: string | null
        }
        Update: {
          agencia?: string | null
          ativa?: boolean | null
          banco_codigo?: string | null
          banco_nome?: string | null
          conta?: string | null
          created_at?: string | null
          id?: string | null
          itens_extrato_pendentes?: never
          nome?: string | null
          padrao?: boolean | null
          saldo_atual?: never
          saldo_inicial?: number | null
          saldo_inicial_em?: string | null
          tipo?: string | null
          ultimo_extrato_em?: never
          ultimo_saldo_extrato?: never
          updated_at?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      definir_fornecedor_padrao: {
        Args: { p_fornecedor: string; p_tipo: string }
        Returns: string
      }
      escolher_fornecedor_fiscal: {
        Args: { p_fornecedor: string; p_operacao: string; p_tipo: string }
        Returns: string
      }
      fornecedor_efetivo: {
        Args: { p_operacao: string; p_tipo: string }
        Returns: string
      }
      registrar_emissao_manual_repom: {
        Args: {
          p_ciot?: string | null
          p_codigo_viagem?: string | null
          p_comprovante_path?: string | null
          p_data_pagamento?: string | null
          p_idvpo?: string | null
          p_operacao: string
          p_tipo: string
          p_valor?: number | null
        }
        Returns: string
      }
      abrir_operacoes_cotacao: {
        Args: {
          p_cotacao: string
          p_destino: string
          p_juntas?: boolean
          p_quantidade: number
        }
        Returns: Json
      }
      aceitar_termo: {
        Args: { p_clausulas: Json; p_termo: string; p_user_agent: string }
        Returns: Json
      }
      aceite_vigente: {
        Args: { p_pessoa: string; p_tipo: string }
        Returns: boolean
      }
      acessos_app: {
        Args: { p_ids: string[] }
        Returns: {
          bloqueado: boolean
          email_confirmado: boolean
          email_login: string
          pessoa_id: string
          tem_login: boolean
          ultimo_login: string
        }[]
      }
      agenciador_pode_operar: {
        Args: { p_agenciador: string }
        Returns: boolean
      }
      agenciador_reativar: {
        Args: { p_agenciador: string; p_motivo: string }
        Returns: undefined
      }
      agenciador_suspender: {
        Args: { p_agenciador: string; p_motivo: string }
        Returns: undefined
      }
      alertas_conformidade_abertos: {
        Args: never
        Returns: {
          codigo: string
          detalhe: string
          operacao_id: string
          titulo: string
        }[]
      }
      alertas_conformidade_operacao: {
        Args: { p_operacao: string }
        Returns: {
          codigo: string
          detalhe: string
          revisado: boolean
          revisado_obs: string
          titulo: string
        }[]
      }
      alterar_vencimento_fatura: {
        Args: { p_fatura: string; p_vencimento: string }
        Returns: undefined
      }
      anexar_nota_parceiro: {
        Args: {
          p_arquivo_url: string
          p_competencia: string
          p_data_emissao: string
          p_numero: string
          p_operacoes: string[]
          p_parceiro: string
          p_valor: number
        }
        Returns: Json
      }
      auth_user_id_por_email: { Args: { p_email: string }; Returns: string }
      avaliar_cadastro: {
        Args: { p_aplicar?: boolean; p_pessoa: string }
        Returns: Json
      }
      base_motoristas_agenciador: {
        Args: never
        Returns: {
          motorista_id: string
          nome: string
          placa: string
          tipo_veiculo: string
          veiculo_id: string
        }[]
      }
      brl_txt: { Args: { p: number }; Returns: string }
      buscar_municipio: {
        Args: { p_cidade: string; p_uf: string }
        Returns: {
          cidade: string
          codigo_ibge: string
        }[]
      }
      cad_hash: { Args: { p_itens: Json }; Returns: string }
      cad_item: {
        Args: {
          p_codigo: string
          p_detalhe?: string
          p_nivel: string
          p_titulo: string
        }
        Returns: Json
      }
      cad_sistema: { Args: never; Returns: boolean }
      cad_status_de: { Args: { p_itens: Json }; Returns: string }
      calcular_aliquota_icms_interestadual: {
        Args: { p_uf_destino: string; p_uf_origem: string }
        Returns: number
      }
      calcular_retencao_inss: {
        Args: { p_frete: number; p_operacao: string }
        Returns: Json
      }
      calcular_vencimentos: {
        Args: { p_data_base: string; p_regra: Json; p_total: number }
        Returns: {
          parcela: number
          total_parcelas: number
          valor: number
          vencimento: string
        }[]
      }
      campos_do_cadastro: {
        Args: { p_pessoa: string; p_tipo: string }
        Returns: Json
      }
      campos_pendentes_termo: { Args: { p_termo: string }; Returns: string[] }
      cancelar_fatura: {
        Args: { p_fatura: string; p_motivo: string }
        Returns: undefined
      }
      cancelar_operacao: {
        Args: { p_motivo: string; p_operacao: string }
        Returns: Json
      }
      carga_declarada: { Args: { p_cotacao: string }; Returns: boolean }
      categoria_minima_veiculo: {
        Args: { p_capacidade: number; p_e_reboque: boolean; p_tipo: string }
        Returns: string
      }
      chave_nfe_valida: { Args: { p: string }; Returns: boolean }
      chaves_do_cadastro: { Args: { p_tipo: string }; Returns: string[] }
      checar_alocacao: { Args: { p_operacao: string }; Returns: Json }
      checar_piso_operacao: { Args: { p_operacao: string }; Returns: Json }
      checar_pre_voo: { Args: { p_operacao: string }; Returns: Json }
      ciot_origem_esperada: { Args: { p_operacao: string }; Returns: string }
      cnh_rank: { Args: { p_cat: string }; Returns: number }
      cnpj_valido: { Args: { p: string }; Returns: boolean }
      cobranca_ativa: { Args: never; Returns: boolean }
      conciliar_extrato_item: {
        Args: {
          p_desconto?: number
          p_item: string
          p_juros?: number
          p_lancamento: string
        }
        Returns: string
      }
      confirmar_pagamento_assinatura: {
        Args: { p_assinatura: string; p_conta?: string; p_data?: string }
        Returns: undefined
      }
      contrato_agenciador_em_vigor: { Args: never; Returns: boolean }
      contrato_agenciador_enviar: {
        Args: { p_hash: string; p_path: string }
        Returns: undefined
      }
      contrato_agenciador_gerar: { Args: never; Returns: Json }
      contrato_agenciador_validar: {
        Args: {
          p_aprovar: boolean
          p_conferencia: Json
          p_envio: string
          p_motivo: string
        }
        Returns: undefined
      }
      converter_pre_cotacao: { Args: { p_pre: string }; Returns: Json }
      coord_cidade: {
        Args: { p_cidade: string; p_uf: string }
        Returns: {
          lat: number
          lng: number
        }[]
      }
      cpf_valido: { Args: { p: string }; Returns: boolean }
      criar_condicao_pagamento_padrao: {
        Args: { p_operacao_id: string }
        Returns: undefined
      }
      criar_fatura: {
        Args: {
          p_forma?: string
          p_lancamentos: string[]
          p_obs?: string
          p_vencimento: string
        }
        Returns: string
      }
      criar_lancamentos: { Args: { p: Json }; Returns: string[] }
      current_papel: {
        Args: never
        Returns: Database["public"]["Enums"]["papel_pessoa"]
      }
      current_pessoa_id: { Args: never; Returns: string }
      dados_pdf_aceite: { Args: { p_aceite: string }; Returns: Json }
      decidir_cadastro: {
        Args: {
          p_alvo: string
          p_decisao: string
          p_documento_tipo?: string
          p_id: string
          p_motivo?: string
        }
        Returns: string
      }
      declarar_carga: {
        Args: { p_cotacao: string; p_dados: Json; p_user_agent: string }
        Returns: Json
      }
      detectar_documento_cliente: {
        Args: { p_ibge_destinos: string[]; p_ibge_origem: string }
        Returns: Json
      }
      detectar_documento_por_cidades: {
        Args: { p_cidade_origem: string; p_destinos: Json; p_uf_origem: string }
        Returns: Json
      }
      dia_util_anterior: {
        Args: { p: string; p_municipio_ibge?: string; p_uf?: string }
        Returns: string
      }
      distancia_km: {
        Args: { lat1: number; lat2: number; lng1: number; lng2: number }
        Returns: number
      }
      doc_norm: { Args: { p: string }; Returns: string }
      documento_da_operacao: { Args: { p_operacao: string }; Returns: Json }
      documentos_operacao_agenciador: {
        Args: { p_operacao: string }
        Returns: {
          chave_acesso: string
          emitido_em: string
          numero_documento: string
          tipo: string
          url_pdf: string
          url_xml: string
        }[]
      }
      dre: {
        Args: { p_ate: string; p_de: string; p_regime?: string }
        Returns: {
          categoria_id: string
          categoria_nome: string
          grupo: string
          mes: string
          natureza: string
          tipo: string
          valor: number
        }[]
      }
      eh_backend: { Args: never; Returns: boolean }
      eh_dia_util: {
        Args: { p: string; p_municipio_ibge?: string; p_uf?: string }
        Returns: boolean
      }
      encerrar_incidente_carga: {
        Args: { p_incidente: string; p_motivo: string }
        Returns: undefined
      }
      fin_apagar_lancamento: {
        Args: { p_estornar_baixas?: boolean; p_id: string; p_motivo: string }
        Returns: Json
      }
      fin_buscar_contraparte: { Args: { p_doc: string }; Returns: Json }
      fin_candidatos_baixa: {
        Args: {
          p_data?: string
          p_doc?: string
          p_nome?: string
          p_tipo: string
          p_valor: number
        }
        Returns: {
          contraparte: string
          data_vencimento: string
          descricao: string
          lancamento_id: string
          saldo_aberto: number
          score: number
        }[]
      }
      fin_eh_sistema: { Args: never; Returns: boolean }
      fin_exige_gestor: { Args: never; Returns: undefined }
      fin_regra_json: {
        Args: { p_codigo?: string; p_id: string }
        Returns: Json
      }
      fin_resumo_para_ia: { Args: never; Returns: Json }
      fin_sincronizar_operacao_interno: {
        Args: { p_op: string }
        Returns: undefined
      }
      fin_upsert_auto: { Args: { p: Json }; Returns: string }
      fluxo_caixa: {
        Args: { p_ate: string; p_conta?: string; p_de: string }
        Returns: {
          dia: string
          entradas_previstas: number
          entradas_realizadas: number
          saidas_previstas: number
          saidas_realizadas: number
          saldo: number
          vencidos_pagar: number
          vencidos_receber: number
        }[]
      }
      gerar_documentos_exigidos: {
        Args: { p_operacao_id: string }
        Returns: undefined
      }
      gerar_lancamentos_recorrentes: {
        Args: { p_ate?: string }
        Returns: number
      }
      get_directdata_token: { Args: never; Returns: string }
      get_focus_nfe_token: { Args: { p_ambiente: string }; Returns: string }
      get_gemini_api_key: { Args: never; Returns: string }
      get_nstech_averba_senha: { Args: never; Returns: string }
      get_repom_portal: { Args: never; Returns: Json }
      get_segredo_eventos_fiscais: { Args: never; Returns: string }
      ibge_municipio: {
        Args: { p_cidade: string; p_uf: string }
        Returns: string
      }
      importar_extrato: {
        Args: {
          p_arquivo: string
          p_conta: string
          p_formato: string
          p_itens: Json
          p_saldo_final: number
        }
        Returns: Json
      }
      indicar_motorista: {
        Args: { p_motorista: string; p_operacao: string; p_veiculo?: string }
        Returns: string
      }
      lancar_extrato_item: {
        Args: {
          p_categoria: string
          p_contraparte?: string
          p_descricao: string
          p_fornecedor?: string
          p_item: string
          p_lembrar?: boolean
          p_padrao?: string
        }
        Returns: string
      }
      lgpd_executar_exclusao: {
        Args: { p_executor: string; p_solicitacao: string }
        Returns: Json
      }
      liberar_operacao_com_ressalva: {
        Args: { p_operacao: string; p_motivo: string }
        Returns: undefined
      }
      liberar_retencao: {
        Args: { p_motivo: string; p_retencao: string }
        Returns: undefined
      }
      mapa_operacional: { Args: never; Returns: Json }
      marcar_contato_nao_enviar: {
        Args: { p_contato: string; p_motivo?: string }
        Returns: undefined
      }
      meu_contrato_agenciador: { Args: never; Returns: Json }
      meu_termo_pendente: { Args: { p_tipo?: string }; Returns: Json }
      meus_contratos: {
        Args: never
        Returns: {
          aceite_id: string
          aceito_em: string
          pdf_path: string
          titulo: string
          versao: number
          vigente: boolean
        }[]
      }
      meus_recebimentos: {
        Args: never
        Returns: {
          data_pagamento: string
          data_vencimento: string
          descricao: string
          id: string
          operacao_id: string
          rota: string
          situacao: string
          valor: number
          valor_pago: number
          vencimento_estimado: boolean
        }[]
      }
      montar_aviso_carga: {
        Args: { p_operacao: string; p_pessoa: string; p_veiculo?: string }
        Returns: {
          mensagem_id: string
          texto: string
          whatsapp: string
        }[]
      }
      motivo_nao_util: {
        Args: { p: string; p_municipio_ibge?: string; p_uf?: string }
        Returns: string
      }
      mudar_status_contrato: {
        Args: { p_agenciador: string; p_motivo: string; p_status: string }
        Returns: undefined
      }
      municipio_ibge_cliente: { Args: { p_cliente: string }; Returns: string }
      nfes_em_outra_operacao: {
        Args: { p_chaves: string[]; p_operacao: string }
        Returns: string[]
      }
      nomes_pessoas_relacionadas: {
        Args: { p_ids: string[] }
        Returns: {
          id: string
          nome: string
        }[]
      }
      norm_cidade: { Args: { p: string }; Returns: string }
      operacoes_aguardando_motorista: {
        Args: never
        Returns: {
          avisados: number
          candidatos_aptos: number
          candidatos_total: number
          criado_em: string
          destino: string
          eixos: number
          operacao_id: string
          origem: string
          peso_kg: number
        }[]
      }
      painel_conformidade: { Args: never; Returns: Json }
      painel_inicio: { Args: never; Returns: Json }
      pendencias_agenciador: {
        Args: never
        Returns: {
          gravidade: string
          ordem: number
          ref_id: string
          ref_tipo: string
          titulo: string
        }[]
      }
      peso_acima_limiar_eixo2:
        | { Args: { p_peso_kg: number }; Returns: boolean }
        | { Args: { p_eixos: number; p_peso_kg: number }; Returns: boolean }
      pessoa_por_documento: {
        Args: { p_doc: string }
        Returns: {
          auth_user_id: string
          email: string
          id: string
          nome: string
          papel: string
          status: string
        }[]
      }
      possiveis_duplicados: {
        Args: {
          p_documento?: string
          p_fornecedor?: string
          p_linha?: string
          p_numero?: string
          p_tipo: string
          p_valor: number
          p_vencimento: string
        }
        Returns: {
          data_vencimento: string
          descricao: string
          id: string
          motivo: string
          status: string
          valor: number
        }[]
      }
      prorrogar_retencao: {
        Args: { p_dias: number; p_motivo: string; p_retencao: string }
        Returns: undefined
      }
      proxima_mensagem_disparo: {
        Args: { p_contato: string }
        Returns: {
          id: string
          texto: string
        }[]
      }
      proximo_dia_util:
        | { Args: { p: string }; Returns: string }
        | {
            Args: { p: string; p_municipio_ibge: string; p_uf?: string }
            Returns: string
          }
      publicar_termo: { Args: { p_termo: string }; Returns: undefined }
      reabrir_cotacao: { Args: { p_cotacao: string }; Returns: undefined }
      reativar_contato: { Args: { p_contato: string }; Returns: undefined }
      reativar_prestador: {
        Args: { p_motivo: string; p_pessoa: string }
        Returns: undefined
      }
      reavaliar_cadastro: {
        Args: { p_aplicar?: boolean; p_pessoa: string }
        Returns: Json
      }
      reavaliar_meu_cadastro: { Args: never; Returns: Json }
      reavaliar_vencimentos: { Args: never; Returns: number }
      recalcular_documento_operacao: {
        Args: { p_operacao: string }
        Returns: undefined
      }
      recalcular_fatura: { Args: { p_id: string }; Returns: undefined }
      recalcular_lancamento: { Args: { p_id: string }; Returns: undefined }
      registrar_aviso_carga: {
        Args: {
          p_mensagem: string
          p_operacao: string
          p_pessoa: string
          p_texto_final: string
          p_veiculo: string
        }
        Returns: undefined
      }
      registrar_baixa: { Args: { p: Json }; Returns: string }
      registrar_consentimento_antecedentes: {
        Args: { p_aceito: boolean }
        Returns: undefined
      }
      registrar_dossie_incidente: {
        Args: { p_hash: string; p_incidente: string; p_path: string }
        Returns: undefined
      }
      registrar_envio_whatsapp: {
        Args: { p_contato: string; p_mensagem: string; p_texto_final: string }
        Returns: undefined
      }
      registrar_incidente_carga: {
        Args: { p_descricao: string; p_operacao: string }
        Returns: string
      }
      registrar_meu_cadastro: { Args: { p: Json }; Returns: string }
      registrar_pdf_aceite: {
        Args: { p_aceite: string; p_hash: string; p_path: string }
        Returns: undefined
      }
      renderizar_termo: {
        Args: { p_pessoa: string; p_termo: string }
        Returns: string
      }
      resetar_conferencia_por_alocacao: {
        Args: { p_motivo: string; p_operacao_id: string }
        Returns: undefined
      }
      resolver_indicacao_motorista: {
        Args: { p_aceitar: boolean; p_indicacao: string; p_motivo?: string }
        Returns: undefined
      }
      reter_para_apuracao: {
        Args: {
          p_alvo: string
          p_comissao: string
          p_incidente?: string
          p_motivo: string
          p_operacao: string
        }
        Returns: string
      }
      revisar_alerta_conformidade: {
        Args: { p_codigo: string; p_observacao: string; p_operacao: string }
        Returns: undefined
      }
      revogar_sessoes_usuario: { Args: { p_uid: string }; Returns: undefined }
      salvar_custos_adicionais_cotacao: {
        Args: { p_cotacao_id: string; p_itens: Json }
        Returns: undefined
      }
      sincronizar_financeiro_operacao: {
        Args: { p_op: string }
        Returns: undefined
      }
      sincronizar_imposto_mes: { Args: { p_mes: string }; Returns: undefined }
      situacao_sinal: {
        Args: { p_perigosa: boolean; p_ultima: string }
        Returns: string
      }
      so_digitos: { Args: { p: string }; Returns: string }
      somar_dias_uteis: {
        Args: { p_data: string; p_dias: number }
        Returns: string
      }
      sugerir_conciliacao: { Args: { p_extrato?: string }; Returns: number }
      sugerir_pedagio: {
        Args: {
          p_cidade_destino: string
          p_cidade_origem: string
          p_eixos: number
          p_uf_destino: string
          p_uf_origem: string
        }
        Returns: Json
      }
      sugerir_valor_mercadoria: {
        Args: {
          p_cidade_destino?: string
          p_cidade_origem?: string
          p_cliente: string
        }
        Returns: Json
      }
      sugerir_vencimento: {
        Args: {
          p_emissao: string
          p_municipio_ibge?: string
          p_prazo_dias: number
          p_uf?: string
        }
        Returns: Json
      }
      sugestoes_motoristas_operacao: {
        Args: { p_operacao: string }
        Returns: {
          alertas: string[]
          apto: boolean
          capacidade_carga: number
          cidade: string
          ja_avisado_em: string
          nome: string
          online: boolean
          perfil_confirmado: boolean
          pessoa_id: string
          pontuacao: number
          tipo_veiculo: string
          uf: string
          veiculo_id: string
          whatsapp: string
        }[]
      }
      sync_contato_com_pessoa: {
        Args: { p_pessoa: string }
        Returns: undefined
      }
      termo_publicado: { Args: { p_tipo: string }; Returns: string }
      texto_para_hash: {
        Args: { p_pessoa: string; p_termo: string }
        Returns: string
      }
      textos_declaracao_carga: { Args: never; Returns: Json }
      titular_da_operacao: { Args: { p_operacao: string }; Returns: string }
      transferencia_extrato_item: {
        Args: { p_item: string; p_outra_conta: string }
        Returns: string
      }
      try_date: { Args: { p: string }; Returns: string }
      unaccent_safe: { Args: { p: string }; Returns: string }
      validar_sync_secret: { Args: { p_secret: string }; Returns: boolean }
      valor_acima_teto_seguro: { Args: { p_valor: number }; Returns: boolean }
      vencimento_parcela: {
        Args: { p_data_base: string; p_parcela: Json; p_regra: Json }
        Returns: string
      }
      vincular_documento_lancamento: {
        Args: {
          p_atualizar?: boolean
          p_documento: string
          p_lancamento: string
        }
        Returns: undefined
      }
    }
    Enums: {
      canal_notificacao: "push" | "whatsapp" | "email" | "sms"
      etapa_checklist:
        | "carregamento"
        | "descarga"
        | "carga_patio"
        | "canhoto"
        | "nota_fiscal_assinada"
      fonte_gps: "app_celular" | "wialon"
      meio_pagamento: "transferencia" | "pix" | "ipef"
      origem_operacao: "rbr_direta" | "agenciador" | "motorista_manual"
      papel_pessoa:
        | "titular_motorista"
        | "condutor"
        | "agenciador"
        | "gestor_rbr"
        | "prestador_parceiro"
      sinal_pontuacao: "positivo" | "negativo"
      status_aet:
        | "nao_solicitada"
        | "protocolada"
        | "emitida"
        | "negada"
        | "vencida"
      status_assinatura:
        | "ativa"
        | "inadimplente"
        | "bloqueada"
        | "cancelada"
        | "encerrado_por_motorista"
        | "suspenso_por_rbr"
        | "aguardando_confirmacao"
      status_averbacao: "em_analise" | "aprovada" | "recusada"
      status_ciclo_vida:
        | "ativo"
        | "inativo"
        | "anonimizado_retencao_fiscal"
        | "excluido"
      status_comissao_agenciador: "pendente" | "creditado"
      status_contestacao:
        | "pendente"
        | "em_analise"
        | "aceita"
        | "negada"
        | "reduzida"
      status_cotacao: "rascunho" | "enviada" | "convertida" | "perdida"
      status_documento_fiscal:
        | "pendente"
        | "emitido"
        | "bloqueado"
        | "erro"
        | "cancelado"
      status_entrega_notificacao:
        | "pendente"
        | "enviado"
        | "falhou"
        | "confirmado_lido"
      status_exclusao_lgpd: "processando" | "concluida"
      status_fatura:
        | "pendente"
        | "aguardando_pagamento"
        | "pago"
        | "vencido"
        | "inadimplente"
        | "cancelada"
      status_operacao:
        | "alocando_motorista"
        | "aguardando_liberacao_fiscal"
        | "liberada_coleta"
        | "carregando"
        | "em_transito"
        | "entregue"
        | "fechada"
        | "cancelada"
      status_pagamento_motorista:
        | "pendente"
        | "aguardando_confirmacao_entrega"
        | "aguardando_pix_agenciador"
        | "pix_confirmado"
        | "documentacao_emitida"
        | "liberado"
        | "pago"
        | "atrasado"
        | "cancelado"
      status_parcela: "pendente" | "paga" | "atrasada"
      status_pix_agenciador: "aguardando" | "confirmado" | "expirado"
      status_radar_tema:
        | "nunca_verificado"
        | "em_dia"
        | "atualizacao_pendente_revisao"
      status_vinculo_agenciador: "reivindicado" | "confirmado" | "rejeitado"
      tipo_documento_fiscal:
        | "cte"
        | "mdfe"
        | "ciot"
        | "atm"
        | "wialon"
        | "apolice_seguro"
        | "nfse"
        | "vpo"
        | "gr"
        | "aet"
      tipo_pagamento_motorista: "adiantamento" | "saldo" | "a_vista"
      tipo_pagamento_prazo: "imediato" | "diferido"
      tipo_pessoa_doc: "PF" | "PJ"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      canal_notificacao: ["push", "whatsapp", "email", "sms"],
      etapa_checklist: [
        "carregamento",
        "descarga",
        "carga_patio",
        "canhoto",
        "nota_fiscal_assinada",
      ],
      fonte_gps: ["app_celular", "wialon"],
      meio_pagamento: ["transferencia", "pix", "ipef"],
      origem_operacao: ["rbr_direta", "agenciador", "motorista_manual"],
      papel_pessoa: [
        "titular_motorista",
        "condutor",
        "agenciador",
        "gestor_rbr",
        "prestador_parceiro",
      ],
      sinal_pontuacao: ["positivo", "negativo"],
      status_aet: [
        "nao_solicitada",
        "protocolada",
        "emitida",
        "negada",
        "vencida",
      ],
      status_assinatura: [
        "ativa",
        "inadimplente",
        "bloqueada",
        "cancelada",
        "encerrado_por_motorista",
        "suspenso_por_rbr",
        "aguardando_confirmacao",
      ],
      status_averbacao: ["em_analise", "aprovada", "recusada"],
      status_ciclo_vida: [
        "ativo",
        "inativo",
        "anonimizado_retencao_fiscal",
        "excluido",
      ],
      status_comissao_agenciador: ["pendente", "creditado"],
      status_contestacao: [
        "pendente",
        "em_analise",
        "aceita",
        "negada",
        "reduzida",
      ],
      status_cotacao: ["rascunho", "enviada", "convertida", "perdida"],
      status_documento_fiscal: [
        "pendente",
        "emitido",
        "bloqueado",
        "erro",
        "cancelado",
      ],
      status_entrega_notificacao: [
        "pendente",
        "enviado",
        "falhou",
        "confirmado_lido",
      ],
      status_exclusao_lgpd: ["processando", "concluida"],
      status_fatura: [
        "pendente",
        "aguardando_pagamento",
        "pago",
        "vencido",
        "inadimplente",
        "cancelada",
      ],
      status_operacao: [
        "alocando_motorista",
        "aguardando_liberacao_fiscal",
        "liberada_coleta",
        "carregando",
        "em_transito",
        "entregue",
        "fechada",
        "cancelada",
      ],
      status_pagamento_motorista: [
        "pendente",
        "aguardando_confirmacao_entrega",
        "aguardando_pix_agenciador",
        "pix_confirmado",
        "documentacao_emitida",
        "liberado",
        "pago",
        "atrasado",
        "cancelado",
      ],
      status_parcela: ["pendente", "paga", "atrasada"],
      status_pix_agenciador: ["aguardando", "confirmado", "expirado"],
      status_radar_tema: [
        "nunca_verificado",
        "em_dia",
        "atualizacao_pendente_revisao",
      ],
      status_vinculo_agenciador: ["reivindicado", "confirmado", "rejeitado"],
      tipo_documento_fiscal: [
        "cte",
        "mdfe",
        "ciot",
        "atm",
        "wialon",
        "apolice_seguro",
        "nfse",
        "vpo",
        "gr",
        "aet",
      ],
      tipo_pagamento_motorista: ["adiantamento", "saldo", "a_vista"],
      tipo_pagamento_prazo: ["imediato", "diferido"],
      tipo_pessoa_doc: ["PF", "PJ"],
    },
  },
} as const
