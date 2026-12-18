import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Ingresar',
  description: 'Ingresá al panel del consultorio: agenda, pacientes, historia clínica y caja.',
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
