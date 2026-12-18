'use client'
import { useState, useEffect } from 'react'
import { cn } from '@/lib/utils'

// ── Tipos ─────────────────────────────────────────────────────────
export type Cara = 'O' | 'V' | 'L' | 'M' | 'D' | 'TODO' | 'APICE' | 'FURCA' | 'MARGEN' | 'INTER' | 'UNIDA'
export type Grupo = 'existente' | 'por_hacer' | 'realizado'
export interface OdontogramMark {
  diente: number
  cara: Cara
  grupo: Grupo
  tipo?: string
}

type ColorKey = 'rojo' | 'azul'
const COLORS: Record<ColorKey, string> = { rojo: '#dc2626', azul: '#2563eb' }

type Slot = 'cara' | 'pieza' | 'apice' | 'furca' | 'margen' | 'inter' | 'unida'
type Render =
  | 'cara_fill' | 'cara_dual' | 'tc' | 'oclusal_fill'
  | 'pieza_fill' | 'x' | 'circulo' | 'doble_circulo' | 'incisal' | 'erupcionar' | 'doble_linea'
  | 'punto' | 'cuadrito' | 'triangulo' | 'margen_line'
  | 'inter_linea' | 'inter_flecha' | 'conector'

interface Prestacion {
  id: string
  label: string
  cat: string
  color: ColorKey
  color2?: ColorKey
  slot: Slot
  render: Render
  grados?: boolean
}

// ── Catálogo de prestaciones (convención del consultorio) ─────────
const PRESTACIONES: Prestacion[] = [
  { id: 'caries', label: 'Caries', cat: 'Caras', color: 'azul', slot: 'cara', render: 'cara_fill' },
  { id: 'restauracion', label: 'Restauración presente', cat: 'Caras', color: 'rojo', slot: 'cara', render: 'cara_fill' },
  { id: 'restauracion_filtrada', label: 'Restauración filtrada', cat: 'Caras', color: 'rojo', color2: 'azul', slot: 'cara', render: 'cara_dual' },
  { id: 'conducto', label: 'Conducto a realizar (TC)', cat: 'Caras', color: 'azul', slot: 'cara', render: 'tc' },
  { id: 'conducto_realizado', label: 'Conducto realizado (TC)', cat: 'Caras', color: 'rojo', slot: 'cara', render: 'tc' },
  { id: 'surco_cariado', label: 'Surco profundo cariado', cat: 'Caras', color: 'azul', slot: 'cara', render: 'oclusal_fill' },

  { id: 'implante', label: 'Implante', cat: 'Pieza completa', color: 'rojo', slot: 'pieza', render: 'pieza_fill' },
  { id: 'resto_radicular', label: 'Resto radicular', cat: 'Pieza completa', color: 'azul', slot: 'pieza', render: 'pieza_fill' },
  { id: 'ausente_exfoliacion', label: 'Ausente (por exfoliación)', cat: 'Pieza completa', color: 'rojo', slot: 'pieza', render: 'x' },
  { id: 'ausente_no_erupcion', label: 'Ausente (por no erupción)', cat: 'Pieza completa', color: 'azul', slot: 'pieza', render: 'x' },
  { id: 'ausente', label: 'Ausente / extraído', cat: 'Pieza completa', color: 'rojo', slot: 'pieza', render: 'x' },
  { id: 'corona', label: 'Corona', cat: 'Pieza completa', color: 'rojo', slot: 'pieza', render: 'circulo' },
  { id: 'corona_filtrada', label: 'Corona filtrada', cat: 'Pieza completa', color: 'rojo', color2: 'azul', slot: 'pieza', render: 'doble_circulo' },
  { id: 'facetas', label: 'Facetas y atriciones', cat: 'Pieza completa', color: 'azul', slot: 'pieza', render: 'incisal' },
  { id: 'erupcionar', label: 'Diente a erupcionar', cat: 'Pieza completa', color: 'azul', slot: 'pieza', render: 'erupcionar' },
  { id: 'extraccion', label: 'Indicado a extracción', cat: 'Pieza completa', color: 'azul', slot: 'pieza', render: 'doble_linea' },

  { id: 'fistula', label: 'Fístula', cat: 'Raíz / ápice', color: 'rojo', slot: 'apice', render: 'punto' },
  { id: 'periapical', label: 'Lesión periapical', cat: 'Raíz / ápice', color: 'azul', slot: 'apice', render: 'punto' },
  { id: 'ortodoncia', label: 'Ortodoncia', cat: 'Raíz / ápice', color: 'rojo', slot: 'apice', render: 'cuadrito' },
  { id: 'furca', label: 'Lesión de furca', cat: 'Raíz / ápice', color: 'rojo', slot: 'furca', render: 'triangulo', grados: true },
  { id: 'margen_gingival', label: 'Altura margen gingival', cat: 'Raíz / ápice', color: 'rojo', slot: 'margen', render: 'margen_line' },

  { id: 'diastema', label: 'Diastema', cat: 'Entre piezas', color: 'rojo', slot: 'inter', render: 'inter_linea' },
  { id: 'empaquetamiento', label: 'Empaquetamiento de comida', cat: 'Entre piezas', color: 'azul', slot: 'inter', render: 'inter_flecha' },
  { id: 'puente', label: 'Puente fijo', cat: 'Entre piezas', color: 'rojo', slot: 'unida', render: 'conector' },
  { id: 'protesis', label: 'Prótesis', cat: 'Entre piezas', color: 'rojo', slot: 'unida', render: 'conector' },
]
const P_BY_ID: Record<string, Prestacion> = Object.fromEntries(PRESTACIONES.map((p) => [p.id, p]))

