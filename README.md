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
- **Página de IKIGAI y Comunidad IKIGAI** en <https://mercadito.ikigaiwoman.cl/ikigai>
  (destacada en el índice y enlazada desde el pie de cada página). Es una ficha
  como las demás, con su propio QR fijo (`/qr/ikigai`), pero sus datos vienen de
  `datos/ikigai.json` (versionado, se publica con un push) y no de la planilla.
  Suma una tarjeta para inscribirse con el correo: el formulario hace `POST` al
  mismo Apps Script (`doPost`, `accion: "suscribir"`), que anota cada correo una
  sola vez en la hoja **Comunidad IKIGAI** de la planilla.

### La URL del Apps Script queda pública

Para recibir inscripciones y métricas, el build escribe la URL de
`MERCADITO_ENDPOINT` en las páginas, así que deja de ser secreta. Es aceptable:
`doGet` solo entrega lo que ya está publicado en el sitio, y `doPost` solo
agrega correos a la hoja de la comunidad (valida el correo, recorta los largos,
ignora duplicados y tiene una trampa para robots) o filas a la hoja de métricas
(solo valores de una lista cerrada, a lo más 20 por pedido). Nada permite leer la planilla ni los correos inscritos.
Si algún día llega spam, se puede cambiar la URL con una implementación nueva
y actualizar el secreto.

El formulario manda el JSON como `text/plain` para que el navegador no haga la
consulta previa de CORS, que Apps Script no responde. La respuesta llega tras
una redirección a `script.googleusercontent.com`, que normalmente se deja leer
desde otro dominio. Si un navegador no la deja leer, `estaticos/club.js`
reenvía a ciegas (`no-cors`) y muestra "¡Listo!": el script ignora el correo
repetido, así que reenviar no duplica nada.

Sin `MERCADITO_ENDPOINT` (por ejemplo, `npm run ver`), la tarjeta de la comunidad se
muestra como "Muy pronto". Para probarla en local, `test/sitio.test.mjs` levanta
un Apps Script falso (`crearEndpointPrueba` en `src/servir.mjs`) en otro puerto.

### Métricas anónimas

`estaticos/medir.js` va en todas las páginas menos en las tarjetas QR y manda
eventos al mismo Apps Script (`doPost`, `accion: "medir"`), que los anota en la
hoja **Métricas** de la planilla. **IKIGAI → Actualizar resumen de métricas**
arma la hoja **Resumen de métricas** (totales, una tabla por emprendimiento y
otra por día, con valores y no fórmulas). El pie de cada página lo avisa:
"Medimos las visitas de forma anónima, sin cookies".

| Evento | Cuándo | Detalle |
|---|---|---|
| `vista` | se abre una página (no cuenta recargas ni "atrás") | origen: `directo`, `interno`, `instagram`, `whatsapp`, `google` u `otro` |
| `contacto` | clic en WhatsApp, Instagram o web | `whatsapp`, `instagram`, `web` |
| `copiar` | "Copiar datos" o un botón chico | `todo`, `rut`, `numero`, `correo` |
| `buscar` | se deja de escribir en el buscador del índice (1,2 s) | cuántos resultados hubo |
| `ficha_desde_indice` | clic en una tarjeta del índice | (el código de la ficha) |
| `comunidad` | la tarjeta de /ikigai se ve, o alguien se inscribe | `tarjeta`, `inscripcion`, `ya_inscrita` |

Cada evento lleva además el tipo de página (`indice`, `ficha`, `ikigai`,
`no_disponible`, `404`), el código del emprendimiento si hay, una sesión al
azar guardada en `sessionStorage` (dura lo que dura la pestaña), `movil` o
`escritorio` según el ancho de la ventana y la hora del navegador. La hoja
guarda la hora del servidor, no la del navegador.

**Qué no se guarda nunca:** cookies (no hay ninguna), IP, el navegador o el
aparato, la dirección de donde vino la visita (solo la categoría), la ruta de
un 404, lo que se escribe en el buscador, correos ni nombres. El script solo
acepta valores de una lista cerrada: aunque su URL es pública, nadie puede
escribir texto libre en la hoja.

**El QR no cambia para medir.** Un escaneo se deduce: una `vista` de una ficha
con origen `directo` (sin página anterior) casi siempre es un QR. También cuenta
así quien abre un enlace guardado o escrito a mano; por eso el resumen dice
"probables".

**Por qué `fetch` antes que `sendBeacon`.** Los dos sobreviven a que la página
se cierre, pero `sendBeacon` siempre manda las cookies que el navegador tenga
para el destino, y el destino es `script.google.com`: le diría a Google qué
cuenta visitó qué ficha. `fetch` con `keepalive: true` y `credentials: "omit"`
no manda ninguna. `sendBeacon` queda solo para navegadores sin `keepalive`.

Sin `MERCADITO_ENDPOINT` (vista previa local), el script no hace nada.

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
  plantillas.mjs      HTML de cada página (la de /ikigai reutiliza la de la ficha)
  servir.mjs          servidor local que imita a GitHub Pages, y un Apps Script falso para las pruebas
  tarjetas-pdf.mjs    tarjetas QR en PDF (npm run tarjetas)
estaticos/            CSS, JS, fuentes y logo de IKIGAI (se copian a dist/assets)
apps-script/          el script de la planilla (se sube con clasp)
datos/ejemplo.json    13 emprendimientos FICTICIOS para desarrollar
datos/ikigai.json     la ficha de IKIGAI en /ikigai (no viene de la planilla)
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
