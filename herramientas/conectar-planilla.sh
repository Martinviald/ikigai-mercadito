#!/usr/bin/env bash
# Sube el Apps Script a la planilla y deja el sitio conectado a ella.
# Se puede correr las veces que quieras: la primera vez crea el script y su
# implementación web; las siguientes solo suben el código nuevo a la MISMA
# implementación, así la URL que usa GitHub no cambia.
#
#   bash herramientas/conectar-planilla.sh
#
# Requisitos: sesión de clasp con la cuenta dueña de la planilla
# (npx @google/clasp login), la API de Apps Script activada en
# https://script.google.com/home/usersettings, y gh con acceso al repo.
set -euo pipefail

PLANILLA_ID="1_Bcg6yYuRyXM4g0UYpI_qHKrCTcwpzxTkyXGkekxO-U"
REPO="Martinviald/ikigai-mercadito"
CLASP="npx -y @google/clasp@3"

cd -P "$(dirname "$0")/../apps-script"

if [ ! -f .clasp.json ]; then
  echo "→ Creando el Apps Script dentro de la planilla…"
  # clasp create reescribe appsscript.json con uno por defecto: se respalda.
  cp appsscript.json /tmp/appsscript.mercadito.json
  $CLASP create-script --parentId "$PLANILLA_ID" --title "Mercadito IKIGAI" --rootDir .
  cp /tmp/appsscript.mercadito.json appsscript.json
fi

echo "→ Subiendo el código…"
$CLASP push --force

if [ -f .deployment-id ]; then
  ID=$(cat .deployment-id)
  echo "→ Actualizando la implementación web existente ($ID)…"
  $CLASP update-deployment "$ID" --description "Mercadito $(date +%F)"
else
  echo "→ Creando la implementación web…"
  SALIDA=$($CLASP create-deployment --description "Mercadito $(date +%F)")
  echo "$SALIDA"
  ID=$(echo "$SALIDA" | grep -o 'AKfy[A-Za-z0-9_-]*' | head -1)
  [ -n "$ID" ] || { echo "No se pudo leer el id de la implementación."; exit 1; }
  echo "$ID" > .deployment-id
fi

URL="https://script.google.com/macros/s/$ID/exec"
echo "→ Guardando la URL en GitHub (secreto MERCADITO_ENDPOINT)…"
gh secret set MERCADITO_ENDPOINT -R "$REPO" -b "$URL"

echo
echo "Listo. Endpoint: $URL"
echo
if curl -fsSL --max-time 30 "$URL?accion=version" | grep -q '"version"'; then
  echo "✓ El endpoint ya responde. Para publicar ahora: gh workflow run publicar.yml -R $REPO"
else
  echo "Falta un paso a mano (solo la primera vez):"
  echo "  1. Abre la planilla: https://docs.google.com/spreadsheets/d/$PLANILLA_ID/edit"
  echo "  2. Recarga la página. Aparece el menú IKIGAI (puede tardar unos segundos)."
  echo "  3. IKIGAI → Configurar planilla, y acepta los permisos que pide Google."
  echo "     (Si dice 'Google no verificó esta app': Configuración avanzada → Ir a Mercadito IKIGAI.)"
  echo "  4. Vuelve a correr este script para comprobar que el endpoint responde."
fi