// Arma una marca a partir de una prestación (la usa el dictado por voz).
// Para las de "caras" sin cara indicada: oclusal en posteriores, vestibular en anteriores.
export function crearMarca(presId: string, diente: number, cara?: Cara | null, grado?: number): OdontogramMark | null {
  const p = P_BY_ID[presId]
  if (!p) return null
  const anterior = diente % 10 <= 3
  const c: Cara = p.slot === 'cara' ? (cara ?? (anterior && p.id !== 'conducto' && p.id !== 'conducto_realizado' ? 'V' : 'O'))
    : p.slot === 'pieza' ? 'TODO' : p.slot === 'apice' ? 'APICE' : p.slot === 'furca' ? 'FURCA'
    : p.slot === 'margen' ? 'MARGEN' : p.slot === 'inter' ? 'INTER' : 'UNIDA'
  return { diente, cara: c, grupo: p.color === 'rojo' ? 'existente' : 'por_hacer', tipo: p.grados ? `${p.id}_${grado ?? 1}` : p.id }
}
export const usaCaras = (presId: string) => P_BY_ID[presId]?.slot === 'cara'
export const marcaKey = (m: { diente: number; cara: string }) => `${m.diente}-${m.cara}`

// Resuelve la prestación de una marca (soporta furca_1/2/3)
function presDe(tipo?: string): { p?: Prestacion; grado?: number } {
  if (!tipo) return {}
  if (P_BY_ID[tipo]) return { p: P_BY_ID[tipo] }
  const m = tipo.match(/^furca_(\d)$/)
  if (m) return { p: P_BY_ID['furca'], grado: Number(m[1]) }
  return {}
}

// ── Numeración FDI ────────────────────────────────────────────────
const FILA_SUP = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28]
const FILA_INF = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38]
// Temporarios alineados debajo de sus permanentes (55 bajo 15 … 65 bajo 25)
const FILA_TSUP = [0, 0, 0, 55, 54, 53, 52, 51, 61, 62, 63, 64, 65, 0, 0, 0]
const FILA_TINF = [0, 0, 0, 85, 84, 83, 82, 81, 71, 72, 73, 74, 75, 0, 0, 0]

function zoneToCara(zone: string, diente: number): Cara {
  const q = Math.floor(diente / 10)
  const rightIsMesial = q === 1 || q === 4
  switch (zone) {
    case 'top': return 'V'
    case 'bottom': return 'L'
    case 'center': return 'O'
    case 'left': return rightIsMesial ? 'D' : 'M'
    case 'right': return rightIsMesial ? 'M' : 'D'
    default: return 'O'
  }
}
const key = (d: number, c: Cara) => `${d}-${c}`

// Geometría del layout
const TW = 40, GAP = 10, MID = 20, MARGIN = 12, NUM = 16, SIL = 54, SEP = 4
const stepX = (i: number) => MARGIN + i * (TW + GAP) + (i >= 8 ? MID : 0)
const rowWidth = MARGIN * 2 + 16 * TW + 15 * GAP + MID
const rowHeight = NUM + SIL + SEP + TW + 4
const halfWidth = MARGIN * 2 + 8 * TW + 7 * GAP
// Posición vertical del cuadro de caras dentro de la fila
const sqTop = (apiceArriba: boolean) => (apiceArriba ? NUM + SIL + SEP : 2)

const CARA_NOMBRE: Record<string, string> = { O: 'oclusal/incisal', V: 'vestibular', L: 'lingual/palatino', M: 'mesial', D: 'distal' }

