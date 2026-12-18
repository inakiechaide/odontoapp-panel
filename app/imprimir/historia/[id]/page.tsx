'use client'

// Historia clínica completa lista para imprimir o guardar en PDF: datos del paciente,
// anamnesis vigente, odontograma, plan de tratamiento, evoluciones y consentimientos.
import { useEffect, useMemo } from 'react'
import { useParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import api from '@/lib/api'
import { edad, formatDate, formatDateTime } from '@/lib/utils'
import { usePatient } from '@/hooks/useData'
import { useConsents, useEvolutions, usePlan } from '@/hooks/useClinical'
import { useObrasSociales } from '@/hooks/useCatalog'
import { ANAMNESIS_ALERTAS, ANAMNESIS_OTROS, alertasDe, useAnamnesis } from '@/components/patients/anamnesis'
import { piezasDe } from '@/components/clinical/PlanTratamiento'
import { Odontogram, type OdontogramMark } from '@/components/odontogram/Odontogram'
import { SkeletonBlock } from '@/components/ui/Skeleton'
import { BarraImprimir, Hoja, Membrete, Papel, Seccion } from '@/components/print/Membrete'

const ESTADO_PLAN: Record<string, string> = { PENDIENTE: 'Pendiente', EN_CURSO: 'En curso', COMPLETADO: 'Realizado', CANCELADO: 'Cancelado', PAUSADO: 'Pausado' }

export default function ImprimirHistoriaPage() {
  const { id } = useParams<{ id: string }>()
  const { data: p, isError } = usePatient(id)
  const { data: anam } = useAnamnesis(id)
  const { data: plan } = usePlan(id)
  const { data: evs } = useEvolutions(id)
  const { data: consents } = useConsents(id)
  const { data: odo } = useQuery<OdontogramMark[]>({ queryKey: ['odontogram', id], queryFn: async () => (await api.get(`/patients/${id}/odontogram`)).data ?? [] })
  const { label: osLabel } = useObrasSociales()

  useEffect(() => { if (p) document.title = `Historia clínica - ${p.apellido} ${p.nombre}` }, [p])

  const { raices, adendas } = useMemo(() => {
    const ad: Record<string, any[]> = {}
    const r: any[] = []
    for (const e of evs ?? []) { if (e.parentId) (ad[e.parentId] ??= []).push(e); else r.push(e) }
    r.sort((a, b) => a.fecha.localeCompare(b.fecha))
    return { raices: r, adendas: ad }
  }, [evs])

  if (isError) return <p className="p-8 text-center text-gray-500">No se pudo cargar. Iniciá sesión en el panel y volvé a abrirlo.</p>
  if (!p || !evs || !odo) return <div className="p-8"><SkeletonBlock lines={10} /></div>
  const pa: any = p
  const a = anam?.vigente?.data
  const alertas = alertasDe(a, pa.alergias)
  const otros = ANAMNESIS_OTROS.filter((o) => a?.flags?.[o.key]).map((o) => o.label)
  const e = edad(pa.fechaNacimiento)
  const planActivo = (plan ?? []).filter((i) => !i.anulado)

  return (
    <Hoja>
      <BarraImprimir />
      <Papel>
        <Membrete titulo="Historia clínica" subtitulo={<p className="text-sm text-gray-600">Emitida el {formatDate(new Date().toISOString())}</p>} />

        <section className="pt-4 text-sm grid grid-cols-2 gap-x-6 gap-y-1">
          <p><span className="text-gray-500">Paciente:</span> <b>{p.apellido}, {p.nombre}</b></p>
          {pa.dni && <p><span className="text-gray-500">DNI:</span> {pa.dni}</p>}
          {pa.fechaNacimiento && <p><span className="text-gray-500">Nacimiento:</span> {formatDate(pa.fechaNacimiento.slice(0, 10))}{e != null ? ` (${e} años)` : ''}</p>}
          <p><span className="text-gray-500">Cobertura:</span> {osLabel(pa.obraSocial)}{pa.nroAfiliado ? ` · ${pa.nroAfiliado}` : ''}</p>
          {pa.telefonoWhatsapp && <p><span className="text-gray-500">Teléfono:</span> {pa.telefonoWhatsapp}</p>}
          {pa.direccion && <p><span className="text-gray-500">Domicilio:</span> {pa.direccion}</p>}
        </section>

        <Seccion titulo="Anamnesis">
          {!a ? <p className="text-sm text-gray-500">Sin anamnesis cargada.</p> : (
            <div className="text-sm space-y-1">
              <p className="text-xs text-gray-500">Actualizada el {formatDate(anam!.vigente!.createdAt)}{anam!.vigente!.createdByNombre ? ` por ${anam!.vigente!.createdByNombre}` : ''}</p>
              <p><b>Alertas:</b> {alertas.length ? alertas.join(' · ') : 'ninguna'}</p>
              {otros.length > 0 && <p><b>Otros antecedentes:</b> {otros.join(' · ')}</p>}
              {a.medicacion && <p><b>Medicación:</b> {a.medicacion}</p>}
              {a.cirugias && <p><b>Cirugías / internaciones:</b> {a.cirugias}</p>}
              {a.antecedentes && <p><b>Antecedentes:</b> {a.antecedentes}</p>}
              {a.observaciones && <p><b>Observaciones:</b> {a.observaciones}</p>}
              <p className="text-xs text-gray-500">Se preguntó por: {ANAMNESIS_ALERTAS.filter((x) => !a.flags?.[x.key]).map((x) => x.label.toLowerCase()).join(', ')} (negativo).</p>
            </div>
          )}
        </Seccion>

        {pa.notasMedicas && (
          <Seccion titulo="Notas del paciente">
            <p className="text-sm whitespace-pre-wrap">{pa.notasMedicas}</p>
          </Seccion>
        )}

        <Seccion titulo="Odontograma actual">
          <div className="odo-print [&_button]:hidden [&_details]:hidden" style={{ zoom: 0.78 }}><Odontogram value={odo} readOnly compacto /></div>
        </Seccion>

        <Seccion titulo="Plan de tratamiento">
          {!planActivo.length ? <p className="text-sm text-gray-500">Sin tratamientos cargados.</p> : (
            <table className="w-full text-sm">
              <thead><tr className="text-left border-b border-gray-200 text-xs text-gray-500"><th className="py-1">Tratamiento</th><th className="py-1">Piezas</th><th className="py-1">Estado</th><th className="py-1 text-right">Fecha</th></tr></thead>
              <tbody>
                {planActivo.map((i) => (
                  <tr key={i.id} className="border-b border-gray-100 align-top">
                    <td className="py-1.5">{i.nombre}{i.notasClinicas ? <span className="block text-xs text-gray-500">{i.notasClinicas}</span> : null}</td>
                    <td className="py-1.5">{piezasDe(i) || '—'}</td>
                    <td className="py-1.5">{ESTADO_PLAN[i.status] ?? i.status}{i.sesionesTotal ? ` (${i.sesionesCompletadas}/${i.sesionesTotal})` : ''}</td>
                    <td className="py-1.5 text-right whitespace-nowrap">{formatDate(i.completadoAt ?? i.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Seccion>

        <Seccion titulo="Evoluciones">
          {!raices.length ? <p className="text-sm text-gray-500">Sin evoluciones registradas.</p> : (
            <ol className="space-y-3">
              {raices.map((ev) => {
                const d = ev.datos ?? {}
                return (
                  <li key={ev.id} className="text-sm break-inside-avoid">
                    <p className="text-xs text-gray-500"><b className="text-gray-800">{formatDateTime(ev.fecha)}</b>{ev.authorNombre ? ` · ${ev.authorNombre}` : ''}{ev.anulada ? ' · ANULADA' : ''}</p>
                    <p className={`whitespace-pre-wrap ${ev.anulada ? 'line-through text-gray-400' : ''}`}>{ev.texto}</p>
                    {(d.anestesia || d.carpules || d.lote) && <p className="text-xs text-gray-600">Anestesia: {[d.anestesia, d.carpules ? `${d.carpules} carp.` : null, d.lote ? `lote ${d.lote}` : null].filter(Boolean).join(' · ')}</p>}
                    {ev.anulada && <p className="text-xs text-gray-600">Anulada{ev.anuladaPor ? ` por ${ev.anuladaPor}` : ''}: {ev.anuladaMotivo}</p>}
                    {(adendas[ev.id] ?? []).map((ad: any) => (
                      <p key={ad.id} className="text-sm pl-3 border-l-2 border-gray-300 mt-1"><span className="text-xs text-gray-500">Adenda {formatDateTime(ad.fecha)}{ad.authorNombre ? ` · ${ad.authorNombre}` : ''}:</span> {ad.texto}</p>
                    ))}
                  </li>
                )
              })}
            </ol>
          )}
        </Seccion>

        <Seccion titulo="Consentimientos">
          {!(consents ?? []).length ? <p className="text-sm text-gray-500">Sin consentimientos.</p> : (
            <ul className="text-sm space-y-1">
              {consents!.map((c) => (
                <li key={c.id}>
                  <b>{c.titulo}</b> — {c.estado === 'FIRMADO'
                    ? `firmado el ${formatDateTime(c.firmadoAt!)} por ${c.firmanteNombre}${c.firmanteRelacion && c.firmanteRelacion !== 'Paciente' ? ` (${c.firmanteRelacion})` : ''}${c.hashTexto ? ` · huella ${c.hashTexto.slice(0, 12)}` : ''}`
                    : c.estado === 'ANULADO' ? `anulado: ${c.anuladoMotivo}` : 'pendiente de firma'}
                </li>
              ))}
            </ul>
          )}
        </Seccion>

        <div className="mt-16 grid grid-cols-2 gap-10 text-sm text-center break-inside-avoid">
          <div />
          <div className="border-t border-gray-400 pt-2">Firma y sello del profesional</div>
        </div>
      </Papel>
    </Hoja>
  )
}
