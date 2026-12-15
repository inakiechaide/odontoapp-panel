// Interpreta frases dictadas para el odontograma, por ejemplo:
// "16 caries oclusal y mesial", "38 extracción", "11 y 21 restauración vestibular",
// "36 conducto realizado", "46 furca grado 2", "pieza uno seis corona"
import { crearMarca, usaCaras, type Cara, type OdontogramMark } from './Odontogram'

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

const UNIDADES: Record<string, number> = { cero: 0, uno: 1, una: 1, un: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9 }
const ESPECIALES: Record<string, number> = {
  diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
  veinte: 20, veintiuno: 21, veintiun: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29,
}
const DECENAS: Record<string, number> = { treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80 }

// Prestaciones: frases (sin acentos) → id del odontograma. Las más largas primero.
const PRESTACIONES: [string, string][] = ([
  ['conducto realizado', 'conducto_realizado'], ['endodoncia realizada', 'conducto_realizado'], ['tratamiento de conducto realizado', 'conducto_realizado'], ['con conducto', 'conducto_realizado'], ['endodonciado', 'conducto_realizado'],
  ['tratamiento de conducto', 'conducto'], ['conducto', 'conducto'], ['endodoncia', 'conducto'],
  ['restauracion filtrada', 'restauracion_filtrada'], ['obturacion filtrada', 'restauracion_filtrada'], ['caries secundaria', 'restauracion_filtrada'],
  ['restauracion', 'restauracion'], ['obturacion', 'restauracion'], ['obturado', 'restauracion'], ['amalgama', 'restauracion'], ['composite', 'restauracion'], ['resina', 'restauracion'],
  ['surco profundo cariado', 'surco_cariado'], ['surco cariado', 'surco_cariado'],
  ['caries', 'caries'], ['cariado', 'caries'], ['carie', 'caries'],
  ['implante', 'implante'],
  ['resto radicular', 'resto_radicular'], ['restos radiculares', 'resto_radicular'], ['raiz', 'resto_radicular'],
  ['ausente por no erupcion', 'ausente_no_erupcion'], ['no erupcionado', 'ausente_no_erupcion'], ['retenido', 'ausente_no_erupcion'],
  ['ausente por exfoliacion', 'ausente_exfoliacion'], ['exfoliado', 'ausente_exfoliacion'],
  ['ausente', 'ausente'], ['extraido', 'ausente'], ['perdido', 'ausente'], ['falta', 'ausente'],
  ['corona filtrada', 'corona_filtrada'], ['corona', 'corona'],
  ['facetas', 'facetas'], ['faceta', 'facetas'], ['carilla', 'facetas'], ['atricion', 'facetas'], ['desgaste', 'facetas'],
  ['a erupcionar', 'erupcionar'], ['por erupcionar', 'erupcionar'], ['erupcionar', 'erupcionar'],
  ['indicado a extraccion', 'extraccion'], ['para extraer', 'extraccion'], ['extraccion', 'extraccion'], ['exodoncia', 'extraccion'], ['extraer', 'extraccion'],
  ['fistula', 'fistula'],
  ['lesion periapical', 'periapical'], ['periapical', 'periapical'], ['absceso', 'periapical'],
  ['ortodoncia', 'ortodoncia'], ['bracket', 'ortodoncia'],
  ['lesion de furca', 'furca'], ['furca', 'furca'],
  ['margen gingival', 'margen_gingival'], ['recesion', 'margen_gingival'],
  ['diastema', 'diastema'], ['empaquetamiento', 'empaquetamiento'],
  ['puente', 'puente'], ['protesis', 'protesis'],
] as [string, string][]).sort((a, b) => b[0].length - a[0].length)

const CARAS: Record<string, Cara> = {
  oclusal: 'O', incisal: 'O', mesial: 'M', distal: 'D', vestibular: 'V', bucal: 'V', labial: 'V',
  lingual: 'L', palatino: 'L', palatina: 'L', palatal: 'L',
}
const LETRA: Record<string, Cara> = { o: 'O', i: 'O', m: 'M', d: 'D', v: 'V', b: 'V', l: 'L', p: 'L' }

const dienteValido = (n: number) => {
  const q = Math.floor(n / 10), d = n % 10
  return (q >= 1 && q <= 4 && d >= 1 && d <= 8) || (q >= 5 && q <= 8 && d >= 1 && d <= 5)
}

type Tok = { t: 'num'; v: number } | { t: 'pres'; v: string } | { t: 'cara'; v: Cara[] } | { t: 'grado'; v: number } | { t: 'txt'; v: string }

