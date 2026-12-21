import type { Metadata } from 'next'
import '@/components/sops/sops.css'

export const metadata: Metadata = { title: "SOP's" }

export default function CapaDeSops({ children }: { children: React.ReactNode }) {
  return children
}