// ── Silueta anatómica (corona + raíces). Coordenadas "superior": ápice arriba (y=0), borde oclusal abajo (y=SIL)
type Sil = { crown: string; roots: string[]; canals: string[]; apex: [number, number]; furca?: [number, number]; neck: number; edge: number; crownW: number }
const silCache = new Map<number, Sil>()
function silueta(diente: number): Sil {
  const hit = silCache.get(diente)
  if (hit) return hit
  const q = Math.floor(diente / 10), n = diente % 10
  const temp = q >= 5
  const sup = q === 1 || q === 2 || q === 5 || q === 6
  const tipo = temp ? (n <= 2 ? 'inc' : n === 3 ? 'can' : 'mol') : (n <= 2 ? 'inc' : n === 3 ? 'can' : n <= 5 ? 'pre' : 'mol')
  const k = temp ? 0.86 : 1
  const cx = TW / 2
  const crownW = (tipo === 'mol' ? 34 : tipo === 'pre' ? 27 : tipo === 'can' ? 25 : n === 1 && sup ? 28 : 23) * k
  const crownH = (tipo === 'inc' || tipo === 'can' ? 24 : 20) * k
  const edge = SIL - 1
  const neck = edge - crownH
  const x0 = cx - crownW / 2, x1 = cx + crownW / 2
  // Corona: incisivos con borde recto, caninos en punta, premolares/molares con cúspides
  let occl: string
  if (tipo === 'inc') occl = `L ${x0 + 2} ${edge} L ${x1 - 2} ${edge}`
  else if (tipo === 'can') occl = `Q ${x0 + 3} ${edge - 2} ${cx} ${edge + 0.5} Q ${x1 - 3} ${edge - 2} ${x1 - 1} ${edge - 5}`
  else {
    // Cúspides suaves: picos levemente salientes y surcos poco marcados
    const c = tipo === 'mol' ? 3 : 2
    const w = (crownW - 2) / c
    occl = `Q ${x0 + 0.5} ${edge - 1.5} ${x0 + 1} ${edge - 1.5}`
    for (let i = 0; i < c; i++) {
      const a = x0 + 1 + i * w
      occl += ` Q ${a + w / 2} ${edge + 2.2} ${a + w} ${edge - (i === c - 1 ? 1.5 : 2.2)}`
    }
  }
  const crown = `M ${x0 + 1.5} ${neck} C ${x0 - 1.5} ${neck + crownH * 0.45} ${x0 - 0.5} ${edge - 6} ${x0 + (tipo === 'can' ? 1 : 0.5)} ${edge - 5} ${occl} C ${x1 + 0.5} ${edge - 6} ${x1 + 1.5} ${neck + crownH * 0.45} ${x1 - 1.5} ${neck} Z`
  // Raíces
  const rootTop = 2 + (temp ? 6 : 0)
  const nr = tipo === 'mol' ? (sup && !temp ? 3 : 2) : tipo === 'pre' && sup && n === 4 ? 2 : 1
  const nw = crownW - 3
  const roots: string[] = [], canals: string[] = []
  let apex: [number, number] = [cx, rootTop]
  let furca: [number, number] | undefined
  if (nr === 1) {
    const w = nw / 2
    roots.push(`M ${cx - w} ${neck + 0.5} C ${cx - w * 0.9} ${neck - 14} ${cx - 3} ${rootTop + 6} ${cx} ${rootTop} C ${cx + 3} ${rootTop + 6} ${cx + w * 0.9} ${neck - 14} ${cx + w} ${neck + 0.5} Z`)
    canals.push(`M ${cx} ${neck - 2} L ${cx} ${rootTop + 4}`)
  } else {
    const fy = neck - (tipo === 'mol' ? 10 : 14)
    furca = [cx, fy]
    const spread = tipo === 'mol' ? 6 : 3
    const lx = cx - nw / 2, rx = cx + nw / 2
    const aL: [number, number] = [cx - nw / 4 - spread / 2, rootTop + 1], aR: [number, number] = [cx + nw / 4 + spread / 2, rootTop + 1]
    roots.push(`M ${lx} ${neck + 0.5} C ${lx - 1} ${neck - 10} ${aL[0] - 3} ${aL[1] + 8} ${aL[0]} ${aL[1]} C ${aL[0] + 3} ${aL[1] + 8} ${cx - 1.5} ${fy - 6} ${cx} ${fy} L ${cx} ${neck + 0.5} Z`)
    roots.push(`M ${rx} ${neck + 0.5} C ${rx + 1} ${neck - 10} ${aR[0] + 3} ${aR[1] + 8} ${aR[0]} ${aR[1]} C ${aR[0] - 3} ${aR[1] + 8} ${cx + 1.5} ${fy - 6} ${cx} ${fy} L ${cx} ${neck + 0.5} Z`)
    canals.push(`M ${cx - nw / 4} ${neck - 2} L ${aL[0] + 0.5} ${aL[1] + 4}`, `M ${cx + nw / 4} ${neck - 2} L ${aR[0] - 0.5} ${aR[1] + 4}`)
    if (nr === 3) {
      roots.unshift(`M ${cx - 4} ${fy + 2} C ${cx - 4} ${fy - 10} ${cx - 1.5} ${rootTop + 7} ${cx} ${rootTop + 3} C ${cx + 1.5} ${rootTop + 7} ${cx + 4} ${fy - 10} ${cx + 4} ${fy + 2} Z`)
      canals.push(`M ${cx} ${fy} L ${cx} ${rootTop + 7}`)
    }
    apex = [cx, rootTop + 1]
  }
  const s = { crown, roots, canals, apex, furca, neck, edge, crownW }
  silCache.set(diente, s)
  return s
}

