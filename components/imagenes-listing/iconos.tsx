/**
 * IMÁGENES DE LISTING · LOS ICONOS que puede elegir la IA (ICONOS_DISPONIBLES en lib/imagenes-listing/plan.ts) dibujados con lucide.
 * Son SVG en línea: salen igual en pantalla y en la imagen exportada.
 */
import {
  Apple, Award, Baby, Backpack, BadgeCheck, Bath, BatteryFull, Bed, Bike, BookOpen, Cable, Camera, Car, Cat, ChartColumn, Check, ChefHat, Clock,
  Coffee, Cookie, Cpu, Crown, Dog, Drill, Droplet, Dumbbell, Feather, Fingerprint, Fish, Flame, Flower2, Gamepad2, Gem, Gift, Glasses, Hammer, Hand,
  Headphones, Heart, HeartPulse, Hourglass, House, Infinity as Infinito, Layers, Leaf, Lightbulb, Lock, Luggage, MapPin, Medal, Milk, Monitor, Moon,
  Mountain, Music, Package, Paintbrush, Palette, PawPrint, PiggyBank, Pill, Plane, Plug, Puzzle, Recycle, Repeat, Ruler, Scissors, Search, Settings,
  Shield, ShieldCheck, Shirt, SlidersHorizontal, Smartphone, Snowflake, Sofa, Sparkles, Speaker, Sprout, Star, Store, Sun, Thermometer, Timer,
  TreeDeciduous, Trophy, Truck, Umbrella, Users, Utensils, Volume2, Waves, Weight, Wheat, Wifi, Wine, Wrench, X, Zap, type LucideIcon,
} from 'lucide-react'

export const ICONOS: Record<string, LucideIcon> = {
  mano: Hand, ubicacion: MapPin, cordon: Cable, madera: TreeDeciduous, musica: Music, sonido: Volume2, estrella: Star, escudo: Shield, medalla: Medal,
  corazon: Heart, regalo: Gift, caja: Package, herramienta: Wrench, medida: Ruler, peso: Weight, ajustable: SlidersHorizontal, personas: Users, rayo: Zap,
  hoja: Leaf, gota: Droplet, fuego: Flame, frio: Snowflake, reloj: Clock, bateria: BatteryFull, wifi: Wifi, sol: Sun, luna: Moon, cocina: ChefHat,
  bebe: Baby, mascota: PawPrint, casa: House, coche: Car, deporte: Dumbbell, viaje: Plane, limpieza: Sparkles, salud: HeartPulse, seguridad: ShieldCheck,
  eco: Recycle, agua: Waves, temperatura: Thermometer, luz: Lightbulb, pantalla: Monitor, movil: Smartphone, libro: BookOpen, camara: Camera, cafe: Coffee,
  copa: Wine, comida: Utensils, garantia: BadgeCheck, envio: Truck, tiempo: Timer, lupa: Search, engranaje: Settings, candado: Lock, tijeras: Scissors,
  pincel: Paintbrush, puzzle: Puzzle, juego: Gamepad2, trofeo: Trophy, grafico: ChartColumn, ahorro: PiggyBank, ropa: Shirt, cama: Bed, sofa: Sofa,
  bano: Bath, huella: Fingerprint, paleta: Palette, joya: Gem, pluma: Feather, montana: Mountain, bici: Bike, pez: Fish, fruta: Apple, trigo: Wheat,
  leche: Milk, galleta: Cookie, perro: Dog, gato: Cat, pastilla: Pill, martillo: Hammer, taladro: Drill, enchufe: Plug, auriculares: Headphones,
  altavoz: Speaker, chip: Cpu, gafas: Glasses, paraguas: Umbrella, tienda: Store, mochila: Backpack, maleta: Luggage, capas: Layers, infinito: Infinito,
  repetir: Repeat, premio: Award, corona: Crown, flor: Flower2, brote: Sprout, check: Check, equis: X, espera: Hourglass,
}

export function IconoListing({ nombre, tam, color, grosor = 1.8, style }: { nombre: string; tam: number | string; color: string; grosor?: number; style?: React.CSSProperties }) {
  const I = ICONOS[nombre] ?? Star
  return <I width={tam} height={tam} color={color} strokeWidth={grosor} style={{ flex: 'none', ...style }} aria-hidden />
}
