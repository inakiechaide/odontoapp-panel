import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: { absolute: 'Tu turno' },
  description: 'Mirá los datos de tu turno o cancelalo si no podés ir.',
  openGraph: { title: 'Tu turno', description: 'Mirá los datos de tu turno o cancelalo si no podés ir.' },
  robots: { index: false, follow: false },
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