// ── Un diente (grupo SVG) ─────────────────────────────────────────
function ToothSVG({
  diente, x, apiceArriba, marks, onZone, readOnly,
}: {
  diente: number
  x: number
  apiceArriba: boolean
  marks: Record<string, OdontogramMark>
  onZone: (cara: Cara) => void
  readOnly: boolean
}) {
  const ty = sqTop(apiceArriba)
  const silTop = apiceArriba ? NUM : ty + TW + SEP
  const numY = apiceArriba ? 11 : silTop + SIL + 13
  const sil = silueta(diente)

  const piezaTodo = marks[key(diente, 'TODO')]
  const piezaPres = presDe(piezaTodo?.tipo).p
  const r = piezaPres?.render
  const tieneMarcas = Object.keys(marks).some((k) => k.startsWith(`${diente}-`))

  // Color de fill de una cara (contempla pieza completa rellena)
  const fillCara = (cara: Cara): string => {
    if (r === 'pieza_fill') return COLORS[piezaPres!.color]
    const m = marks[key(diente, cara)]
    if (!m) return '#ffffff'
    const p = presDe(m.tipo).p
    if (!p) return '#ffffff'
    if (p.render === 'cara_fill' || p.render === 'cara_dual' || p.render === 'oclusal_fill') return COLORS[p.color]
    return '#ffffff'
  }
  const caraDual = (cara: Cara) => {
    const m = marks[key(diente, cara)]
    const p = m && presDe(m.tipo).p
    return p?.render === 'cara_dual' && p.color2 ? COLORS[p.color2] : null
  }

  const zones = [
    { id: 'top', cara: zoneToCara('top', diente), points: `0,0 ${TW},0 ${TW * 0.72},${TW * 0.28} ${TW * 0.28},${TW * 0.28}` },
    { id: 'right', cara: zoneToCara('right', diente), points: `${TW},0 ${TW},${TW} ${TW * 0.72},${TW * 0.72} ${TW * 0.72},${TW * 0.28}` },
    { id: 'bottom', cara: zoneToCara('bottom', diente), points: `0,${TW} ${TW},${TW} ${TW * 0.72},${TW * 0.72} ${TW * 0.28},${TW * 0.72}` },
    { id: 'left', cara: zoneToCara('left', diente), points: `0,0 0,${TW} ${TW * 0.28},${TW * 0.72} ${TW * 0.28},${TW * 0.28}` },
  ]
  // En el maxilar superior vestibular va arriba; en el inferior, abajo
  if (!apiceArriba) { zones[0].cara = zoneToCara('bottom', diente); zones[2].cara = zoneToCara('top', diente) }
  const cx = TW / 2, cy = TW / 2
  const col = piezaPres ? COLORS[piezaPres.color] : '#000'
  const col2 = piezaPres?.color2 ? COLORS[piezaPres.color2] : col
  const handle = (c: Cara) => { if (!readOnly) onZone(c) }
  const ptr = { cursor: readOnly ? 'default' : 'pointer' }

  // Conducto (TC) marcado en alguna cara → se ve en la raíz
  const tc = (['O', 'V', 'L', 'M', 'D'] as Cara[]).map((c) => marks[key(diente, c)]).find((m) => m && presDe(m.tipo).p?.render === 'tc')
  const tcColor = tc ? COLORS[presDe(tc.tipo).p!.color] : null
  const ap = marks[key(diente, 'APICE')]
  const apP = ap && presDe(ap.tipo).p
  const fu = marks[key(diente, 'FURCA')]
  const fuInfo = fu && presDe(fu.tipo)
  const mg = marks[key(diente, 'MARGEN')]
  const mgP = mg && presDe(mg.tipo).p

  const ausente = r === 'x'
  const implante = piezaPres?.id === 'implante'
  const resto = piezaPres?.id === 'resto_radicular'
  const base = '#94a3b8'

  return (
    <g transform={`translate(${x},0)`}>
      {/* Número */}
      <text x={cx} y={numY} textAnchor="middle" fontSize={11} fontWeight={tieneMarcas ? 800 : 600} fill={tieneMarcas ? '#0f172a' : '#64748b'}
        style={{ fontVariantNumeric: 'tabular-nums' }}>{diente}</text>

      {/* Silueta anatómica */}
      <g transform={apiceArriba ? `translate(0,${silTop})` : `translate(0,${silTop + SIL}) scale(1,-1)`}
        onClick={() => handle('TODO')} style={ptr} opacity={ausente ? 0.28 : 1}>
        <title>{`Pieza ${diente}`}</title>
        <rect x={0} y={0} width={TW} height={SIL} fill="transparent" />
        {implante ? (
          <g>
            <path d={`M ${cx - 5} ${sil.neck} L ${cx - 4} ${6} Q ${cx} ${2} ${cx + 4} ${6} L ${cx + 5} ${sil.neck} Z`} fill="#e2e8f0" stroke={col} strokeWidth={1.4} />
            {Array.from({ length: 6 }).map((_, i) => <line key={i} x1={cx - 5} x2={cx + 5} y1={10 + i * ((sil.neck - 12) / 6)} y2={12 + i * ((sil.neck - 12) / 6)} stroke={col} strokeWidth={1} />)}
          </g>
        ) : (
          sil.roots.map((d, i) => <path key={i} d={d} fill={resto ? `${col}22` : '#fff'} stroke={resto ? col : base} strokeWidth={resto ? 1.6 : 1.1} strokeLinejoin="round" />)
        )}
        {tcColor && !implante && sil.canals.map((d, i) => <path key={i} d={d} stroke={tcColor} strokeWidth={2.4} strokeLinecap="round" fill="none" />)}
        {!resto && (
          <path d={sil.crown} strokeLinejoin="round"
            fill={r === 'circulo' || r === 'doble_circulo' ? `${col}26` : implante ? `${col}14` : '#fff'}
            stroke={r === 'circulo' ? col : r === 'doble_circulo' ? col2 : implante ? col : base}
            strokeWidth={r === 'circulo' || r === 'doble_circulo' || implante ? 2 : 1.1} />
        )}
        {resto && <path d={sil.crown} fill="none" stroke={base} strokeWidth={0.8} strokeDasharray="2 2" />}
        {r === 'incisal' && <line x1={cx - sil.crownW / 2 + 2} x2={cx + sil.crownW / 2 - 2} y1={sil.edge - 1} y2={sil.edge - 1} stroke={col} strokeWidth={3} strokeLinecap="round" />}
        {r === 'doble_linea' && (
          <g stroke={col} strokeWidth={2.2}>
            <line x1={2} x2={TW - 2} y1={sil.neck - 6} y2={sil.neck - 6} /><line x1={2} x2={TW - 2} y1={sil.neck - 1} y2={sil.neck - 1} />
          </g>
        )}
        {mgP && <path d={`M ${cx - sil.crownW / 2 - 1} ${sil.neck + 3} Q ${cx} ${sil.neck - 5} ${cx + sil.crownW / 2 + 1} ${sil.neck + 3}`} fill="none" stroke={COLORS[mgP.color]} strokeWidth={2} />}
        {apP?.render === 'punto' && <circle cx={sil.apex[0]} cy={sil.apex[1] + 2} r={4} fill={COLORS[apP.color]} stroke="#fff" strokeWidth={1} />}
        {apP?.render === 'cuadrito' && <rect x={cx - 4} y={(sil.neck + sil.edge) / 2 - 4} width={8} height={8} rx={1} fill="#fff" stroke={COLORS[apP.color]} strokeWidth={1.8} />}
        {fuInfo?.p?.render === 'triangulo' && (() => {
          const [fx, fy] = sil.furca ?? [cx, sil.neck - 8]
          const g = fuInfo.grado ?? 3, c = COLORS[fuInfo.p!.color]
          return <polygon points={`${fx - 5},${fy - 7} ${fx + 5},${fy - 7} ${fx},${fy + 1}`} fill={g >= 2 ? c : '#fff'} stroke={c} strokeWidth={1.5} opacity={g === 2 ? 0.6 : 1} />
        })()}
      </g>
      {ausente && (
        <g stroke={col} strokeWidth={2.6} strokeLinecap="round" pointerEvents="none">
          <line x1={5} y1={silTop + 4} x2={TW - 5} y2={silTop + SIL - 4} /><line x1={TW - 5} y1={silTop + 4} x2={5} y2={silTop + SIL - 4} />
        </g>
      )}

      {/* Cuadro de caras */}
      <g transform={`translate(0,${ty})`}>
        {zones.map((z) => {
          const dual = caraDual(z.cara)
          return (
            <polygon key={z.id} points={z.points} fill={fillCara(z.cara)} stroke={dual ?? '#cbd5e1'} strokeWidth={dual ? 2 : 0.9}
              strokeLinejoin="round" onClick={() => handle(z.cara)} style={ptr} className={readOnly ? '' : 'hover:opacity-80'}>
              <title>{`${diente} · ${CARA_NOMBRE[z.cara] ?? z.cara}`}</title>
            </polygon>
          )
        })}
        <rect x={TW * 0.28} y={TW * 0.28} width={TW * 0.44} height={TW * 0.44} fill={fillCara('O')}
          stroke={caraDual('O') ?? '#cbd5e1'} strokeWidth={caraDual('O') ? 2 : 0.9}
          onClick={() => handle('O')} style={ptr} className={readOnly ? '' : 'hover:opacity-80'}>
          <title>{`${diente} · ${CARA_NOMBRE.O}`}</title>
        </rect>
        <rect x={0} y={0} width={TW} height={TW} rx={3} fill="none" stroke={base} strokeWidth={1.3} pointerEvents="none" />

        {/* TC en la cara marcada */}
        {(['O', 'V', 'L', 'M', 'D'] as Cara[]).map((c) => {
          const m = marks[key(diente, c)]
          if (!m || presDe(m.tipo).p?.render !== 'tc') return null
          const z = zones.find((zz) => zz.cara === c)
          const pos: Record<string, [number, number]> = { center: [cx, cy + 3], top: [cx, 9], bottom: [cx, TW - 3], left: [6, cy + 3], right: [TW - 6, cy + 3] }
          const [px, py] = c === 'O' ? pos.center : pos[z?.id ?? 'center']
          return <text key={c} x={px} y={py} textAnchor="middle" fontSize={8} fontWeight={800} fill={COLORS[presDe(m.tipo).p!.color]} pointerEvents="none">TC</text>
        })}

        {/* Símbolos de pieza completa (convención de la ficha) */}
        {r === 'x' && (
          <g stroke={col} strokeWidth={3} strokeLinecap="round" pointerEvents="none">
            <line x1={5} y1={5} x2={TW - 5} y2={TW - 5} /><line x1={TW - 5} y1={5} x2={5} y2={TW - 5} />
          </g>
        )}
        {r === 'circulo' && <circle cx={cx} cy={cy} r={TW / 2 - 1.5} fill="none" stroke={col} strokeWidth={2.4} pointerEvents="none" />}
        {r === 'doble_circulo' && (
          <g fill="none" pointerEvents="none">
            <circle cx={cx} cy={cy} r={TW / 2 - 5} stroke={col} strokeWidth={2.2} />
            <circle cx={cx} cy={cy} r={TW / 2 - 1.5} stroke={col2} strokeWidth={2.2} />
          </g>
        )}
        {r === 'incisal' && <line x1={3} y1={apiceArriba ? TW - 2 : 2} x2={TW - 3} y2={apiceArriba ? TW - 2 : 2} stroke={col} strokeWidth={4} strokeLinecap="round" pointerEvents="none" />}
        {r === 'doble_linea' && (
          <g stroke={col} strokeWidth={2.4} pointerEvents="none">
            <line x1={0} y1={cy - 4} x2={TW} y2={cy - 4} /><line x1={0} y1={cy + 4} x2={TW} y2={cy + 4} />
          </g>
        )}
        {r === 'erupcionar' && (
          <g stroke={col} strokeWidth={2.4} fill="none" strokeLinecap="round" pointerEvents="none">
            <line x1={cx - 6} y1={apiceArriba ? TW - 3 : 3} x2={cx - 6} y2={cy} /><line x1={cx + 6} y1={apiceArriba ? TW - 3 : 3} x2={cx + 6} y2={cy} />
            <path d={apiceArriba ? `M ${cx - 9} ${cy + 3} L ${cx - 6} ${cy} L ${cx - 3} ${cy + 3}` : `M ${cx - 9} ${cy - 3} L ${cx - 6} ${cy} L ${cx - 3} ${cy - 3}`} />
            <path d={apiceArriba ? `M ${cx + 3} ${cy + 3} L ${cx + 6} ${cy} L ${cx + 9} ${cy + 3}` : `M ${cx + 3} ${cy - 3} L ${cx + 6} ${cy} L ${cx + 9} ${cy - 3}`} />
          </g>
        )}
      </g>
    </g>
  )
}

