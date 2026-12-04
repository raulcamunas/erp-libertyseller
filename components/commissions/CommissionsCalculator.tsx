'use client'

import { useState, useCallback, useEffect } from 'react'
import { Client, CommissionCalculationData, CommissionRow, CommissionException } from '@/lib/types/commissions'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Upload,
  FileText,
  X,
  Download,
  Save,
  Calculator,
  AlertCircle,
  Info,
} from 'lucide-react'
import { LibertyButton } from '@/components/ui/LibertyButton'
import { SaveReportModal } from './SaveReportModal'
import { DesglosePorMarca, esPorMarca } from './DesglosePorMarca'
import { cn } from '@/lib/utils'
import { createClient } from '@/lib/supabase/client'

interface CommissionsCalculatorProps {
  clients: Client[]
}

// Corta el nombre del producto en la primera coma o en el primer " - "
function getShortProductName(title?: string | null): string {
  if (!title) return ''
  const s = String(title).trim()
  if (!s) return ''
  const comma = s.indexOf(',')
  const hyphen = s.indexOf(' - ')
  let cut = -1
  if (comma >= 0 && hyphen >= 0) cut = Math.min(comma, hyphen)
  else if (comma >= 0) cut = comma
  else if (hyphen >= 0) cut = hyphen
  return cut >= 0 ? s.slice(0, cut).trim() : s
}

/**
 * Sellerboard deja bajar el mismo informe en CSV y en XLSX, y se usan los dos.
 * Antes solo se aceptaba CSV, así que con el XLSX delante había que abrirlo y
 * volver a guardarlo como CSV para poder subirlo.
 */
/**
 * Si un cálculo se hizo sobre el BENEFICIO en vez de sobre la facturación.
 *
 * Lo marca el propio cálculo (`summary.modoCalculo`), no el nombre del
 * cliente: así vale para cualquiera que se ponga en ese modo. Se acepta
 * también `totalBenefits` para los reportes de DIRU y SAUSI hechos antes de
 * que existiera la marca, que si no dejarían de verse bien.
 */
function esModoBeneficio(r: CommissionCalculationData | null): boolean {
  if (!r) return false
  return r.summary.modoCalculo === 'beneficio' || r.summary.totalBenefits !== undefined
}

const EXTENSIONES = ['.csv', '.xlsx', '.xls']

function esInformeValido(f: File): boolean {
  const nombre = f.name.toLowerCase()
  return f.type === 'text/csv' || EXTENSIONES.some((ext) => nombre.endsWith(ext))
}

