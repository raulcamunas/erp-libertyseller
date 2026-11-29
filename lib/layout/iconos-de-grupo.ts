import {
  BookOpenText,
  Briefcase,
  BriefcaseBusiness,
  Calendar,
  ChartColumn,
  Coins,
  Folder,
  Handshake,
  Heart,
  LayoutGrid,
  Mail,
  Megaphone,
  Package,
  Rocket,
  Settings,
  ShoppingCart,
  Sparkles,
  Star,
  Store,
  Truck,
  Users,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react'

/**
 * LOS ICONOS QUE SE PUEDEN ELEGIR PARA UN GRUPO DEL MENÚ (editor «Editar menú»). Se guarda el NOMBRE (la clave), no el componente: la configuración de cada persona es JSON.
 * Añadir uno es una línea; quitar uno deja los grupos que lo usaban con la carpeta.
 */
export const ICONOS_DE_GRUPO: Readonly<Record<string, LucideIcon>> = {
  carpeta: Folder,
  maletin: Briefcase,
  cuentas: BriefcaseBusiness,
  trato: Handshake,
  libro: BookOpenText,
  llave: Wrench,
  monedas: Coins,
  tienda: Store,
  carrito: ShoppingCart,
  paquete: Package,
  camion: Truck,
  grafica: ChartColumn,
  megafono: Megaphone,
  personas: Users,
  calendario: Calendar,
  correo: Mail,
  ajustes: Settings,
  estrella: Star,
  corazon: Heart,
  cohete: Rocket,
  rayo: Zap,
  brillo: Sparkles,
  rejilla: LayoutGrid,
}

export const iconoDeGrupo = (nombre: string | null | undefined): LucideIcon | null => (nombre && ICONOS_DE_GRUPO[nombre]) || null