// ── Ícono de referencia (mini-SVG fiel al símbolo real de cada prestación) ──
const ICON = 18

function LegendIcon({ p }: { p: Prestacion }) {
  const c = COLORS[p.color]
  const c2 = p.color2 ? COLORS[p.color2] : c
  const cx = ICON / 2, cy = ICON / 2
  const box = (children: React.ReactNode) => (
    <svg width={ICON} height={ICON} viewBox={`0 0 ${ICON} ${ICON}`} className="flex-shrink-0" aria-hidden="true">
      {children}
    </svg>
  )

  switch (p.render) {
    case 'cara_fill':
    case 'oclusal_fill':
      return box(
        <rect x={1} y={1} width={ICON - 2} height={ICON - 2} rx={2} fill={c} stroke="#cbd5e1" strokeWidth={0.8} />,
      )
    case 'cara_dual':
      return box(
        <rect x={1.5} y={1.5} width={ICON - 3} height={ICON - 3} rx={2} fill={c} stroke={c2} strokeWidth={2} />,
      )
    case 'tc':
      return box(
        <>
          <rect x={1} y={1} width={ICON - 2} height={ICON - 2} rx={2} fill="#ffffff" stroke="#cbd5e1" strokeWidth={0.8} />
          <text x={cx} y={cy + 3} textAnchor="middle" fontSize={7.5} fontWeight={700} fill={c}>TC</text>
        </>,
      )
    case 'pieza_fill':
      return box(<rect x={1} y={1} width={ICON - 2} height={ICON - 2} rx={3} fill={c} />)
    case 'x':
      return box(
        <g stroke={c} strokeWidth={2.4} strokeLinecap="round">
          <line x1={3} y1={3} x2={ICON - 3} y2={ICON - 3} />
          <line x1={ICON - 3} y1={3} x2={3} y2={ICON - 3} />
        </g>,
      )
    case 'circulo':
      return box(<circle cx={cx} cy={cy} r={ICON / 2 - 2} fill="none" stroke={c} strokeWidth={2.2} />)
    case 'doble_circulo':
      return box(
        <g fill="none">
          <circle cx={cx} cy={cy} r={ICON / 2 - 4.5} stroke={c} strokeWidth={1.8} />
          <circle cx={cx} cy={cy} r={ICON / 2 - 1.5} stroke={c2} strokeWidth={1.8} />
        </g>,
      )
    case 'incisal':
      return box(<line x1={2} y1={cy} x2={ICON - 2} y2={cy} stroke={c} strokeWidth={3.5} strokeLinecap="round" />)
    case 'erupcionar':
      return box(
        <g stroke={c} strokeWidth={1.8} fill="none" strokeLinecap="round">
          <line x1={cx - 5} y1={ICON - 2} x2={cx - 5} y2={4} />
          <path d={`M ${cx - 8} 7 L ${cx - 5} 3 L ${cx - 2} 7`} />
          <line x1={cx + 5} y1={ICON - 2} x2={cx + 5} y2={4} />
          <path d={`M ${cx + 2} 7 L ${cx + 5} 3 L ${cx + 8} 7`} />
        </g>,
      )
    case 'doble_linea':
      return box(
        <g stroke={c} strokeWidth={2}>
          <line x1={2} y1={cy - 3} x2={ICON - 2} y2={cy - 3} />
          <line x1={2} y1={cy + 3} x2={ICON - 2} y2={cy + 3} />
        </g>,
      )
    case 'punto':
      return box(<circle cx={cx} cy={cy} r={3.5} fill={c} />)
    case 'cuadrito':
      return box(<rect x={cx - 4} y={cy - 4} width={8} height={8} fill="none" stroke={c} strokeWidth={1.8} />)
    case 'triangulo':
      return box(
        <polygon points={`${cx - 6},${cy - 4} ${cx + 6},${cy - 4} ${cx},${cy + 6}`} fill={c} stroke={c} strokeWidth={1.2} />,
      )
    case 'margen_line':
      return box(
        <path d={`M 1 ${cy + 3} Q ${cx / 2} ${cy - 4}, ${cx} ${cy + 3} T ${ICON - 1} ${cy + 3}`} fill="none" stroke={c} strokeWidth={2} />,
      )
    case 'inter_linea':
      return box(
        <g stroke={c} strokeWidth={1.8}>
          <line x1={3} y1={cy} x2={ICON - 3} y2={cy} />
          <line x1={3} y1={cy - 3} x2={3} y2={cy + 3} />
          <line x1={ICON - 3} y1={cy - 3} x2={ICON - 3} y2={cy + 3} />
        </g>,
      )
    case 'inter_flecha':
      return box(
        <g stroke={c} strokeWidth={2} fill="none" strokeLinecap="round">
          <line x1={cx} y1={ICON - 2} x2={cx} y2={3} />
          <path d={`M ${cx - 4} 7 L ${cx} 3 L ${cx + 4} 7`} />
        </g>,
      )
    case 'conector':
      return box(<line x1={2} y1={cy} x2={ICON - 2} y2={cy} stroke={c} strokeWidth={2.4} strokeLinecap="round" />)
    default:
      return box(<rect x={1} y={1} width={ICON - 2} height={ICON - 2} rx={2} fill={c} />)
  }
}

