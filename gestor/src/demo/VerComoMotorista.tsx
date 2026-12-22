import LinkMotorista from '../pages/LinkMotorista'
import PaginaDoMotorista from './PaginaDoMotorista'

export default function VerComoMotorista({ operacaoId }: { operacaoId: string }) {
  return <PaginaDoMotorista rotulo="Prévia: abrir a página que o motorista recebe"><LinkMotorista codigo={operacaoId} /></PaginaDoMotorista>
}
