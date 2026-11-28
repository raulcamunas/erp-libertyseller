#!/bin/sh

# Cargar variables de entorno (necesario para crond en Alpine)
. /etc/environment

: "${PORT:=3000}"

# BUY BOX · PRECIOS DINÁMICOS. Cada minuto: lee lo que toca de cada cuenta vigilada y mueve los precios de los productos en dinámico.
# Ver app/api/buybox/cron/route.ts. Sin cuentas vigiladas contesta al momento.
CODIGO=$(curl -s --max-time 170 -X POST "http://localhost:${PORT:-3000}/api/buybox/cron" \
  -H "x-cron-secret: ${CRON_SECRET}" \
  -o /dev/null -w '%{http_code}')

if [ "$CODIGO" != "200" ]; then
  echo "[buybox] la ruta ha contestado HTTP ${CODIGO} (000 = no contestó a tiempo)" \
    >> /proc/1/fd/2 2>/dev/null || true
fi