// ── Componente principal ──────────────────────────────────────────
interface Props {
  value?: OdontogramMark[]
  onChange?: (marks: OdontogramMark[]) => void
  readOnly?: boolean
  compacto?: boolean
}

export function Odontogram({ value = [], onChange, readOnly = false, compacto = false }: Props) {
  const [marks, setMarks] = useState<Record<string, OdontogramMark>>({})
  const [presId, setPresId] = useState<string>('caries')
  const [gradoFurca, setGradoFurca] = useState<number>(1)
  const [borrar, setBorrar] = useState(false)
  const [verTemp, setVerTemp] = useState<boolean | null>(null)
  const hayTemp = value.some((m) => m.diente >= 51)
  const mostrarTemp = verTemp ?? hayTemp

  useEffect(() => {
    const map: Record<string, OdontogramMark> = {}
    for (const m of value) map[key(m.diente, m.cara)] = m
    setMarks(map)
  }, [JSON.stringify(value)]) // eslint-disable-line react-hooks/exhaustive-deps

  const pres = P_BY_ID[presId]

  function emit(next: Record<string, OdontogramMark>) {
    setMarks(next)
    onChange?.(Object.values(next))
  }

  function slotCara(p: Prestacion, caraClick: Cara): Cara {
    switch (p.slot) {
      case 'cara': return caraClick
      case 'pieza': return 'TODO'
      case 'apice': return 'APICE'
      case 'furca': return 'FURCA'
      case 'margen': return 'MARGEN'
      case 'inter': return 'INTER'
      case 'unida': return 'UNIDA'
    }
  }

  function aplicar(diente: number, caraClick: Cara) {
    if (borrar) {
      const next = { ...marks }
      // borra la cara tocada + todos los slots de símbolo del diente
      for (const c of [caraClick, 'TODO', 'APICE', 'FURCA', 'MARGEN', 'INTER', 'UNIDA'] as Cara[]) {
        delete next[key(diente, c)]
      }
      emit(next)
      return
    }
    if (!pres) return
    // Tocar la silueta (raíz/corona) con una prestación de caras: sólo el conducto se ubica ahí
    if (caraClick === 'TODO' && pres.slot === 'cara') {
      if (pres.render !== 'tc') return
      caraClick = 'O'
    }
    const cara = slotCara(pres, caraClick)
    const grupo: Grupo = pres.color === 'rojo' ? 'existente' : 'por_hacer'
    const tipo = pres.grados ? `${pres.id}_${gradoFurca}` : pres.id
    const next = { ...marks, [key(diente, cara)]: { diente, cara, grupo, tipo } }
    emit(next)
  }

  // Conectores entre piezas (INTER: diastema/empaquetamiento ; UNIDA: puente/prótesis)
  function conectores(fila: number[], apiceArriba: boolean) {
    const els: JSX.Element[] = []
    const baseY = sqTop(apiceArriba) + TW / 2
    for (let i = 0; i < fila.length; i++) {
      const d = fila[i]
      const xi = stepX(i)
      // INTER: relación con el siguiente diente en pantalla
      const inter = marks[key(d, 'INTER')]
      if (inter && i < fila.length - 1) {
        const p = presDe(inter.tipo).p!
        const c = COLORS[p.color]
        const x1 = xi + TW, x2 = stepX(i + 1)
        const midx = (x1 + x2) / 2
        if (p.render === 'inter_linea') {
          els.push(<g key={`in${d}`} stroke={c} strokeWidth={2}>
            <line x1={x1} y1={baseY} x2={x2} y2={baseY} />
            <line x1={x1} y1={baseY - 4} x2={x1} y2={baseY + 4} />
            <line x1={x2} y1={baseY - 4} x2={x2} y2={baseY + 4} />
          </g>)
        } else { // flecha empaquetamiento
          els.push(<g key={`in${d}`} stroke={c} strokeWidth={2} fill="none" strokeLinecap="round">
            <line x1={midx} y1={baseY + 6} x2={midx} y2={baseY - 8} />
            <path d={`M ${midx - 4} ${baseY - 4} L ${midx} ${baseY - 8} L ${midx + 4} ${baseY - 4}`} />
          </g>)
        }
      }
      // UNIDA: conecta con el siguiente si ambos están unidos
      const uni = marks[key(d, 'UNIDA')]
      if (uni && i < fila.length - 1 && marks[key(fila[i + 1], 'UNIDA')]) {
        const p = presDe(uni.tipo).p!
        els.push(<line key={`un${d}`} x1={xi + TW / 2} y1={baseY + 6} x2={stepX(i + 1) + TW / 2} y2={baseY + 6} stroke={COLORS[p.color]} strokeWidth={2.5} />)
      }
    }
    return els
  }

  const cats = Array.from(new Set(PRESTACIONES.map((p) => p.cat)))

  return (
    <div className="space-y-4">
      {/* Barra de herramientas */}
      {!readOnly && (
        <div className="bg-white rounded-xl border border-gray-200 p-3 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-gray-600">
              {borrar ? <b className="text-gray-900">Modo borrar: tocá lo que querés quitar</b> : <>Marcando: <b className="text-gray-900">{pres?.label}</b> <span className={pres?.color === 'rojo' ? 'text-red-600' : 'text-blue-600'}>({pres?.color === 'rojo' ? 'existente' : 'a realizar'})</span></>}
            </span>
            {pres?.grados && (
              <div className="flex items-center gap-1">
                <span className="text-xs text-gray-500">Grado:</span>
                {[1, 2, 3].map((g) => (
                  <button key={g} onClick={() => setGradoFurca(g)}
                    className={`w-7 h-7 rounded-lg border text-sm ${gradoFurca === g ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-gray-600 border-gray-200'}`}>
                    {g}
                  </button>
                ))}
              </div>
            )}

            <button
              onClick={() => setBorrar((b) => !b)}
              className={`ml-auto px-3 py-1.5 rounded-lg border text-sm font-medium ${borrar ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}
            >
              Borrar
            </button>
          </div>
          <div className="space-y-2">
            {cats.map((cat) => (
              <div key={cat}>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400 mb-1">{cat}</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-1">
                  {PRESTACIONES.filter((p) => p.cat === cat).map((p) => (
                    <button key={p.id} type="button" onClick={() => { setPresId(p.id); setBorrar(false) }} title={p.label}
                      className={cn('flex items-center gap-1.5 px-1.5 py-1 rounded-md border text-left text-xs leading-tight transition-colors',
                        presId === p.id && !borrar ? 'border-gray-900 bg-gray-900 text-white' : 'border-transparent text-gray-700 hover:bg-gray-100')}>
                      <span className="bg-white rounded p-px flex-shrink-0"><LegendIcon p={p} /></span>
                      <span>{p.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className={cn('hidden sm:block text-xs text-gray-400', compacto && 'sm:hidden')}>
            Elegí la prestación (el color es automático) y tocá el diente: las de “Caras” se marcan en la cara que tocás; las de pieza, raíz o entre-piezas se aplican con un click en el diente. Para diastema/empaquetamiento/puente, la marca conecta con el diente de la derecha.
          </p>
        </div>
      )}

      {/* Arcadas en celular: lado derecho y lado izquierdo, uno debajo del otro (sin deslizar) */}
      <div className="sm:hidden bg-white rounded-xl border border-gray-200 p-2 space-y-3">
        <div className="flex justify-end">
          <button type="button" onClick={() => setVerTemp((v) => !v)}
            className={cn('px-2.5 py-1 rounded-full border text-xs', mostrarTemp ? 'bg-gray-900 text-white border-gray-900' : 'border-gray-300 text-gray-500')}>
            {mostrarTemp ? 'Ocultar temporarios' : 'Ver temporarios'}
          </button>
        </div>
        {([
          ['Lado derecho del paciente', FILA_SUP.slice(0, 8), FILA_TSUP.slice(0, 8), FILA_TINF.slice(0, 8), FILA_INF.slice(0, 8)],
          ['Lado izquierdo del paciente', FILA_SUP.slice(8), FILA_TSUP.slice(8), FILA_TINF.slice(8), FILA_INF.slice(8)],
        ] as const).map(([titulo, sup, tsup, tinf, inf]) => (
          <div key={titulo}>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400 px-1 mb-0.5">{titulo}</p>
            {([[sup, true, false], ...(mostrarTemp ? [[tsup, true, true], [tinf, false, true]] : []), [inf, false, false]] as [readonly number[], boolean, boolean][]).map(([fila, arriba, temp], k) => (
              <div key={k} className={cn(temp && 'bg-slate-50/80 rounded-md', !arriba && !temp && 'border-t border-dashed border-gray-200 mt-1 pt-1')}>
                <svg viewBox={`0 0 ${halfWidth} ${rowHeight}`} className="block w-full h-auto">
                  {fila.map((d, i) => d ? <ToothSVG key={d} diente={d} x={stepX(i)} apiceArriba={arriba} marks={marks} onZone={(c) => aplicar(d, c)} readOnly={readOnly} /> : null)}
                  {!temp && conectores([...fila], arriba)}
                </svg>
              </div>
            ))}
          </div>
        ))}
      </div>

      {/* Arcadas */}
      <div className="hidden sm:block bg-white rounded-xl border border-gray-200 p-3 sm:p-4 overflow-x-auto">
        <div className="mx-auto" style={{ minWidth: rowWidth, maxWidth: Math.round(rowWidth * 1.35) }}>
          <div className="flex items-center justify-between text-[11px] font-medium text-gray-400 uppercase tracking-wide px-3 mb-1">
            <span>Derecha del paciente</span>
            <button type="button" onClick={() => setVerTemp((v) => !v)}
              className={cn('normal-case tracking-normal px-2 py-0.5 rounded-full border text-[11px]', mostrarTemp ? 'bg-gray-900 text-white border-gray-900' : 'border-gray-300 text-gray-500 hover:bg-gray-50')}>
              {mostrarTemp ? 'Ocultar temporarios' : 'Ver temporarios'}
            </button>
            <span>Izquierda del paciente</span>
          </div>
          <svg viewBox={`0 0 ${rowWidth} ${rowHeight}`} className="block w-full h-auto">
            <line x1={stepX(8) - MID / 2 - GAP / 2} x2={stepX(8) - MID / 2 - GAP / 2} y1={0} y2={rowHeight} stroke="#e2e8f0" strokeDasharray="3 3" />
            {FILA_SUP.map((d, i) => (
              <ToothSVG key={d} diente={d} x={stepX(i)} apiceArriba marks={marks} onZone={(c) => aplicar(d, c)} readOnly={readOnly} />
            ))}
            {conectores(FILA_SUP, true)}
          </svg>
          {mostrarTemp && (
            <div className="my-1 py-1 bg-slate-50/70 rounded-lg">
              <svg viewBox={`0 0 ${rowWidth} ${rowHeight}`} className="block w-full h-auto">
                <line x1={stepX(8) - MID / 2 - GAP / 2} x2={stepX(8) - MID / 2 - GAP / 2} y1={0} y2={rowHeight} stroke="#e2e8f0" strokeDasharray="3 3" />
                {FILA_TSUP.map((d, i) => d ? <ToothSVG key={d} diente={d} x={stepX(i)} apiceArriba marks={marks} onZone={(c) => aplicar(d, c)} readOnly={readOnly} /> : null)}
              </svg>
              <svg viewBox={`0 0 ${rowWidth} ${rowHeight}`} className="block w-full h-auto">
                <line x1={stepX(8) - MID / 2 - GAP / 2} x2={stepX(8) - MID / 2 - GAP / 2} y1={0} y2={rowHeight} stroke="#e2e8f0" strokeDasharray="3 3" />
                {FILA_TINF.map((d, i) => d ? <ToothSVG key={d} diente={d} x={stepX(i)} apiceArriba={false} marks={marks} onZone={(c) => aplicar(d, c)} readOnly={readOnly} /> : null)}
              </svg>
            </div>
          )}
          <div className="border-t border-dashed border-gray-200 my-1" style={{ width: rowWidth }} />
          <svg viewBox={`0 0 ${rowWidth} ${rowHeight}`} className="block w-full h-auto">
            <line x1={stepX(8) - MID / 2 - GAP / 2} x2={stepX(8) - MID / 2 - GAP / 2} y1={0} y2={rowHeight} stroke="#e2e8f0" strokeDasharray="3 3" />
            {FILA_INF.map((d, i) => (
              <ToothSVG key={d} diente={d} x={stepX(i)} apiceArriba={false} marks={marks} onZone={(c) => aplicar(d, c)} readOnly={readOnly} />
            ))}
            {conectores(FILA_INF, false)}
          </svg>
          <div className="flex justify-between text-[11px] font-medium text-gray-400 uppercase tracking-wide px-3 mt-1">
            <span>Superior arriba · Inferior abajo</span>
            <span><span className="inline-block w-2 h-2 rounded-full bg-red-600 mr-1" />Existente <span className="inline-block w-2 h-2 rounded-full bg-blue-600 ml-3 mr-1" />A realizar</span>
          </div>
        </div>
      </div>

      {/* Leyenda */}
      {readOnly && <details className="bg-white rounded-xl border border-gray-200 p-3" open={!compacto}>
        <summary className="text-xs font-semibold text-gray-500 uppercase mb-2 cursor-pointer">Referencias</summary>
        <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-x-4 gap-y-2 text-xs text-gray-600">
          {PRESTACIONES.map((p) => (
            <span key={p.id} className="flex items-center gap-2">
              <LegendIcon p={p} />
              {p.label}
            </span>
          ))}
        </div>
      </details>}
    </div>
  )
}

// Nombre legible de una marca (para presupuestos e historial)
export function prestacionLabel(tipo?: string): string {
  const { p, grado } = presDe(tipo)
  if (!p) return tipo ?? 'Prestación'
  return grado ? `${p.label} (grado ${grado})` : p.label
}
