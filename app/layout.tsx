import type { Metadata, Viewport } from 'next'
import { Inter, Spectral } from 'next/font/google'
import './globals.css'
import { Providers } from '@/components/shared/Providers'

const inter = Inter({ subsets: ['latin'] })
const spectral = Spectral({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-serif',
})

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://odontoapp-panel.vercel.app'),
  title: { default: 'OdontoApp · Gestión del consultorio', template: '%s · OdontoApp' },
  description: 'Agenda, pacientes, historia clínica, odontograma, presupuestos y caja del consultorio en un solo lugar. Turnos por internet y recordatorios por WhatsApp.',
  applicationName: 'OdontoApp',
  icons: { icon: '/icon.svg' },
  openGraph: {
    title: 'OdontoApp · Gestión del consultorio',
    description: 'Agenda, pacientes, historia clínica y caja del consultorio en un solo lugar.',
    type: 'website', locale: 'es_AR', siteName: 'OdontoApp',
  },
  twitter: { card: 'summary_large_image' },
  robots: { index: false, follow: false },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR" suppressHydrationWarning>
      <head>
        {/* Abre la conexión con el servidor mientras carga la página: el primer dato llega antes */}
        {process.env.NEXT_PUBLIC_API_URL && <link rel="preconnect" href={new URL(process.env.NEXT_PUBLIC_API_URL).origin} crossOrigin="anonymous" />}
      </head>
      <body className={`${inter.className} ${spectral.variable} antialiased`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
