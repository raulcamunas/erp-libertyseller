/**
 * Lo de la hoja que también lee el servidor (las páginas y loading.tsx). Va aparte de Hoja.tsx porque ese fichero es solo de navegador
 * ('use client') y el servidor no puede llamar a sus funciones: al hacerlo, SOP's se caía (21 dic 2026).
 */
export type Hoja = 'papel' | 'oscuro'
export const COOKIE_DE_HOJA = 'sops_hoja'
/** Lo que se guardó en la cookie, o nada si quien lee no ha elegido */
export const hojaDeCookie = (v: string | undefined): Hoja | undefined => (v === 'papel' || v === 'oscuro' ? v : undefined)
export const claseDeHoja = (h: Hoja) => (h === 'papel' ? 'sop-papel' : 'sop-grafito')