function tokenizar(texto: string): Tok[] {
  let s = ` ${norm(texto).replace(/[.,;:]/g, ' , ').replace(/\s+/g, ' ')} `
  // Marcar las prestaciones primero (frases de varias palabras)
  const presHallada: string[] = []
  for (const [frase, id] of PRESTACIONES) {
    const re = new RegExp(`(?<=\\s)${frase}(?=\\s)`, 'g')
    s = s.replace(re, () => { presHallada.push(id); return ` §${presHallada.length - 1}§ ` })
  }
  const words = s.trim().split(/\s+/)
  const out: Tok[] = []
  for (let i = 0; i < words.length; i++) {
    const w = words[i]
    const m = w.match(/^§(\d+)§$/)
    if (m) { out.push({ t: 'pres', v: presHallada[Number(m[1])] }); continue }
    if (w === 'grado' && i + 1 < words.length) {
      const n = /^\d$/.test(words[i + 1]) ? Number(words[i + 1]) : UNIDADES[words[i + 1]]
      if (n >= 1 && n <= 3) { out.push({ t: 'grado', v: n }); i++; continue }
    }
    // Números: "16", "dieciseis", "cuarenta y ocho", "uno seis"
    if (/^\d{2}$/.test(w)) { out.push({ t: 'num', v: Number(w) }); continue }
    if (/^\d$/.test(w) && i + 1 < words.length && /^\d$/.test(words[i + 1])) { out.push({ t: 'num', v: Number(w + words[i + 1]) }); i++; continue }
    if (ESPECIALES[w] !== undefined) { out.push({ t: 'num', v: ESPECIALES[w] }); continue }
    if (DECENAS[w] !== undefined) {
      let v = DECENAS[w]
      if (words[i + 1] === 'y' && UNIDADES[words[i + 2]] !== undefined) { v += UNIDADES[words[i + 2]]; i += 2 }
      out.push({ t: 'num', v }); continue
    }
    if (UNIDADES[w] !== undefined && i + 1 < words.length && (UNIDADES[words[i + 1]] !== undefined || /^\d$/.test(words[i + 1]))) {
      const b = UNIDADES[words[i + 1]] ?? Number(words[i + 1])
      out.push({ t: 'num', v: UNIDADES[w] * 10 + b }); i++; continue
    }
    if (CARAS[w]) { out.push({ t: 'cara', v: [CARAS[w]] }); continue }
    // Abreviaturas de caras: "mod", "do", "ov"… (solo después de una prestación)
    const prev = out[out.length - 1]
    if (/^[omdvlbpi]{1,4}$/.test(w) && prev && (prev.t === 'pres' || prev.t === 'cara') && !(w === 'o' && words[i + 1] && CARAS[words[i + 1]])) {
      out.push({ t: 'cara', v: Array.from(new Set(w.split('').map((c) => LETRA[c]))) }); continue
    }
    out.push({ t: 'txt', v: w })
  }
  return out
}

export interface Propuesta { mark: OdontogramMark; frase: string }

export function interpretar(texto: string): { propuestas: Propuesta[]; noEntendido: string[] } {
  const toks = tokenizar(texto)
  const propuestas: Propuesta[] = []
  const noEntendido: string[] = []
  let dientes: number[] = []
  let ultimoFueNum = false
  let pend: { id: string; caras: Cara[]; grado?: number; dientes: number[] } | null = null
  let sueltos: string[] = []

  const cerrar = () => {
    if (!pend) return
    if (!pend.dientes.length) { noEntendido.push(`${pend.id.replace(/_/g, ' ')} (falta el número de pieza)`); pend = null; return }
    const caras = pend.caras.length && usaCaras(pend.id) ? pend.caras : [null]
    for (const d of pend.dientes) {
      for (const c of caras) {
        const m = crearMarca(pend.id, d, c, pend.grado)
        if (m) propuestas.push({ mark: m, frase: `${d} ${pend.id.replace(/_/g, ' ')}${c ? ` ${c}` : ''}` })
      }
    }
    pend = null
  }

  for (const tk of toks) {
    if (tk.t === 'num') {
      if (!dienteValido(tk.v)) { noEntendido.push(`pieza ${tk.v}`); continue }
      // "caries en la 27": la prestación vino antes que la pieza
      if (pend && (!pend.dientes.length || ultimoFueNum)) { pend.dientes.push(tk.v); dientes = [...pend.dientes]; ultimoFueNum = true; continue }
      if (!ultimoFueNum) { cerrar(); dientes = [] }
      dientes.push(tk.v)
      ultimoFueNum = true
      continue
    }
    if (tk.t === 'txt') {
      // "y", "pieza", "en", "la"… no cortan la lista de piezas
      if (!['y', 'e', ',', 'pieza', 'piezas', 'diente', 'dientes', 'en', 'la', 'el', 'de', 'del', 'con', 'cara', 'caras', 'tiene', 'hay', 'una', 'un', 'y/o'].includes(tk.v)) sueltos.push(tk.v)
      continue
    }
    ultimoFueNum = false
    if (tk.t === 'pres') {
      cerrar()
      pend = { id: tk.v, caras: [], dientes: [...dientes] }
      dientes = []
    } else if (tk.t === 'cara' && pend) {
      pend.caras.push(...tk.v.filter((c) => !pend!.caras.includes(c)))
    } else if (tk.t === 'grado' && pend) {
      pend.grado = tk.v
    }
  }
  cerrar()
  if (sueltos.length && !propuestas.length) noEntendido.push(sueltos.join(' '))

  // Sin duplicados (misma pieza y cara: gana la última)
  const unicas = new Map<string, Propuesta>()
  for (const p of propuestas) unicas.set(`${p.mark.diente}-${p.mark.cara}`, p)
  return { propuestas: Array.from(unicas.values()), noEntendido }
}
