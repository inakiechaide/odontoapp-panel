'use client'
import { useUIStore } from '@/stores/ui.store'
import { NewAppointmentModal } from '@/components/agenda/NewAppointmentModal'
import { AppointmentDetailModal } from '@/components/agenda/AppointmentDetailModal'
import { BlockModal } from '@/components/agenda/BlockModal'

export function ModalManager() {
  const { activeModal } = useUIStore()
  if (activeModal === 'new-appointment') return <NewAppointmentModal />
  if (activeModal === 'appointment-detail') return <AppointmentDetailModal />
  if (activeModal === 'new-block') return <BlockModal />
  return null
}
