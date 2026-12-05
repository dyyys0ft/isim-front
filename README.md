# Portal de Resultados ISIM

Aplicación que muestra los exámenes cifrados de una paciente. No tiene base de
datos ni sesiones: el paquete se descifra en el navegador con la cédula.

El logo institucional (`logo.png`) aparece en el inicio de sesión y en la revisión.
Cada examen muestra su **análisis médico** y su propia fecha de **disponible hasta**.
Los exámenes se muestran en tarjetas adaptables, con búsqueda, filtro por tipo y ordenamiento (fecha, nombre, tipo).
Los botones **Ver** y **Descargar** usan iconos; si el examen tiene varios archivos,
**Descargar** genera un único ZIP en el navegador (los archivos se descifran en memoria).

- Repositorio: https://github.com/dyyys0ft/isim-front
- Producción: Cloudflare Pages (despliegue automático en cada `push` a `main`)

## Cómo está organizado

| Archivo | Uso |
| --- | --- |
| `index.html` | Pantalla de cédula y resultados |
| `styles.css` | Diseño tipo ISIM |
| `app.js` | Descifrado AES-256-GCM, captcha y tarjetas de exámenes |
| `config.js` | Configuración pública (Site Key de Turnstile) |
| `worker.js` | Worker: assets + validación del captcha en `/api/turnstile` |
| `_headers` | CSP y cabeceras de seguridad |
| `wrangler.jsonc` | Configuración del Worker (assets y fallback SPA) |
| `.assetsignore` | Archivos que no se publican |

No hay paso de compilación: los archivos se publican tal cual.

## Despliegue en Cloudflare Workers

El proyecto está conectado a GitHub mediante **Workers Builds**. Cada `push` a
`main` ejecuta `npx wrangler deploy` y publica automáticamente.

Configuración del proyecto en Cloudflare:

- **Deploy command:** `npx wrangler deploy`
- **Build command:** vacío
- **Root directory:** `/`

La configuración vive en `wrangler.jsonc`:

```jsonc
{
  "name": "isim-front",
  "assets": {
    "directory": ".",
    "not_found_handling": "single-page-application"
  }
}
```

`run_worker_first` envía cada petición al Worker, que sirve los archivos y
responde `/api/turnstile`; `not_found_handling` hace que cualquier ruta
(`/v/<token>`) reciba `index.html`.
**No use `_redirects`**: en Workers, `/* /index.html 200` se rechaza como bucle
infinito.

La URL queda como `https://<worker>.<subdominio>.workers.dev`. Cópiela en ISIM:
**Ajustes → Enlaces → URL del visor**.

## Captcha (Cloudflare Turnstile)

El visor pide un captcha antes de descifrar los resultados. Son dos llaves:

1. En Cloudflare: **Turnstile → Add widget**. Dominio: `isim-front.isim-examenes.workers.dev`.
   Copie la **Site Key** (pública) y la **Secret Key** (privada).
2. Pegue la Site Key en `config.js`:

   ```js
   window.ISIM_CONFIG = { turnstileSiteKey: "0x4AAAAAAA..." };
   ```

3. Guarde la Secret Key como variable secreta del Worker (nunca en el repo):

   ```
   npx wrangler secret put TURNSTILE_SECRET
   ```

   O en el panel: **Worker isim-front → Settings → Variables and Secrets →
   Add → Secret** con el nombre `TURNSTILE_SECRET`.

Sin `TURNSTILE_SECRET` el endpoint responde `ok` y el captcha queda desactivado;
sin Site Key el widget no se muestra. Con ambas llaves la verificación es real y
ocurre en el servidor (el navegador no puede saltarla).

## Almacenamiento R2

1. En Cloudflare, vaya a **R2 → Create bucket**: `isimexamenes`.
2. En el bucket, **Settings → Public access → Allow Access** y copie la URL
   `https://pub-....r2.dev`.
3. Cree un **API Token** de R2 con permiso **Object Read & Write** y copie
   Access Key ID y Secret Access Key.
4. En **Settings → Lifecycle rules**, agregue una regla para **delete objects
   after 30 days**.
5. En **Settings → CORS**, permita:
   - Origins: `*` (los archivos están cifrados)
   - Methods: `GET`
   - Headers: `*`

## Configuración en ISIM

Vaya a **Ajustes → Enlaces** y complete:

- Endpoint: `https://<accountid>.r2.cloudflarestorage.com`
- Bucket: `isimexamenes`
- Access Key / Secret Key
- URL pública del bucket: `https://pub-....r2.dev`
- URL del visor: la URL de Pages (`https://....pages.dev`)
- Días de vigencia: 30
- Tamaño máximo: 200 MB

Guarde y pulse **Probar conexión**. Luego, en la pestaña **Exámenes** de una
paciente, use **Compartir** para generar el enlace del portal (publica los
exámenes y las recetas vigentes). El botón **Eliminar de la Web** se habilita
solo cuando existe un enlace activo generado con **Compartir**.

## Seguridad

- AES-256-GCM con clave derivada de la cédula (PBKDF2-SHA256, 200.000 iteraciones).
- La cédula no se guarda en el paquete cifrado.
- El enlace es un token aleatorio de 32 bytes; se regenera al subir o eliminar un examen.
- Cada examen guarda su propio vencimiento (`clinical_exams.web_expira_en`): 30 días desde
  que se publica. Al vencer, el portal lo marca como **Vencido** y bloquea la descarga.
- El análisis médico viaja dentro del paquete cifrado y solo se muestra tras validar la cédula.
- Los archivos se borran automáticamente a los 30 días por la regla de ciclo de vida de R2.
- El sistema ISIM conserva los originales; la nube solo tiene copias cifradas temporales.
- Captcha Turnstile verificado en el Worker antes de mostrar el formulario.
- Este repositorio no contiene credenciales ni datos de pacientes.
