// Llamadas sin login para las páginas que abre el paciente (firma y anamnesis por enlace)
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1'

export async function publicApi<T = any>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_URL}/public${path}`, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const m = (data as any)?.message
    throw new Error(Array.isArray(m) ? m.join(' · ') : m || (res.status === 404 ? 'El enlace no es válido' : 'No se pudo completar. Probá de nuevo.'))
  }
  return data as T
}
