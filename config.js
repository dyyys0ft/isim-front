// Configuración pública del visor.
// La Site Key de Cloudflare Turnstile es pública. El Secret Key se guarda
// como variable secreta del Worker (TURNSTILE_SECRET), nunca aquí.
window.ISIM_CONFIG = {
  turnstileSiteKey: '',
  // URL pública del bucket R2 donde el sistema publica los enlaces y el
  // índice por cédula del portal (portal/<sha256(cédula)>/index.json).
  r2Base: 'https://pub-fcae50a27fc54a9fba407ba5606e1aa2.r2.dev',
};
