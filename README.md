# Portal de Resultados ISIM

Aplicación estática que muestra los resultados cifrados de una paciente. No tiene
base de datos ni sesiones: el paquete se descifra en el navegador con la cédula.

- Repositorio: https://github.com/dyyys0ft/isim-front
- Producción: Cloudflare Pages (despliegue automático en cada `push` a `main`)

## Cómo está organizado

| Archivo | Uso |
| --- | --- |
| `index.html` | Pantalla de cédula y resultados |
| `styles.css` | Diseño tipo ISIM |
| `app.js` | Descifrado AES-256-GCM y render de exámenes |
| `_redirects` | Rutas `/v/<token>` servidas por `index.html` |
| `_headers` | CSP y cabeceras de seguridad |

No hay paso de compilación: los archivos se publican tal cual.

## Despliegue en Cloudflare Pages

### Opción A — conectado a GitHub (recomendado)

1. Cloudflare → **Workers & Pages → Create → Pages → Connect to Git**.
2. Autorice GitHub y elija el repositorio `dyyys0ft/isim-front`.
3. Rama de producción: `main`.
4. Configuración de compilación:
   - Framework preset: **None**
   - Build command: **(vacío)**
   - Build output directory: `/`
5. **Save and Deploy**.
6. Cloudflare le dará una URL como `https://isim-front.pages.dev`.

Desde ese momento, cada `push` a `main` publica automáticamente. Los cambios en
otras ramas generan una vista previa.

### Opción B — subida manual

**Workers & Pages → Create → Pages → Upload assets** y subir esta carpeta completa.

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
paciente, use **Subir a la web** / **Eliminar de la web**.

## Seguridad

- AES-256-GCM con clave derivada de la cédula (PBKDF2-SHA256, 200.000 iteraciones).
- La cédula no se guarda en el paquete cifrado.
- El enlace es un token aleatorio de 32 bytes; se regenera al subir o eliminar un examen.
- Los archivos se borran automáticamente a los 30 días por la regla de ciclo de vida de R2.
- El sistema ISIM conserva los originales; la nube solo tiene copias cifradas temporales.
- Este repositorio no contiene credenciales ni datos de pacientes.
