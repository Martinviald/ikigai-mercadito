# Mercadito IKIGAI

Directorio de emprendimientos de la comunidad IKIGAI Women. Cada emprendimiento
tiene una ficha con su contacto y sus datos de transferencia (con un botón para
copiarlos) y un **QR fijo** que lleva a esa ficha.

- Sitio: <https://mercadito.ikigaiwoman.cl>
- Planilla: [IKIGAI — Mercadito](https://docs.google.com/spreadsheets/d/1_Bcg6yYuRyXM4g0UYpI_qHKrCTcwpzxTkyXGkekxO-U/edit) (cuenta de Colomba)
- Tarjetas QR para imprimir: <https://mercadito.ikigaiwoman.cl/qr/>
- Cómo se usa día a día, sin jerga: [`docs/operar.md`](docs/operar.md)

## Cómo funciona

```
Planilla de Google ──"IKIGAI → Publicar cambios"──▶ guarda una foto de lo publicado
      │                                                   │
      │ Apps Script (doGet) entrega la foto como JSON ◀───┘
      │
      └──▶ aviso a GitHub (si hay token) o revisión cada 10 min
                         │
            GitHub Actions: npm run build ──▶ GitHub Pages
                                               mercadito.ikigaiwoman.cl
```

- **El QR codifica `https://mercadito.ikigaiwoman.cl/e/<código>`**. El código
  tiene 6 caracteres y lo asigna el Apps Script la primera vez que se publica
  una fila. Nunca cambia ni se reutiliza, así que los QR impresos sirven aunque
  cambien el nombre, el logo o la cuenta bancaria.
- **Se publica una foto, no la planilla en vivo.** Se puede editar con calma:
  el sitio solo cambia con "Publicar cambios".
- **Si algo está mal escrito no se publica nada.** El Apps Script valida (RUT
  con dígito verificador, WhatsApp, Instagram, URL, datos bancarios completos)
  y marca los errores en la columna "Revisión". El build vuelve a validar y, si
  falla, GitHub Pages sigue mostrando la última versión buena.
- **Los códigos dados de baja o borrados siguen respondiendo** con una página
  de "no disponible", porque su QR sigue impreso en algún lado.
- **Un código que ya respondía no puede desaparecer.** El build compara con el
  `version.json` del sitio publicado y se niega a publicar si falta alguno. Para
  quitarlo de verdad, corre el workflow a mano y marca *permitir_quitar_codigos*.
- Los borradores que ya tienen código también responden "no disponible", por si
  su QR se imprimió antes de publicar.
- Sin el secreto `MERCADITO_ENDPOINT`, GitHub nunca construye: no se puede
  publicar un sitio vacío por accidente.
- Las fichas llevan `noindex`: los datos bancarios no aparecen en Google.
- **Formulario para emprendedoras.** El Apps Script crea un Google Form
  (IKIGAI → Formulario para emprendedoras) y **IKIGAI → Traer respuestas del
  formulario** pasa las respuestas nuevas a la hoja: actualiza la fila si
  coincide el Instagram o el nombre, o agrega una en Borrador. Nada se publica
  hasta "Publicar cambios".

## Por qué GitHub Pages y no Netlify

La cuenta de Netlify de IKIGAI está en el plan gratuito por créditos (300 al mes),
compartidos con ikigaiwoman.cl, y cada deploy de producción gasta unos 15. Si el
mercadito publicara seguido, podría agotar el cupo y **pausar también el sitio
principal**. GitHub Pages y Actions son gratis en un repo público. Netlify se
sigue usando solo para el DNS de `ikigaiwoman.cl`, donde vive el registro
`CNAME mercadito → martinviald.github.io`.

El repo es público a propósito: los minutos de Actions son ilimitados (la
revisión cada 10 minutos gastaría el cupo de un repo privado) y no contiene nada
privado. La URL del Apps Script vive en el secreto `MERCADITO_ENDPOINT`, el token de
GitHub en las propiedades del script y los datos solo en la planilla.

## Estructura

```
src/
  build.mjs           genera dist/ (fichas, índice, QR, 404, version.json)
  datos.mjs           lee el endpoint y valida; documenta el contrato JSON
  utiles.mjs          RUT, WhatsApp, Instagram, contraste de colores, texto a copiar
  imagenes.mjs        descarga y optimiza logos; color de marca desde el logo
  plantillas.mjs      HTML de cada página
  servir.mjs          servidor local que imita a GitHub Pages
  tarjetas-pdf.mjs    tarjetas QR en PDF (npm run tarjetas)
estaticos/            CSS, JS, fuentes y logo de IKIGAI (se copian a dist/assets)
apps-script/          el script de la planilla (se sube con clasp)
datos/ejemplo.json    13 emprendimientos FICTICIOS para desarrollar
herramientas/
  conectar-planilla.sh  sube el Apps Script y conecta el sitio (idempotente)
  capturas.mjs          capturas en celular y escritorio, claro y oscuro
  generar-ejemplo.mjs   regenera datos/ejemplo.json y sus logos
test/                 pruebas (node --test)
.github/workflows/publicar.yml
```

## Desarrollo

```bash
npm install
npm run ver          # build con datos de ejemplo + vista previa en http://localhost:8080
npm test             # lógica, Apps Script simulado y navegador (usa el Chrome instalado)
npm run tarjetas     # PDF de las tarjetas QR desde el sitio publicado (o -- --local)
node herramientas/capturas.mjs /tmp/capturas
```

Con la planilla real: `MERCADITO_ENDPOINT=<url /exec> npm run build`.

## Cambiar el Apps Script

Edita `apps-script/Codigo.gs` y corre `bash herramientas/conectar-planilla.sh`.
Sube el código y actualiza la **misma** implementación web, así la URL no cambia.
Si cambias una regla de validación, cámbiala también en `src/datos.mjs` y
`src/utiles.mjs`: `test/apps-script.test.mjs` comprueba que coincidan.

Si agregas un permiso en `apps-script/appsscript.json` (como el de Forms), la
dueña de la planilla tiene que aceptarlo desde el menú IKIGAI antes de
actualizar la implementación web.

## Puesta en marcha (una sola vez)

1. Activar la API de Apps Script en <https://script.google.com/home/usersettings>
   con la cuenta de Colomba.
2. `bash herramientas/conectar-planilla.sh`: crea el script dentro de la
   planilla, lo publica como aplicación web y guarda su URL en el secreto
   `MERCADITO_ENDPOINT` de GitHub.
3. Abrir la planilla, recargar, ir a **IKIGAI → Configurar planilla** y aceptar
   los permisos. Crea las hojas, las listas desplegables, las filas de ejemplo y
   la carpeta de Drive para los logos.
4. Volver a correr `conectar-planilla.sh` para confirmar que el endpoint responde.
5. Opcional, recomendado: **IKIGAI → Conectar publicación inmediata** con un token
   *fine-grained* de GitHub (solo este repo, permiso *Actions: Read and write*).
   Sin token, el sitio se actualiza solo en 10 a 15 minutos; con token, en 1 o 2.

## Límites conocidos

- La revisión programada de GitHub puede atrasarse unos minutos en horas de
  mucha carga. Con el token de publicación inmediata esto no importa.
- GitHub desactiva los workflows programados de un repo público tras 60 días sin
  actividad. El propio workflow se reactiva una vez al día para evitarlo.
- El dominio no está verificado en la cuenta de GitHub. Para protegerlo contra
  apropiaciones, se puede verificar en GitHub → Settings → Pages → Verified
  domains (agrega un TXT en el DNS de Netlify).
