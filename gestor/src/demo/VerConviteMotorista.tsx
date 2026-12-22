import CadastroMotorista from '../pages/CadastroMotorista'
import PaginaDoMotorista from './PaginaDoMotorista'

export default function VerConviteMotorista({ codigo }: { codigo: string }) {
  return <PaginaDoMotorista rotulo="Prévia: ver como o motorista"><CadastroMotorista codigo={codigo} /></PaginaDoMotorista>
}
