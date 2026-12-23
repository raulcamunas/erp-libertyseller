#!/bin/sh

# Cargar variables de entorno (necesario para crond en Alpine)
. /etc/environment

: "${PORT:=3000}"

# LOS ALMACENES DE AMAZON DE CADA CLIENTE, LEÍDOS DE ANTEMANO: la foto de la pestaña «Almacenes» de Remesas, para que se abra al momento.
# Ver lib/fba/almacenes/servidor.ts.
#
# Se llama cada minuto como todas; el reloj de verdad está en `cron_config` (tocaAhora), a cada hora. --max-time 330, por encima del
# maxDuration de 300 de la ruta.
#
# Sin -f y mirando el código, por lo mismo que las demás: con -f, el día que CRON_SECRET desaparezca esto recibiría 401 EN SILENCIO.
CODIGO=$(curl -s --max-time 330 -X POST "http://localhost:${PORT:-3000}/api/fba/cron-almacenes" \
  -H "x-cron-secret: ${CRON_SECRET}" \
  -o /dev/null -w '%{http_code}')

if [ "$CODIGO" != "200" ]; then
  echo "[fba-almacenes] la ruta ha contestado HTTP ${CODIGO} (000 = no contestó a tiempo)" \
    >> /proc/1/fd/2 2>/dev/null || true
fi
