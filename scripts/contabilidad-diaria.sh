#!/bin/sh

# Cargar variables de entorno (necesario para crond en Alpine)
. /etc/environment

: "${PORT:=3000}"

# EL BANCO Y LAS FACTURAS DE LOS GASTOS, UNA VEZ AL DÍA.
#
# Se llama cada minuto como todas, y casi siempre contesta enseguida sin hacer nada: solo trabaja de 8 a 21 h de España y una vez al día
# (el reloj está en `cron_config`, migración 409). Categoriza en Zoho los movimientos que reconoce y adjunta a cada gasto la factura en PDF
# que el proveedor mandó a business@ (Gmail solo se lee).
#
# Sin -f y mirando el código, por lo mismo que las demás: con -f, el día que CRON_SECRET desaparezca esto empezaría a recibir 401 EN SILENCIO.
CODIGO=$(curl -s --max-time 310 -X POST "http://localhost:${PORT:-3000}/api/facturacion/cron-diaria" \
  -H "x-cron-secret: ${CRON_SECRET}" \
  -o /dev/null -w '%{http_code}')

if [ "$CODIGO" != "200" ]; then
  echo "[contabilidad-diaria] la ruta ha contestado HTTP ${CODIGO} (000 = no contestó a tiempo)" \
    >> /proc/1/fd/2 2>/dev/null || true
fi
