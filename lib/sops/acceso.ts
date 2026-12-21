/** SOP's es del equipo de la casa: administradores, CEO y empleados, sin casilla. Ni partners, ni clientes, ni jugadores. PURO: lo usan el menú, Inicio, la página y la ruta de las capturas */
export const APP_SOPS = 'sops'
export const esDelEquipo = (rol: string | null | undefined): boolean => rol === 'admin' || rol === 'employee'
