'use client'

// Pedido de turno por internet: profesional → día y hora → verificación por WhatsApp → datos → listo
import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'next/navigation'
import { DayPicker } from 'react-day-picker'
import { es } from 'date-fns/locale'
import { format } from 'date-fns'
import { AlertCircle, CalendarCheck, CheckCircle2, ChevronLeft, ChevronRight, Loader2, MessageCircle } from 'lucide-react'
import { publicApi } from '@/lib/public-api'
import { cn } from '@/lib/utils'

type Paso = 'turno' | 'telefono' | 'codigo' | 'datos' | 'listo'
const ymd = (d: Date) => format(d, 'yyyy-MM-dd')
const fechaLarga = (iso: string) => new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso))

export default function ReservarPage() {
  const { slug } = useParams<{ slug: string }>()
  const [info, setInfo] = useState<any>(null)
  const [error, setError] = useState('')
  const [paso, setPaso] = useState<Paso>('turno')
  const [dentistId, setDentistId] = useState('')
  const [dias, setDias] = useState<string[] | null>(null)
  const [dia, setDia] = useState<Date | undefined>()
  const [horarios, setHorarios] = useState<{ start: string; hora: string }[] | null>(null)
  const [slot, setSlot] = useState<{ start: string; hora: string } | null>(null)
  const [telefono, setTelefono] = useState('')
  const [codigo, setCodigo] = useState('')
  const [sesion, setSesion] = useState('')
  const [pacienteNombre, setPacienteNombre] = useState<string | null>(null)
  const [nombre, setNombre] = useState('')
  const [apellido, setApellido] = useState('')
  const [dni, setDni] = useState('')
  const [motivo, setMotivo] = useState('')
  const [website, setWebsite] = useState('') // trampa para robots
  const [cargando, setCargando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [resultado, setResultado] = useState<any>(null)

  useEffect(() => {
    publicApi(`/reservas/${slug}`).then((d) => {
      setInfo(d)
      if (d.profesionales?.length === 1) setDentistId(d.profesionales[0].id)
    }).catch((e) => setError(e.message))
  }, [slug])

  useEffect(() => {
    if (!dentistId) return
    setDias(null); setDia(undefined); setHorarios(null); setSlot(null)
    publicApi<string[]>(`/reservas/${slug}/dias?dentistId=${dentistId}`).then(setDias).catch((e) => { setDias([]); setAviso(e.message) })
  }, [dentistId, slug])

  useEffect(() => {
    if (!dia || !dentistId) return
    setHorarios(null); setSlot(null)
    publicApi(`/reservas/${slug}/horarios?dentistId=${dentistId}&fecha=${ymd(dia)}`).then(setHorarios).catch((e) => { setHorarios([]); setAviso(e.message) })
  }, [dia, dentistId, slug])

  const disponibles = useMemo(() => new Set(dias ?? []), [dias])
  const prof = info?.profesionales?.find((p: any) => p.id === dentistId)

  async function correr(f: () => Promise<void>) {
    setCargando(true); setAviso('')
    try { await f() } catch (e: any) { setAviso(e.message) } finally { setCargando(false) }
  }
  const pedirCodigo = () => correr(async () => {
    await publicApi(`/reservas/${slug}/codigo`, { telefono, website })
    setCodigo(''); setPaso('codigo')
  })
  const verificar = () => correr(async () => {
    const r = await publicApi(`/reservas/${slug}/verificar`, { telefono, codigo })
    if (r.turnoPendiente) { setAviso(`Ya tenés un turno pedido para el ${fechaLarga(r.turnoPendiente.fechaHora)}. Si querés cambiarlo, cancelalo desde el enlace que te mandamos por WhatsApp.`); return }
    setSesion(r.sesion); setPacienteNombre(r.paciente?.nombre ?? null); setPaso('datos')
  })
  const reservar = () => correr(async () => {
    try {
      const r = await publicApi(`/reservas/${slug}/reservar`, { sesion, dentistId, fechaHora: slot!.start, nombre, apellido, dni, motivo, website })
      setResultado(r); setPaso('listo'); window.scrollTo({ top: 0 })
    } catch (e: any) {
      if (/ocupar/.test(e.message)) { setSlot(null); setPaso('turno'); setDia((d) => d && new Date(d)) }
      if (/verific/i.test(e.message)) setPaso('telefono')
      throw e
    }
  })

  const input = 'w-full px-3 py-3 bg-white border border-gray-300 rounded-xl text-base focus:outline-none focus:ring-2 focus:ring-brand-500'
  const boton = 'w-full py-4 bg-brand-600 text-white text-base font-semibold rounded-xl hover:bg-brand-700 disabled:opacity-50 flex items-center justify-center gap-2'

  const wrap = (c: React.ReactNode) => (
    <main className="min-h-screen bg-slate-50 px-3 sm:px-4 py-6 sm:py-10">
      <div className="max-w-lg mx-auto space-y-4">
        {info?.consultorio && (
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {info.consultorio.logoUrl && <img src={info.consultorio.logoUrl} alt="" className="h-12 w-auto object-contain" />}
            <div>
              <p className="font-semibold text-gray-900">{info.consultorio.nombre}</p>
              <p className="text-xs text-gray-500">{[info.consultorio.direccion, info.consultorio.localidad].filter(Boolean).join(', ')}</p>
            </div>
          </div>
        )}
        {c}
        <input aria-hidden tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} name="website" className="absolute -left-[9999px] w-px h-px opacity-0" />
      </div>
    </main>
  )

  if (error) return wrap(
    <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center space-y-3 mt-10">
      <AlertCircle className="w-12 h-12 text-amber-500 mx-auto" />
      <h1 className="text-xl font-bold text-gray-900">No se pueden pedir turnos desde acá</h1>
      <p className="text-gray-600">{error}</p>
    </div>,
  )
  if (!info) return wrap(<div className="flex justify-center py-20"><Loader2 className="w-7 h-7 text-gray-300 animate-spin" /></div>)

  if (paso === 'listo') return wrap(
    <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center space-y-3">
      <CheckCircle2 className="w-12 h-12 text-green-600 mx-auto" />
      <h1 className="text-xl font-bold text-gray-900">{resultado?.estado === 'SOLICITADO' ? '¡Pedido enviado!' : '¡Turno reservado!'}</h1>
      <p className="text-gray-700 first-letter:uppercase"><b>{fechaLarga(resultado.fechaHora)} hs</b><br />con {resultado.profesional}</p>
      <p className="text-gray-600 text-sm">
        {resultado?.estado === 'SOLICITADO'
          ? 'El consultorio lo tiene que confirmar. Te avisamos por WhatsApp.'
          : 'Te mandamos la confirmación por WhatsApp.'} Ahí también tenés el enlace para cancelarlo si no podés venir.
      </p>
    </div>,
  )

  const resumen = slot && (
    <div className="flex items-center justify-between gap-2 bg-brand-50 border border-brand-200 rounded-xl px-4 py-3">
      <p className="text-sm text-brand-900 first-letter:uppercase"><b>{fechaLarga(slot.start)} hs</b>{prof ? <><br />{prof.nombre}</> : null}</p>
      <button onClick={() => setPaso('turno')} className="text-sm text-brand-700 underline">Cambiar</button>
    </div>
  )

  return wrap(
    <>
      <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4">
        <h1 className="text-xl font-bold text-gray-900 flex items-center gap-2"><CalendarCheck className="w-5 h-5 text-brand-600" /> Pedí tu turno</h1>
        {info.mensaje && <p className="text-sm text-gray-600 whitespace-pre-wrap">{info.mensaje}</p>}

        {paso === 'turno' && (
          <div className="space-y-4">
            {info.profesionales.length > 1 && (
              <div className="space-y-2">
                <p className="text-sm font-medium text-gray-700">Profesional</p>
                <div className="grid gap-2">
                  {info.profesionales.map((p: any) => (
                    <button key={p.id} onClick={() => setDentistId(p.id)} className={cn('text-left px-4 py-3 rounded-xl border', dentistId === p.id ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500' : 'border-gray-200 hover:bg-gray-50')}>
                      <p className="font-medium text-gray-900">{p.nombre}</p>
                      {p.especialidad && <p className="text-xs text-gray-500">{p.especialidad}</p>}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {dentistId && (
              <div className="space-y-2">
                <p className="text-sm font-medium text-gray-700">Día</p>
                {dias === null ? <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 text-gray-300 animate-spin" /></div> : !dias.length ? (
                  <p className="text-sm text-gray-600 bg-gray-50 rounded-xl p-4">No hay turnos libres por internet en los próximos {info.diasMax} días. Escribinos por WhatsApp.</p>
                ) : (
                  <div className="flex justify-center">
                    <DayPicker
                      mode="single" locale={es} weekStartsOn={1} selected={dia} onSelect={setDia}
                      fromDate={new Date(`${dias[0]}T12:00:00`)} toDate={new Date(`${dias[dias.length - 1]}T12:00:00`)}
                      disabled={(d) => !disponibles.has(ymd(d))}
                      classNames={{
                        caption: 'flex items-center justify-between gap-2 mb-2 px-1', caption_label: 'text-base font-semibold text-gray-900 capitalize',
                        nav: 'flex gap-1', nav_button: 'p-1.5 rounded-lg hover:bg-gray-100 text-gray-600 disabled:opacity-30',
                        head_cell: 'w-10 h-8 text-xs font-semibold text-gray-400 uppercase', cell: 'p-0.5',
                        day: 'w-10 h-10 rounded-xl text-[15px] font-medium text-gray-900 bg-brand-50 hover:bg-brand-100 disabled:bg-transparent disabled:text-gray-300 disabled:font-normal',
                        day_selected: '!bg-brand-600 !text-white', day_today: 'ring-1 ring-gray-300', day_outside: 'invisible',
                      }}
                      components={{ IconLeft: () => <ChevronLeft className="w-5 h-5" />, IconRight: () => <ChevronRight className="w-5 h-5" /> }}
                    />
                  </div>
                )}
              </div>
            )}
            {dia && (
              <div className="space-y-2">
                <p className="text-sm font-medium text-gray-700 first-letter:uppercase">{format(dia, "EEEE d 'de' MMMM", { locale: es })}</p>
                {horarios === null ? <div className="flex justify-center py-4"><Loader2 className="w-5 h-5 text-gray-300 animate-spin" /></div> : !horarios.length ? (
                  <p className="text-sm text-gray-600">Ese día ya no quedan horarios. Elegí otro.</p>
                ) : (
                  <div className="grid grid-cols-4 gap-2">
                    {horarios.map((h) => (
                      <button key={h.start} onClick={() => setSlot(h)} className={cn('py-2.5 rounded-xl border text-[15px] font-medium', slot?.start === h.start ? 'bg-brand-600 border-brand-600 text-white' : 'border-gray-200 text-gray-800 hover:bg-gray-50')}>{h.hora}</button>
                    ))}
                  </div>
                )}
              </div>
            )}
            <button disabled={!slot} onClick={() => setPaso(sesion ? 'datos' : 'telefono')} className={boton}>Continuar</button>
          </div>
        )}

        {paso === 'telefono' && (
          <div className="space-y-3">
            {resumen}
            <label className="block text-sm font-medium text-gray-700">Tu celular con WhatsApp</label>
            <input value={telefono} onChange={(e) => setTelefono(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="Ej: 249 4123456" className={input} />
            <p className="text-xs text-gray-500">Con código de área, sin 0 ni 15. Te mandamos un código por WhatsApp para confirmar que sos vos.</p>
            <button onClick={pedirCodigo} disabled={cargando || telefono.replace(/\D/g, '').length < 10} className={boton}>
              {cargando ? <Loader2 className="w-5 h-5 animate-spin" /> : <MessageCircle className="w-5 h-5" />} Enviarme el código
            </button>
          </div>
        )}

        {paso === 'codigo' && (
          <div className="space-y-3">
            {resumen}
            <label className="block text-sm font-medium text-gray-700">Código que te llegó por WhatsApp</label>
            <input value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="6 números" className={cn(input, 'text-center text-2xl tracking-[0.4em] font-semibold')} />
            <button onClick={verificar} disabled={cargando || codigo.length !== 6} className={boton}>{cargando ? <Loader2 className="w-5 h-5 animate-spin" /> : null} Verificar</button>
            <button onClick={() => setPaso('telefono')} className="w-full text-sm text-gray-500 underline">No me llegó / cambiar número</button>
          </div>
        )}

        {paso === 'datos' && (
          <div className="space-y-3">
            {resumen}
            {pacienteNombre ? (
              <p className="text-gray-800">Hola <b>{pacienteNombre}</b> 👋</p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre" autoComplete="given-name" className={input} />
                  <input value={apellido} onChange={(e) => setApellido(e.target.value)} placeholder="Apellido" autoComplete="family-name" className={input} />
                </div>
                <input value={dni} onChange={(e) => setDni(e.target.value.replace(/\D/g, '').slice(0, 8))} inputMode="numeric" placeholder="DNI (opcional)" className={input} />
              </>
            )}
            <input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={300} placeholder="Motivo de la consulta (opcional)" className={input} />
            <button onClick={reservar} disabled={cargando || (!pacienteNombre && (nombre.trim().length < 2 || apellido.trim().length < 2))} className={boton}>
              {cargando ? <Loader2 className="w-5 h-5 animate-spin" /> : null} {info.requiereAprobacion ? 'Pedir el turno' : 'Reservar el turno'}
            </button>
            {info.requiereAprobacion && <p className="text-xs text-gray-500 text-center">El consultorio confirma el turno y te avisa por WhatsApp.</p>}
          </div>
        )}

        {aviso && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2.5 flex gap-2"><AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> {aviso}</p>}
      </div>
    </>,
  )
}
