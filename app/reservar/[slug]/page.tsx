'use client'

// Pedido de turno por internet en dos pasos: 1) día y hora  2) nombre y celular. No depende de WhatsApp.
import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'next/navigation'
import { DayPicker } from 'react-day-picker'
import { es } from 'date-fns/locale'
import { format } from 'date-fns'
import { AlertCircle, CalendarCheck, CheckCircle2, ChevronLeft, ChevronRight, Loader2, MapPin, Navigation } from 'lucide-react'
import { publicApi } from '@/lib/public-api'
import { cn, fechaLargaAR } from '@/lib/utils'

type Paso = 'turno' | 'datos' | 'listo'
const ymd = (d: Date) => format(d, 'yyyy-MM-dd')
const fechaLarga = (iso: string) => fechaLargaAR(iso)

export default function ReservarPage() {
  const { slug } = useParams<{ slug: string }>()
  const [info, setInfo] = useState<any>(null)
  const [error, setError] = useState('')
  const [paso, setPaso] = useState<Paso>('turno')
  const [dentistId, setDentistId] = useState('')
  type Slot = { start: string; hora: string; consultorioId?: string | null }
  const [disp, setDisp] = useState<Record<string, Slot[]> | null>(null)
  const [sedeId, setSedeId] = useState<string | null>(null)
  // Horarios del consultorio elegido (si hay uno solo o ninguno, todos)
  const dispSede = useMemo(() => {
    if (!disp) return null
    if (!sedeId || (info?.consultorios?.length ?? 0) < 2) return disp
    const o: Record<string, Slot[]> = {}
    for (const [d, l] of Object.entries(disp)) { const f = l.filter((x) => x.consultorioId === sedeId); if (f.length) o[d] = f }
    return o
  }, [disp, sedeId, info])
  const dias = useMemo(() => (dispSede ? Object.keys(dispSede).sort() : null), [dispSede])
  // Al cambiar de consultorio o profesional, queda marcado el primer día con lugar
  useEffect(() => {
    if (!dias) return
    if (!dia || !dias.includes(ymd(dia))) setDia(dias[0] ? new Date(`${dias[0]}T12:00:00`) : undefined)
  }, [dias]) // eslint-disable-line react-hooks/exhaustive-deps
  const [dia, setDia] = useState<Date | undefined>()
  const [slot, setSlot] = useState<Slot | null>(null)
  const [telefono, setTelefono] = useState('')
  const [nombre, setNombre] = useState('')
  const [motivo, setMotivo] = useState('')
  const [verMotivo, setVerMotivo] = useState(false)
  const [website, setWebsite] = useState('') // trampa para robots
  const [cargando, setCargando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [resultado, setResultado] = useState<any>(null)

  useEffect(() => {
    publicApi(`/reservas/${slug}`).then((d) => {
      setInfo(d)
      if (d.consultorios?.length === 1) setSedeId(d.consultorios[0].id)
      if (d.profesionales?.length === 1) {
        setDentistId(d.profesionales[0].id)
        if (d.disponibilidad) mostrar(d.disponibilidad)
        else cargarDisponibilidad(d.profesionales[0].id)
      }
    }).catch((e) => setError(e.message))
  }, [slug]) // eslint-disable-line react-hooks/exhaustive-deps

  function mostrar(v: Record<string, Slot[]>) {
    setDisp(v)
  }
  const cargarDisponibilidad = (id: string) =>
    publicApi(`/reservas/${slug}/disponibilidad?dentistId=${id}`).then(mostrar).catch((e) => { setDisp({}); setAviso(e.message) })

  function elegirProfesional(id: string) {
    if (id === dentistId) return
    setDentistId(id); setDisp(null); setDia(undefined); setSlot(null)
    cargarDisponibilidad(id)
  }
  const horarios = dia && dispSede ? dispSede[ymd(dia)] ?? [] : null
  const variasSedes = (info?.consultorios?.length ?? 0) > 1
  const sede = info?.consultorios?.find((c: any) => c.id === sedeId)
  const profesVisibles = (info?.profesionales ?? []).filter((p: any) => !variasSedes || !sedeId || p.consultorios?.includes(sedeId))
  function elegirSede(id: string) {
    setSedeId(id); setSlot(null)
    const ps = (info?.profesionales ?? []).filter((p: any) => p.consultorios?.includes(id))
    if (ps.length === 1) elegirProfesional(ps[0].id)
    else if (dentistId && !ps.some((p: any) => p.id === dentistId)) { setDentistId(''); setDisp(null) }
  }

  // Dónde es el turno: el lugar elegido, o el del horario, o el único que hay
  const lugar = sede
    ?? info?.consultorios?.find((c: any) => c.id === slot?.consultorioId)
    ?? (info?.consultorios?.length === 1 ? info.consultorios[0] : null)
  const textoLugar = (l: any) => [l.nombre, [l.direccion, l.localidad].filter(Boolean).join(', ')].filter(Boolean).join(' · ')
  const lugarGeneral = !lugar && info?.consultorio?.direccion ? [info.consultorio.direccion, info.consultorio.localidad].filter(Boolean).join(', ') : ''

  const disponibles = useMemo(() => new Set(dias ?? []), [dias])
  const prof = info?.profesionales?.find((p: any) => p.id === dentistId)

  async function correr(f: () => Promise<void>) {
    setCargando(true); setAviso('')
    try { await f() } catch (e: any) { setAviso(e.message) } finally { setCargando(false) }
  }
  const reservar = () => correr(async () => {
    try {
      const r = await publicApi(`/reservas/${slug}/reservar`, { dentistId, fechaHora: slot!.start, nombre, telefono, motivo, website })
      setResultado(r); setPaso('listo'); window.scrollTo({ top: 0 })
    } catch (e: any) {
      if (/ocupar/.test(e.message)) { setSlot(null); setPaso('turno'); cargarDisponibilidad(dentistId) }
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
              {(info.consultorios?.length ?? 0) < 2 && <p className="text-xs text-gray-500">{[info.consultorio.direccion, info.consultorio.localidad].filter(Boolean).join(', ')}{info.consultorio.comoLlegar && !info.consultorios?.length ? <> · <a href={info.consultorio.comoLlegar} target="_blank" rel="noreferrer" className="text-brand-700 underline">Cómo llegar</a></> : null}</p>}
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
      <h1 className="text-xl font-bold text-gray-900">{resultado?.estado === 'SOLICITADO' ? '¡Pedido recibido!' : '¡Turno reservado!'}</h1>
      <p className="text-gray-700 first-letter:uppercase"><b>{fechaLarga(resultado.fechaHora)} hs</b><br />con {resultado.profesional}</p>
      {resultado.consultorio && (
        <p className="text-sm text-gray-700 bg-gray-50 rounded-xl px-3 py-2"><b>{resultado.consultorio.nombre}</b>{resultado.consultorio.direccion ? <><br />{[resultado.consultorio.direccion, resultado.consultorio.localidad].filter(Boolean).join(', ')}</> : null}{resultado.consultorio.indicaciones ? <><br /><span className="text-xs text-gray-500">{resultado.consultorio.indicaciones}</span></> : null}</p>
      )}
      <p className="text-gray-600 text-sm">
        {resultado?.estado === 'SOLICITADO' ? 'El consultorio lo va a confirmar. Podés ver si ya está confirmado en «Ver mi turno».' : 'Te esperamos.'}
      </p>
      {resultado.comoLlegar && <a href={resultado.comoLlegar} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-2 w-full py-3 bg-brand-600 text-white font-semibold rounded-xl hover:bg-brand-700"><Navigation className="w-4 h-4" /> Cómo llegar</a>}
      <a href={resultado.enlace} className="block w-full py-3 border border-gray-300 rounded-xl text-gray-700 hover:bg-gray-50">Ver mi turno o cancelarlo</a>
      <p className="text-xs text-gray-500">Guardá esta página por si necesitás cancelarlo.</p>
    </div>,
  )

  const resumen = slot && (
    <div className="flex items-center justify-between gap-2 bg-brand-50 border border-brand-200 rounded-xl px-4 py-3">
      <p className="text-sm text-brand-900 first-letter:uppercase"><b>{fechaLarga(slot.start)} hs</b>{prof ? <><br />{prof.nombre}</> : null}{lugar ? <><br />En {textoLugar(lugar)}</> : lugarGeneral ? <><br />En {lugarGeneral}</> : null}</p>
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
            {variasSedes && (
              <div className="space-y-2">
                <p className="text-sm font-medium text-gray-700">¿En qué consultorio?</p>
                {!sedeId && <p className="text-xs text-gray-500 -mt-1">Elegí dónde querés atenderte para ver los horarios.</p>}
                <div className="grid gap-2">
                  {info.consultorios.map((c: any) => (
                    <div key={c.id} role="button" tabIndex={0} onClick={() => elegirSede(c.id)} onKeyDown={(e) => e.key === 'Enter' && elegirSede(c.id)} className={cn('cursor-pointer flex items-center gap-3 text-left px-4 py-3 rounded-xl border', sedeId === c.id ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500' : 'border-gray-200 hover:bg-gray-50')}>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-gray-900">{c.nombre}</p>
                        {(c.direccion || c.localidad) && <p className="text-xs text-gray-500">{[c.direccion, c.localidad].filter(Boolean).join(', ')}</p>}
                      </div>
                      {c.comoLlegar && <a href={c.comoLlegar} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="shrink-0 flex items-center gap-1 text-xs text-brand-700 underline"><Navigation className="w-3.5 h-3.5" /> Mapa</a>}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {(!variasSedes || sedeId) && profesVisibles.length > 1 && (
              <div className="space-y-2">
                <p className="text-sm font-medium text-gray-700">Profesional</p>
                <div className="grid gap-2">
                  {profesVisibles.map((p: any) => (
                    <button key={p.id} onClick={() => elegirProfesional(p.id)} className={cn('text-left px-4 py-3 rounded-xl border', dentistId === p.id ? 'border-brand-500 bg-brand-50 ring-1 ring-brand-500' : 'border-gray-200 hover:bg-gray-50')}>
                      <p className="font-medium text-gray-900">{p.nombre}</p>
                      {p.especialidad && <p className="text-xs text-gray-500">{p.especialidad}</p>}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {dentistId && (!variasSedes || sedeId) && (
              <div className="space-y-2">
                <p className="text-sm font-medium text-gray-700">Día</p>
                {dias === null ? <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 text-gray-300 animate-spin" /></div> : !dias.length ? (
                  <p className="text-sm text-gray-600 bg-gray-50 rounded-xl p-4">No hay turnos libres por internet en los próximos {info.diasMax} días. Escribinos por WhatsApp.</p>
                ) : (
                  <div className="flex justify-center">
                    <DayPicker
                      mode="single" locale={es} weekStartsOn={1} selected={dia} onSelect={(d) => { setDia(d); setSlot(null) }}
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
            {slot && (lugar || lugarGeneral) && (
              <p className="flex items-start gap-2 text-sm text-brand-900 bg-brand-50 border border-brand-200 rounded-xl px-3 py-2.5">
                <MapPin className="w-4 h-4 mt-0.5 shrink-0" />
                <span>Turno en <b>{lugar ? textoLugar(lugar) : lugarGeneral}</b>{lugar?.comoLlegar ? <> · <a href={lugar.comoLlegar} target="_blank" rel="noreferrer" className="underline">Cómo llegar</a></> : null}</span>
              </p>
            )}
            <button disabled={!slot} onClick={() => { setPaso('datos'); setAviso('') }} className={boton}>Continuar</button>
          </div>
        )}

        {paso === 'datos' && (
          <div className="space-y-3">
            {resumen}
            <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Nombre y apellido" autoComplete="name" className={input} />
            <input value={telefono} onChange={(e) => setTelefono(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="Celular (ej: 249 4123456)" className={input} />
            {verMotivo
              ? <input value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={300} placeholder="Motivo de la consulta" autoFocus className={input} />
              : <button onClick={() => setVerMotivo(true)} className="text-sm text-brand-700 underline">Agregar el motivo (opcional)</button>}
            <button onClick={reservar} disabled={cargando || nombre.trim().split(' ').filter(Boolean).length < 2 || telefono.replace(/\D/g, '').length < 10} className={boton}>
              {cargando ? <Loader2 className="w-5 h-5 animate-spin" /> : null} {info.requiereAprobacion ? 'Pedir el turno' : 'Reservar el turno'}
            </button>
          </div>
        )}

        {aviso && <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2.5 flex gap-2"><AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> {aviso}</p>}
      </div>
    </>,
  )
}
