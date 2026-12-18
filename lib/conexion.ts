import { create } from 'zustand'

// Estado de la conexión con el servidor (para avisar cuando "está despertando")
export const useConexion = create<{ lentas: number; reintentando: boolean; set: (p: Partial<{ lentas: number; reintentando: boolean }>) => void }>((set) => ({
  lentas: 0,
  reintentando: false,
  set: (p) => set(p),
}))
