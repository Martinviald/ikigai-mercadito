# Mercadito IKIGAI — notas para Claude Code

Directorio de emprendimientos de la comunidad IKIGAI Women, con un QR fijo por
emprendimiento. El README explica la arquitectura; aquí van las reglas que no
se deben romper.

## Quién escribe

Puede ser Martín (ingeniero, dueño del repo) o Colomba (dueña de IKIGAI, no
técnica). Con Colomba, sin jerga: dile qué cambió en el sitio, no qué archivo
tocaste. El contenido (emprendimientos, datos, logos) **no se edita en el repo**:
se edita en la planilla y se publica desde su menú IKIGAI. Si te pide "agrega a
tal emprendedora" o "cambia su cuenta", explícale cómo hacerlo en la planilla
(`docs/operar.md`).

## Reglas que no se deben romper

- **El QR codifica `https://mercadito.ikigaiwoman.cl/e/<código>`.** Hay tarjetas
  impresas. Nunca cambies el formato de esa URL, el dominio, la forma de los
  códigos (`[a-hjkmnp-z2-9]{6}`) ni que `/e/<código>` responda siempre: si el
  emprendimiento ya no está, con la página de "no disponible", nunca con un 404.
- **Se publica todo o nada.** Si la planilla tiene un error, el build falla y
  queda la versión anterior. No conviertas errores en advertencias para "que
  pase": un RUT mal escrito hace que una transferencia rebote.
- **La validación existe dos veces**, en `apps-script/Codigo.gs` (`validar_`) y en
  `src/datos.mjs` y `src/utiles.mjs`. Si cambias una, cambia la otra.
  `test/apps-script.test.mjs` las compara.
- **El texto de "Copiar datos"** (`textoTransferencia` en `utiles.mjs`) tiene
  una etiqueta por línea: es el formato que reconocen las apps de bancos
  chilenos. `test/sitio.test.mjs` fija el texto exacto.
- **Las fichas llevan `noindex`** (tienen datos bancarios). El índice no.
- **Sin Netlify para el hosting**: los créditos gratuitos son compartidos con
  ikigaiwoman.cl y agotarlos pausaría el sitio principal. Ver el README.
- **Nada de pago** sin autorización explícita de Martín.

## Antes de dar algo por terminado

```bash
npm test                                   # lógica, Apps Script simulado y navegador
node herramientas/capturas.mjs /tmp/cap    # mirar las capturas: celular claro y oscuro, escritorio
```

- La página no se ensancha en el celular (lo prueba `sitio.test.mjs`).
- Ningún texto quedó en voseo.
- Si tocaste `apps-script/`, súbelo con `bash herramientas/conectar-planilla.sh`
  (actualiza la misma implementación web, así no cambia la URL).
- Un push a `main` publica el sitio con los datos de la planilla.

## Español: tuteo neutro, nunca voseo

Todo el texto (sitio, planilla, mensajes del script, comentarios, commits) va en
tuteo neutro latinoamericano: `revisa`, `corrige`, `tienes`. Nunca `revisá`,
`corregí`, `tenés`.

## Rutas

El repo está en `~/Desktop/ikigai-mercadito`, que es un symlink a una ruta con
espacios y paréntesis. Cita siempre las rutas entre comillas dobles. clasp
necesita la ruta real: `cd -P`.