export function CommissionsCalculator({ clients }: CommissionsCalculatorProps) {
  const [selectedClientId, setSelectedClientId] = useState<string>('')
  const [file, setFile] = useState<File | null>(null)
  const [filePreviousYear, setFilePreviousYear] = useState<File | null>(null) // Para ShoesF
  const [fileCurrentYear, setFileCurrentYear] = useState<File | null>(null) // Para ShoesF
  /** SHOPLAMP: el Tablero de productos de Sellerboard del mismo mes, para restar el envío antes de los 3.500 € */
  const [fileShipping, setFileShipping] = useState<File | null>(null)
  const [processing, setProcessing] = useState(false)
  const [result, setResult] = useState<CommissionCalculationData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [isDraggingPrevious, setIsDraggingPrevious] = useState(false)
  const [isDraggingCurrent, setIsDraggingCurrent] = useState(false)
  const [exceptions, setExceptions] = useState<CommissionException[]>([])
  const supabase = createClient()
  // Modalidad de beneficios para SAUSI (15% o 35%)
  const [sausiBenefitRate, setSausiBenefitRate] = useState<0.15 | 0.35>(0.15)

  // Obtener cliente seleccionado
  const selectedClient = clients.find(c => c.id === selectedClientId)
  
  // Detectar tipo de cliente para lógica de cálculo y UI
  const isShoesF =
    selectedClient?.name === 'ShoesF' ||
    selectedClient?.name === 'Farmacia Garrachon' ||
    (selectedClient as { modo_calculo?: string } | undefined)?.modo_calculo === 'excedente_anual'
  /**
   * Dos tasas, una por marca. Se decide por los datos del cliente y no por su
   * nombre: el resto del módulo va con `name === 'X'` y por eso hay que tocar
   * código cada vez que entra un cliente con un trato distinto.
   */
  const isPorMarca = Boolean(selectedClient?.marca_propia && selectedClient?.tasa_marca_propia != null)
  const dosFicheros = isShoesF || isPorMarca

  /**
   * EL CATÁLOGO DEL CLIENTE: cuántas referencias conoce el ERP.
   *
   * El informe de impuestos no trae marca, así que sin catálogo no se puede
   * partir la comisión. Se enseña ANTES de calcular —cuántas hay y de cuándo—
   * porque si está vacío o viejo, el reparto sale mal y no da ningún error: los
   * productos nuevos caen en «sin ubicar» y nadie los echa de menos.
   */
  const [catalogo, setCatalogo] = useState<{
    total: number
    marcaPropia: number
    actualizado: string | null
  } | null>(null)
  const [subiendoCatalogo, setSubiendoCatalogo] = useState(false)

  useEffect(() => {
    if (!isPorMarca || !selectedClientId) {
      setCatalogo(null)
      return
    }
    fetch(`/api/commissions/catalogo?clientId=${encodeURIComponent(selectedClientId)}`)
      .then((r) => r.json())
      .then((d) => setCatalogo(d?.ok ? d : null))
      .catch(() => setCatalogo(null))
  }, [isPorMarca, selectedClientId])

  async function subirCatalogo(f: File) {
    if (!selectedClientId) return
    setSubiendoCatalogo(true)
    setError(null)
    try {
      const fd = new FormData()
      fd.append('file', f)
      fd.append('clientId', selectedClientId)
      const res = await fetch('/api/commissions/catalogo', { method: 'POST', body: fd })
      const d = await res.json()
      if (!res.ok) {
        setError(d?.error ?? 'No se ha podido leer el informe de listados')
        return
      }
      setCatalogo({
        total: d.totalCatalogo,
        marcaPropia: d.marcaPropia,
        actualizado: new Date().toISOString(),
      })
    } catch {
      setError('No se ha podido subir el informe de listados')
    } finally {
      setSubiendoCatalogo(false)
    }
  }
  const isShoplamp = selectedClient?.name === 'SHOPLAMP'
  const isDIRU = selectedClient?.name === 'DIRU'
  const isSAUSI = selectedClient?.name === 'SAUSI'
  const isLenobotics = selectedClient?.name === 'Lenobotics'
  const isBenefitsClient = isDIRU || isSAUSI // Clientes que usan Net profit

  /**
   * SI ESTE CÁLCULO ES SOBRE BENEFICIO, LO DICE EL RESULTADO.
   *
   * `isBenefitsClient` compara el nombre del cliente, y por eso Creative Toys
   * —que cobra sobre beneficio desde la migración 177— caía en el resumen
   * genérico: enseñaba el beneficio bajo el rótulo «Base Neta (SIN IVA)» y
   * restaba de las ventas un número de unidades creyendo que eran euros.
   *
   * Se mira `summary.modoCalculo`, que lo pone el propio cálculo. Así vale
   * para cualquier cliente que se ponga en este modo sin tocar nada aquí.
   */

  // Cargar excepciones cuando se selecciona un cliente
  useEffect(() => {
    if (selectedClientId) {
      supabase
        .from('commission_exceptions')
        .select('*')
        .eq('client_id', selectedClientId)
        .then(({ data }) => {
          setExceptions(data || [])
        })
    } else {
      setExceptions([])
    }
    // Limpiar archivos al cambiar de cliente
    setFile(null)
    setFilePreviousYear(null)
    setFileCurrentYear(null)
    setFileShipping(null)
  }, [selectedClientId, supabase])

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }, [])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)

    const droppedFile = e.dataTransfer.files[0]
    if (droppedFile && esInformeValido(droppedFile)) {
      setFile(droppedFile)
      setError(null)
    } else {
      setError('Sube el informe en CSV o en XLSX')
    }
  }, [])

  // Handlers para ShoesF (año anterior)
  const handleDragOverPrevious = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDraggingPrevious(true)
  }, [])

  const handleDragLeavePrevious = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDraggingPrevious(false)
  }, [])

  const handleDropPrevious = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDraggingPrevious(false)
    const droppedFile = e.dataTransfer.files[0]
    if (droppedFile && (droppedFile.type === 'text/csv' || droppedFile.name.endsWith('.csv'))) {
      setFilePreviousYear(droppedFile)
      setError(null)
    } else {
      setError('Por favor, sube un archivo CSV válido')
    }
  }, [])

  // Handlers para ShoesF (año actual)
  const handleDragOverCurrent = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDraggingCurrent(true)
  }, [])

  const handleDragLeaveCurrent = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDraggingCurrent(false)
  }, [])

  const handleDropCurrent = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDraggingCurrent(false)
    const droppedFile = e.dataTransfer.files[0]
    if (droppedFile && (droppedFile.type === 'text/csv' || droppedFile.name.endsWith('.csv'))) {
      setFileCurrentYear(droppedFile)
      setError(null)
    } else {
      setError('Por favor, sube un archivo CSV válido')
    }
  }, [])

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0]
    if (selectedFile) {
      if (esInformeValido(selectedFile)) {
        setFile(selectedFile)
        setError(null)
      } else {
        setError('Sube el informe en CSV o en XLSX')
      }
    }
  }

  const handleProcess = async () => {
    if (dosFicheros) {
      // Para ShoesF necesitamos ambos archivos
      if (!filePreviousYear || !fileCurrentYear || !selectedClientId) {
        setError('Por favor, sube ambos archivos CSV (año pasado y año actual)')
        return
      }
    } else {
      // Para otros clientes, solo un archivo CSV
      if (!file || !selectedClientId) {
        setError('Por favor, selecciona un cliente y sube un archivo CSV')
        return
      }
    }

    setProcessing(true)
    setError(null)
    setResult(null)

    try {
      const formData = new FormData()
      formData.append('clientId', selectedClientId)
      
      if (dosFicheros) {
        formData.append('filePreviousYear', filePreviousYear!)
        formData.append('fileCurrentYear', fileCurrentYear!)
      } else {
        formData.append('file', file!)
        if (isShoplamp && fileShipping) formData.append('fileShipping', fileShipping)
        // Para SAUSI permitimos seleccionar la modalidad (15% o 35% sobre beneficios)
        if (isSAUSI) {
          formData.append('benefitRate', String(sausiBenefitRate))
        }
      }

      const response = await fetch('/api/commissions/process', {
        method: 'POST',
        body: formData
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Error al procesar el archivo')
      }

      setResult(data.data)
    } catch (err: any) {
      setError(err.message || 'Error al procesar el archivo')
    } finally {
      setProcessing(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header con botón Ver Reportes */}
      <div className="flex items-center justify-end">
        <Button
          onClick={() => window.location.href = '/dashboard/commissions/reports'}
          variant="glass"
          className="gap-2"
        >
          <FileText className="h-4 w-4" />
          Ver Reportes
        </Button>
      </div>

      {/* Paso 1: Selector y Upload */}
      <Card>
        <CardHeader>
          <CardTitle className="text-white">Paso 1: Configurar Cálculo</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Selector de Cliente con Botones */}
          <div className="space-y-2">
            <label className="label-uppercase text-white/70 block mb-3">
              Seleccionar Cliente *
            </label>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {clients.map((client) => {
                const isSelected = selectedClientId === client.id
                return (
                  <button
                    key={client.id}
                    onClick={() => setSelectedClientId(client.id)}
                    className={cn(
                      "p-4 rounded-xl border-2 transition-all text-left",
                      isSelected
                        ? "bg-[#FF6600]/[0.15] border-[#FF6600] text-white"
                        : "bg-white/[0.03] border-white/10 text-white/70 hover:bg-white/[0.05] hover:border-white/20"
                    )}
                  >
                    <div className="font-semibold text-sm mb-1">{client.name}</div>
                    <div className="text-xs text-white/60">
                      Tasa base: {+(client.base_commission_rate * 100).toFixed(2)}%
                    </div>
                  </button>
                )
              })}
            </div>
            {selectedClientId && (() => {
              const client = clients.find(c => c.id === selectedClientId)
              if (!client) return null
              
              return (
                <div className="mt-2 p-3 bg-white/[0.03] border border-white/10 rounded-lg">
                  <div className="flex items-start gap-2 mb-2">
                    <Info className="h-4 w-4 text-[#FF6600] mt-0.5 flex-shrink-0" />
                    <div className="flex-1">
                      <div className="text-xs text-white/70 mb-1.5">Reglas de comisión:</div>
                      <div className="text-sm text-white font-semibold mb-1">
                        Tasa base: {+(client.base_commission_rate * 100).toFixed(2)}%
                      </div>
                      {exceptions.length > 0 && (
                        <div className="mt-2 space-y-1">
                          <div className="text-xs text-white/60">Excepciones:</div>
                          {exceptions.map((exc) => (
                            <div key={exc.id} className="text-xs text-[#FF6600]">
                              • <span className="font-semibold">{exc.keyword}</span>: {(exc.special_rate * 100).toFixed(0)}%
                            </div>
                          ))}
                        </div>
                      )}
                      {exceptions.length === 0 && !isShoesF && (
                        <div className="text-xs text-white/50 mt-1">
                          Sin excepciones - se aplica la tasa base a todos los productos
                        </div>
                      )}
                      {isShoesF && (
                        <div className="text-xs text-[#FF6600] mt-1">
                          ⚠ Este cliente requiere comparar facturación entre dos años. Se calculará el {+(client.base_commission_rate * 100).toFixed(2)}% sobre el excedente (año actual - año anterior).
                        </div>
                      )}
                      {isShoplamp && (
                        <div className="text-xs text-[#FF6600] mt-1">
                          ⚠ Comisión sobre excedente mensual. Baseline acordado: €3.500 netos/mes. Se calcula el 5% sobre (base neta del mes − envío de los pedidos fuera de España − €3.500). El envío sale del Sellerboard del mismo mes (columna «Shipping»), bajado SIN Amazon.es: el envío de España no se resta. Si no llega a €3.500, la comisión es €0.
                        </div>
                      )}
                      {isSAUSI && (
                        <div className="mt-3 space-y-2">
                          <div className="text-xs text-white/60">
                            Modalidad de comisión sobre beneficios (Net profit):
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => setSausiBenefitRate(0.15)}
                              className={cn(
                                "px-3 py-1.5 rounded-full text-xs border transition-all",
                                sausiBenefitRate === 0.15
                                  ? "bg-[#FF6600]/20 border-[#FF6600] text-white"
                                  : "bg-white/[0.03] border-white/15 text-white/70 hover:border-white/40"
                              )}
                            >
                              15% de los beneficios
                            </button>
                            <button
                              type="button"
                              onClick={() => setSausiBenefitRate(0.35)}
                              className={cn(
                                "px-3 py-1.5 rounded-full text-xs border transition-all",
                                sausiBenefitRate === 0.35
                                  ? "bg-[#FF6600]/20 border-[#FF6600] text-white"
                                  : "bg-white/[0.03] border-white/15 text-white/70 hover:border-white/40"
                              )}
                            >
                              35% de los beneficios
                            </button>
                          </div>
                          <div className="text-[11px] text-white/50">
                            Usa el archivo de beneficios (mismo formato anterior). El nuevo CSV de facturación no aplica aquí.
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )
            })()}
          </div>

          {/* Upload de Archivo - Normal o ShoesF */}
          {isPorMarca && (
            <div className="mb-4 rounded-xl border border-white/10 bg-white/[0.02] p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-white/45">
                  Catálogo de {selectedClient?.name}
                </span>
                {catalogo ? (
                  <span className="text-[12px] text-white/70">
                    {catalogo.total.toLocaleString('es-ES')} referencias ·{' '}
                    <span className="text-[#FF6600]">
                      {catalogo.marcaPropia.toLocaleString('es-ES')} de marca{' '}
                      {selectedClient?.marca_propia}
                    </span>
                  </span>
                ) : (
                  <span className="text-[12px] text-amber-300/80">
                    Todavía no hay catálogo: sin él no se puede partir la comisión por marca.
                  </span>
                )}

                <label className="ml-auto cursor-pointer rounded-lg border border-white/15 px-2.5 py-1 text-[11px] text-white/70 transition-colors hover:border-white/35 hover:text-white">
                  {subiendoCatalogo ? 'Leyendo…' : 'Subir informe de listados'}
                  <input
                    type="file"
                    accept=".txt,.tsv,.csv"
                    className="hidden"
                    disabled={subiendoCatalogo}
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) void subirCatalogo(f)
                      e.target.value = ''
                    }}
                  />
                </label>
              </div>
              <p className="mt-1.5 text-[10.5px] leading-relaxed text-white/35">
                El informe de impuestos no dice de qué marca es cada venta, así que hace falta el
                «Informe de todos los listados» de su Seller Central. Se sube una vez y se acumula:
                los productos nuevos entran con cada subida y los viejos no se pierden. Súbelo de
                vez en cuando para que las referencias nuevas no acaben en «sin ubicar».
              </p>
            </div>
          )}

          {dosFicheros ? (
            <div className="space-y-4">
              <label className="label-uppercase text-white/70 block">
                Subir Archivos CSV para Comparación *
              </label>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Año Anterior */}
                <div className="space-y-2">
                  <label className="text-sm text-white/70">Año Anterior (CSV)</label>
                  <div
                    onDragOver={handleDragOverPrevious}
                    onDragLeave={handleDragLeavePrevious}
                    onDrop={handleDropPrevious}
                    className={cn(
                      "border-2 border-dashed rounded-xl p-6 text-center transition-all flex flex-col items-center justify-center min-h-[150px]",
                      isDraggingPrevious
                        ? "border-[#FF6600] bg-[#FF6600]/[0.1]"
                        : "border-white/20 bg-white/[0.02] hover:border-white/30"
                    )}
                  >
                    {filePreviousYear ? (
                      <div className="flex flex-col items-center justify-center gap-2">
                        <FileText className="h-5 w-5 text-[#FF6600]" />
                        <span className="text-white text-sm">{filePreviousYear.name}</span>
                        <button
                          onClick={() => setFilePreviousYear(null)}
                          className="mt-2 p-1 hover:bg-white/[0.1] rounded"
                        >
                          <X className="h-4 w-4 text-white/70" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <Upload className="h-6 w-6 text-white/50 mb-2" />
                        <p className="text-white/70 text-xs mb-2">
                          Arrastra CSV aquí
                        </p>
                        <label className="inline-block">
                          <span className="btn-glass cursor-pointer text-xs px-3 py-2">
                            Seleccionar
                          </span>
                          <input
                            type="file"
                            accept=".csv"
                            onChange={(e) => {
                              const selectedFile = e.target.files?.[0]
                              if (selectedFile) {
                                setFilePreviousYear(selectedFile)
                                setError(null)
                              }
                            }}
                            className="hidden"
                          />
                        </label>
                      </>
                    )}
                  </div>
                </div>

                {/* Año Actual */}
                <div className="space-y-2">
                  <label className="text-sm text-white/70">Año Actual (CSV)</label>
                  <div
                    onDragOver={handleDragOverCurrent}
                    onDragLeave={handleDragLeaveCurrent}
                    onDrop={handleDropCurrent}
                    className={cn(
                      "border-2 border-dashed rounded-xl p-6 text-center transition-all flex flex-col items-center justify-center min-h-[150px]",
                      isDraggingCurrent
                        ? "border-[#FF6600] bg-[#FF6600]/[0.1]"
                        : "border-white/20 bg-white/[0.02] hover:border-white/30"
                    )}
                  >
                    {fileCurrentYear ? (
                      <div className="flex flex-col items-center justify-center gap-2">
                        <FileText className="h-5 w-5 text-[#FF6600]" />
                        <span className="text-white text-sm">{fileCurrentYear.name}</span>
                        <button
                          onClick={() => setFileCurrentYear(null)}
                          className="mt-2 p-1 hover:bg-white/[0.1] rounded"
                        >
                          <X className="h-4 w-4 text-white/70" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <Upload className="h-6 w-6 text-white/50 mb-2" />
                        <p className="text-white/70 text-xs mb-2">
                          Arrastra CSV aquí
                        </p>
                        <label className="inline-block">
                          <span className="btn-glass cursor-pointer text-xs px-3 py-2">
                            Seleccionar
                          </span>
                          <input
                            type="file"
                            accept=".csv"
                            onChange={(e) => {
                              const selectedFile = e.target.files?.[0]
                              if (selectedFile) {
                                setFileCurrentYear(selectedFile)
                                setError(null)
                              }
                            }}
                            className="hidden"
                          />
                        </label>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <label className="label-uppercase text-white/70 block">
                {isBenefitsClient ? 'Subir Archivo CSV (con columna Net profit) *' : 'Subir Archivo CSV *'}
              </label>
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={cn(
                  "border-2 border-dashed rounded-xl p-8 text-center transition-all flex flex-col items-center justify-center",
                  isDragging
                    ? "border-[#FF6600] bg-[#FF6600]/[0.1]"
                    : "border-white/20 bg-white/[0.02] hover:border-white/30"
                )}
              >
                {file ? (
                  <div className="flex items-center justify-center gap-3">
                    <FileText className="h-5 w-5 text-[#FF6600]" />
                    <span className="text-white">{file.name}</span>
                    <button
                      onClick={() => setFile(null)}
                      className="ml-2 p-1 hover:bg-white/[0.1] rounded"
                    >
                      <X className="h-4 w-4 text-white/70" />
                    </button>
                  </div>
                ) : (
                  <>
                    <Upload className="h-8 w-8 text-white/50 mb-3" />
                    <p className="text-white/70 mb-2 text-center">
                      {isBenefitsClient 
                        ? 'Arrastra el Tablero de Productos de Sellerboard (CSV o XLSX) aquí o'
                        : 'Arrastra tu archivo CSV aquí o'
                      }
                    </p>
                    <label className="inline-block">
                      <span className="btn-glass cursor-pointer">
                        Seleccionar archivo
                      </span>
                      <input
                        type="file"
                        accept=".csv,.xlsx,.xls"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                    </label>
                  </>
                )}
              </div>

              {isShoplamp && (
                <div className="mt-3 rounded-xl border border-white/15 bg-white/[0.02] p-4 text-sm">
                  <div className="text-white/80 mb-1">Sellerboard del mismo mes (envío)</div>
                  <div className="text-xs text-white/50 mb-3">
                    El «Tablero de productos» exportado en Excel. Se suma su columna «Shipping» y se resta de la base neta antes de los €3.500. Sin él, se calcula sin descontar el envío.
                  </div>
                  {fileShipping ? (
                    <div className="flex items-center gap-3">
                      <FileText className="h-4 w-4 text-[#FF6600]" />
                      <span className="text-white">{fileShipping.name}</span>
                      <button onClick={() => setFileShipping(null)} className="ml-2 p-1 hover:bg-white/[0.1] rounded">
                        <X className="h-4 w-4 text-white/70" />
                      </button>
                    </div>
                  ) : (
                    <label className="inline-block">
                      <span className="btn-glass cursor-pointer">Seleccionar Sellerboard</span>
                      <input
                        type="file"
                        accept=".csv,.xlsx,.xls"
                        onChange={(e) => setFileShipping(e.target.files?.[0] ?? null)}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              )}
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-sm">
              <AlertCircle className="h-4 w-4" />
              {error}
            </div>
          )}

          <div className="flex justify-center">
            <button
              onClick={handleProcess}
              disabled={
                processing || 
                !selectedClientId || 
                (dosFicheros ? (!filePreviousYear || !fileCurrentYear) : !file)
              }
              className={cn(
                "px-8 py-4 rounded-xl font-semibold text-base transition-all duration-300",
                "bg-white/[0.03] border-2 border-white/10 text-white",
                "hover:bg-white/[0.05] hover:border-white/20 hover:scale-[1.02]",
                "disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 disabled:hover:bg-white/[0.03] disabled:hover:border-white/10",
                "gap-2 flex items-center justify-center"
              )}
            >
              {processing ? (
                <>
                  <Calculator className="h-4 w-4 animate-spin" />
                  Procesando...
                </>
              ) : (
                <>
                  <Calculator className="h-4 w-4" />
                  Calcular Comisiones
                </>
              )}
            </button>
          </div>
        </CardContent>
      </Card>

      {/* Paso 2: Resultados */}
      {/* ---------------- Resultado partido por marca ----------------
          Va antes que el resto y con su propio return: el resultado de este modo
          no tiene `summary` ni filas por producto, porque no se factura producto
          a producto sino por bloques de marca. */}
      {result && esPorMarca(result) && (
        <div className="space-y-4">
          <DesglosePorMarca datos={result} />

          {/* GUARDAR TAMBIÉN AQUÍ.
              El botón de guardar vivía solo en el bloque de los clientes
              normales, que es justo el que se salta este modo. Resultado: el
              cálculo de Keslem se veía en pantalla y se perdía al recargar, sin
              enlace que mandarle al cliente y sin nada que adjuntar a la
              factura. */}
          <div className="flex justify-end">
            <Button onClick={() => setIsSaveModalOpen(true)} variant="glass" className="gap-2">
              <Save className="h-4 w-4" />
              Guardar Reporte
            </Button>
          </div>
        </div>
      )}

      {result && (result as any).modo !== 'por_marca' && (
        <div className="space-y-4">
          {/* Resumen Detallado - Diferente para ShoesF / SHOPLAMP / Benefits */}
          {isShoplamp && result.summary.baselineAmount !== undefined ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-medium text-white/70">
                    Base Neta del Mes
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="text-xl font-bold text-green-400">
                    €{result.summary.netBase.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div className="text-xs text-white/50 mt-1">
                    Sin IVA
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-medium text-white/70">
                    Baseline Acordado
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="text-xl font-bold text-white/70">
                    €{result.summary.baselineAmount.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div className="text-xs text-white/50 mt-1">
                    Promedio mensual pactado
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-medium text-white/70">
                    Excedente
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="text-xl font-bold text-[#FF6600]">
                    €{(result.summary.excessAmount ?? 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div className="text-xs text-white/50 mt-1">
                    {result.summary.shippingDeducted !== undefined
                      ? `Base neta − envío fuera de España (€${result.summary.shippingDeducted.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}) − €3.500`
                      : 'Base neta − €3.500 (sin descontar envío)'}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-medium text-white/70">
                    Comisión Total (5%)
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="text-2xl font-bold text-[#FF6600]">
                    €{result.summary.totalCommission.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div className="text-xs text-white/50 mt-1">
                    5% sobre excedente
                  </div>
                </CardContent>
              </Card>
            </div>
          ) : isShoesF && result.summary.excessAmount !== undefined ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-medium text-white/70">
                    Base Neta Año Anterior
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="text-xl font-bold text-white/70">
                    €{result.summary.previousYearNetBase!.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div className="text-xs text-white/50 mt-1">
                    Sin IVA
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-medium text-white/70">
                    Base Neta Año Actual
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="text-xl font-bold text-green-400">
                    €{result.summary.currentYearNetBase!.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div className="text-xs text-white/50 mt-1">
                    Sin IVA
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-medium text-white/70">
                    Excedente (Diferencia)
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="text-xl font-bold text-[#FF6600]">
                    €{result.summary.excessAmount.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div className="text-xs text-white/50 mt-1">
                    Año Actual - Año Anterior
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-medium text-white/70">
                    Comisión Total ({+(selectedClient!.base_commission_rate * 100).toFixed(2)}%)
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="text-2xl font-bold text-[#FF6600]">
                    €{result.summary.totalCommission.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div className="text-xs text-white/50 mt-1">
                    {+(selectedClient!.base_commission_rate * 100).toFixed(2)}% sobre excedente
                  </div>
                </CardContent>
              </Card>
            </div>
          ) : esModoBeneficio(result) ? (
            // Los que cobran sobre el BENEFICIO (DIRU, SAUSI, Creative Toys).
            // Se enseña el recorrido entero del dinero —lo que vende, lo que le
            // cuesta y lo que le queda— porque la comisión sale de lo último y
            // sin las otras dos cifras no hay forma de comprobar que cuadra.
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-medium text-white/70">Ventas</CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="text-xl font-bold text-white">
                    €{result.summary.totalSales.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div className="text-xs text-white/50 mt-1">
                    {result.summary.totalOrders} producto{result.summary.totalOrders !== 1 ? 's' : ''}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-medium text-white/70">Costes</CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="text-xl font-bold text-red-400">
                    -€{(
                      (result.summary.totalCostOfGoods ?? 0) +
                      (result.summary.totalAmazonFees ?? 0) +
                      (result.summary.totalAds ?? 0)
                    ).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div className="text-xs text-white/50 mt-1">
                    Producto €{(result.summary.totalCostOfGoods ?? 0).toLocaleString('es-ES', { maximumFractionDigits: 0 })} ·
                    Amazon €{(result.summary.totalAmazonFees ?? 0).toLocaleString('es-ES', { maximumFractionDigits: 0 })} ·
                    PPC €{(result.summary.totalAds ?? 0).toLocaleString('es-ES', { maximumFractionDigits: 0 })}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-medium text-white/70">Beneficio neto</CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="text-2xl font-bold text-green-400">
                    €{(result.summary.totalBenefits ?? result.summary.netBase).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div className="text-xs text-white/50 mt-1">
                    {result.summary.totalSales > 0
                      ? `Margen ${(((result.summary.totalBenefits ?? result.summary.netBase) / result.summary.totalSales) * 100).toFixed(1)} %`
                      : 'Sobre esto se calcula'}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-medium text-white/70">Comisión Total</CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="text-2xl font-bold text-[#FF6600]">
                    €{result.summary.totalCommission.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div className="text-xs text-white/50 mt-1">
                    {(result.summary.averageCommissionRate * 100).toFixed(2)} % del beneficio
                  </div>
                </CardContent>
              </Card>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-white/70">
                  Ventas Brutas Totales
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="text-xl font-bold text-white">
                  €{result.summary.totalSales.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
                <div className="text-xs text-white/50 mt-1">
                  {result.summary.totalOrders} pedido{result.summary.totalOrders !== 1 ? 's' : ''}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-white/70">
                  Reembolsos Totales
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="text-xl font-bold text-red-400">
                  -€{result.summary.totalRefunds.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-white/70">
                  Facturación Real (con IVA)
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="text-xl font-bold text-white">
                  €{result.summary.realTurnover.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
                <div className="text-xs text-white/50 mt-1">
                  Ventas - Reembolsos
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-white/70">
                  Base Neta (SIN IVA)
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="text-xl font-bold text-green-400">
                  €{result.summary.netBase.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
                <div className="text-xs text-white/50 mt-1">
                  Sobre esta base se calcula la comisión
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-white/70">
                  Tasa Promedio
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="text-xl font-bold text-white">
                  {(result.summary.averageCommissionRate * 100).toFixed(2)}%
                </div>
                <div className="text-xs text-white/50 mt-1">
                  Tasa promedio aplicada
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-white/70">
                  Comisión Total
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="text-2xl font-bold text-[#FF6600]">
                  €{result.summary.totalCommission.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
                <div className="text-xs text-white/50 mt-1">
                  Base neta × Tasa
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium text-white/70">
                  Resumen
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0 space-y-1 text-xs">
                <div className="text-white/70">
                  <span className="text-white/50">Productos:</span> {result.rows.length}
                </div>
                <div className="text-white/70">
                  <span className="text-white/50">Pedidos:</span> {result.summary.totalOrders}
                </div>
                {result.errors.length > 0 && (
                  <div className="text-red-400">
                    <span className="text-white/50">Errores:</span> {result.errors.length}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
          )}

          {/* Tabla Detallada */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-white">Detalle de Productos</CardTitle>
              <Button
                onClick={() => setIsSaveModalOpen(true)}
                variant="glass"
                className="gap-2"
              >
                <Save className="h-4 w-4" />
                Guardar Reporte
              </Button>
            </CardHeader>
            <CardContent>
              <CommissionsTable
                rows={result.rows}
                isShoesF={isShoesF}
                isBenefitsClient={esModoBeneficio(result)}
                isLenobotics={isLenobotics}
              />
              
              {result.errors.length > 0 && (
                <div className="mt-4 p-4 bg-yellow-500/10 border border-yellow-500/30 rounded-lg">
                  <h4 className="text-yellow-400 font-semibold mb-2 flex items-center gap-2">
                    <AlertCircle className="h-4 w-4" />
                    Errores de Parsing ({result.errors.length})
                  </h4>
                  <ul className="text-yellow-300/70 text-sm space-y-1">
                    {result.errors.map((err, idx) => (
                      <li key={idx}>• {err}</li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Modal Guardar Reporte */}
      {isSaveModalOpen && result && selectedClient && (
        <SaveReportModal
          clientId={selectedClientId}
          clientName={selectedClient.name}
          data={result}
          onClose={() => setIsSaveModalOpen(false)}
          onSaved={() => {
            setIsSaveModalOpen(false)
            // Opcional: mostrar mensaje de éxito
          }}
        />
      )}
    </div>
  )
}

function CommissionsTable({
  rows,
  isShoesF = false,
  isBenefitsClient = false,
  isLenobotics = false,
}: {
  rows: CommissionRow[]
  isShoesF?: boolean
  isBenefitsClient?: boolean
  isLenobotics?: boolean
}) {
  if (rows.length === 0) {
    return (
      <div className="text-center py-8 text-white/50">
        No hay datos para mostrar
      </div>
    )
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-white/10">
            <th className="text-left py-3 px-3 text-xs font-semibold text-white/70 uppercase">#</th>
            {/* Modo BENEFICIO: se enseña de dónde sale el beneficio de cada
                producto —lo que vende, lo que cuesta y lo que se lleva Amazon—
                y no solo el importe final. Diez columnas; el pie de la tabla
                tiene que cuadrar con ellas. */}
            {isBenefitsClient && (
              <>
                <th className="text-left py-3 px-3 text-xs font-semibold text-white/70 uppercase">ASIN</th>
                <th className="text-left py-3 px-3 text-xs font-semibold text-white/70 uppercase">SKU</th>
                <th className="text-right py-3 px-3 text-xs font-semibold text-white/70 uppercase">Uds.</th>
                <th className="text-right py-3 px-3 text-xs font-semibold text-white/70 uppercase">Ventas</th>
                <th className="text-right py-3 px-3 text-xs font-semibold text-white/70 uppercase">Coste producto</th>
                <th className="text-right py-3 px-3 text-xs font-semibold text-white/70 uppercase">Tarifas Amazon</th>
                <th className="text-right py-3 px-3 text-xs font-semibold text-white/70 uppercase">Beneficio</th>
                <th className="text-right py-3 px-3 text-xs font-semibold text-white/70 uppercase">Margen</th>
                <th className="text-right py-3 px-3 text-xs font-semibold text-white/70 uppercase">Comisión</th>
              </>
            )}
            {!isBenefitsClient && (
              <th className="text-left py-3 px-3 text-xs font-semibold text-white/70 uppercase">
                {isShoesF ? 'SKU' : 'ASIN'}
              </th>
            )}
            {!isShoesF && !isBenefitsClient && (
              <>
                <th className="text-left py-3 px-3 text-xs font-semibold text-white/70 uppercase">
                  {isLenobotics ? 'Producto' : 'Pedido'}
                </th>
                <th className="text-right py-3 px-3 text-xs font-semibold text-white/70 uppercase">Ventas</th>
                <th className="text-right py-3 px-3 text-xs font-semibold text-white/70 uppercase">Reembolsos</th>
                <th className="text-right py-3 px-3 text-xs font-semibold text-white/70 uppercase">Fact. Real</th>
                <th className="text-right py-3 px-3 text-xs font-semibold text-white/70 uppercase">Base Neta</th>
                <th className="text-right py-3 px-3 text-xs font-semibold text-white/70 uppercase">% Comisión</th>
                <th className="text-right py-3 px-3 text-xs font-semibold text-white/70 uppercase">Comisión</th>
              </>
            )}
            {isShoesF && (
              <>
                <th className="text-right py-3 px-3 text-xs font-semibold text-white/70 uppercase">Base Neta Año Anterior</th>
                <th className="text-right py-3 px-3 text-xs font-semibold text-white/70 uppercase">Base Neta Año Actual</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, idx) => (
            <tr key={idx} className="border-b border-white/5 hover:bg-white/[0.02] transition-colors">
              <td className="py-3 px-3 text-white/50 text-xs">
                {row.rowNumber}
              </td>
              {isBenefitsClient && (
                <>
                  <td className="py-3 px-3 text-white/70 text-xs font-mono">{row.asin}</td>
                  <td className="py-3 px-3 text-white/60 text-xs font-mono">
                    {row.orderId ?? <span className="text-white/30">-</span>}
                  </td>
                  <td className="py-3 px-3 text-white/70 text-xs text-right">
                    {row.quantity ?? <span className="text-white/30">-</span>}
                  </td>
                  <td className="py-3 px-3 text-white/80 text-xs text-right">
                    €{row.grossSales.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 px-3 text-red-400/70 text-xs text-right">
                    {row.costOfGoods
                      ? `-€${row.costOfGoods.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                      : '-'}
                  </td>
                  <td className="py-3 px-3 text-red-400/70 text-xs text-right">
                    {row.amazonFees
                      ? `-€${row.amazonFees.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                      : '-'}
                  </td>
                  {/* Un producto puede acabar el mes en pérdidas. Se pinta en
                      rojo en vez de esconderlo: resta del beneficio total y por
                      tanto de la comisión. */}
                  <td
                    className={`py-3 px-3 text-xs text-right font-semibold ${
                      (row.netProfit ?? row.netBase) < 0 ? 'text-red-400' : 'text-green-400/80'
                    }`}
                  >
                    €{(row.netProfit ?? row.netBase).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 px-3 text-white/50 text-xs text-right">
                    {row.margin != null ? `${(row.margin * 100).toFixed(1)} %` : '-'}
                  </td>
                  <td className="py-3 px-3 text-[#FF6600] font-bold text-sm text-right">
                    €{row.commission.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </>
              )}
              {!isShoesF && !isBenefitsClient && (
                <>
                  <td className="py-3 px-3 text-white/70 text-xs font-mono">
                    {row.asin}
                  </td>
                  <td className="py-3 px-3 text-white/60 text-xs">
                    {isLenobotics ? (
                      row.productTitle ? (
                        <span title={row.productTitle}>
                          {getShortProductName(row.productTitle)}
                        </span>
                      ) : (
                        <span className="text-white/30">-</span>
                      )
                    ) : row.orderId ? (
                      <span className="font-mono">{row.orderId}</span>
                    ) : (
                      <span className="text-white/30">-</span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-white/70 text-xs text-right">
                    €{row.grossSales.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 px-3 text-red-400/70 text-xs text-right">
                    {row.refunds > 0 ? (
                      <>-€{row.refunds.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</>
                    ) : (
                      <span className="text-white/30">-</span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-white/70 text-xs text-right">
                    €{row.realTurnover.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 px-3 text-green-400/70 text-xs text-right font-semibold">
                    €{row.netBase.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 px-3 text-white/70 text-xs text-right">
                    <span className={row.appliedException ? 'text-[#FF6600] font-semibold' : ''}>
                      {(row.commissionRate * 100).toFixed(2)}%
                    </span>
                  </td>
                  <td className="py-3 px-3 text-[#FF6600] font-bold text-sm text-right">
                    €{row.commission.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </>
              )}
              {isShoesF && (
                <>
                  <td className="py-3 px-3 text-white/70 text-xs font-mono">
                    {row.asin || '-'}
                  </td>
                  <td className="py-3 px-3 text-white/70 text-xs text-right">
                    €{(row.previousYearNetBase || 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 px-3 text-green-400/70 text-xs text-right font-semibold">
                    €{(row.currentYearNetBase || 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </>
              )}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-white/20 bg-white/[0.02]">
            {/* Diez columnas, igual que la cabecera: el colSpan de «TOTALES»
                cubre #, ASIN y SKU, y detrás van las siete restantes. */}
            {isBenefitsClient && (
              <>
                <td colSpan={3} className="py-4 px-3 text-white font-semibold text-right">
                  TOTALES:
                </td>
                <td className="py-4 px-3 text-white/70 text-right">
                  {rows.reduce((sum, r) => sum + (r.quantity || 0), 0)}
                </td>
                <td className="py-4 px-3 text-white font-semibold text-right">
                  €{rows.reduce((sum, r) => sum + r.grossSales, 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
                <td className="py-4 px-3 text-red-400 font-semibold text-right">
                  -€{rows.reduce((sum, r) => sum + (r.costOfGoods ?? 0), 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
                <td className="py-4 px-3 text-red-400 font-semibold text-right">
                  -€{rows.reduce((sum, r) => sum + (r.amazonFees ?? 0), 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
                <td className="py-4 px-3 text-green-400 font-semibold text-right">
                  €{rows.reduce((sum, r) => sum + (r.netProfit ?? r.netBase), 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
                <td className="py-4 px-3 text-white/50 text-right">
                  {(() => {
                    const ventas = rows.reduce((sum, r) => sum + r.grossSales, 0)
                    const benef = rows.reduce((sum, r) => sum + (r.netProfit ?? r.netBase), 0)
                    return ventas > 0 ? `${((benef / ventas) * 100).toFixed(1)} %` : '-'
                  })()}
                </td>
                <td className="py-4 px-3 text-[#FF6600] font-bold text-lg text-right">
                  €{rows.reduce((sum, r) => sum + r.commission, 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
              </>
            )}
            {!isShoesF && !isBenefitsClient && (
              <>
                <td colSpan={3} className="py-4 px-3 text-white font-semibold text-right">
                  TOTALES:
                </td>
                <td className="py-4 px-3 text-white font-semibold text-right">
                  €{rows.reduce((sum, r) => sum + r.grossSales, 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
                <td className="py-4 px-3 text-red-400 font-semibold text-right">
                  -€{rows.reduce((sum, r) => sum + r.refunds, 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
                <td className="py-4 px-3 text-white font-semibold text-right">
                  €{rows.reduce((sum, r) => sum + r.realTurnover, 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
                <td className="py-4 px-3 text-green-400 font-semibold text-right">
                  €{rows.reduce((sum, r) => sum + r.netBase, 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
                <td className="py-4 px-3 text-white/70 text-right">
                  -
                </td>
                <td className="py-4 px-3 text-[#FF6600] font-bold text-lg text-right">
                  €{rows.reduce((sum, r) => sum + r.commission, 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
              </>
            )}
            {isShoesF && (
              <>
                <td colSpan={2} className="py-4 px-3 text-white font-semibold text-right">
                  TOTALES:
                </td>
                <td className="py-4 px-3 text-white/70 font-semibold text-right">
                  €{rows.reduce((sum, r) => sum + (r.previousYearNetBase || 0), 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
                <td className="py-4 px-3 text-green-400 font-semibold text-right">
                  €{rows.reduce((sum, r) => sum + (r.currentYearNetBase || 0), 0).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </td>
              </>
            )}
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

