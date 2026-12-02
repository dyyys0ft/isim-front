(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const state = { token: '', storageBase: '', manifest: null, key: null, header: null, examenes: [] };
  const app = $('#app');
  const loading = $('#loading');
  const unavailable = $('#unavailable');
  const auth = $('#auth');
  const results = $('#results');
  const authForm = $('#authForm');
  const authError = $('#authError');
  const authBtn = $('#authBtn');
  const toastEl = $('#toast');
  const lightbox = $('#lightbox');
  const lightboxImg = $('#lightboxImg');
  const modalEl = $('#examModal');
  const modalBody = $('#modalBody');
  const SITE_KEY = (window.ISIM_CONFIG && window.ISIM_CONFIG.turnstileSiteKey) || '';
  let captchaToken = '';
  let captchaWidget = null;
  let captchaPidiendo = false;
  let examenActual = -1;

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmtD = (v) => {
    const s = String(v || '').slice(0, 10);
    const p = s.split('-');
    return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : s;
  };
  const fmtFechaHora = (v) => {
    if (!v) return '';
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return String(v);
    return d.toLocaleString('es-EC', { dateStyle: 'medium', timeStyle: 'short' });
  };
  const normalizeDoc = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const b64ToBytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const pad4 = (n) => String(n).padStart(4, '0');
  const showToast = (text) => {
    toastEl.textContent = text;
    toastEl.hidden = false;
    window.clearTimeout(showToast.timer);
    showToast.timer = window.setTimeout(() => { toastEl.hidden = true; }, 3200);
  };

  function show(el) {
    [loading, unavailable, auth, results].forEach((x) => { x.hidden = x !== el; });
  }

  function parseToken() {
    const params = new URLSearchParams(location.search);
    const path = location.pathname.match(/\/v\/([^/?#]+)/);
    state.token = params.get('t') || (path ? decodeURIComponent(path[1]) : '');
    state.storageBase = String(params.get('s') || '').replace(/\/+$/, '');
  }

  async function loadManifest() {
    parseToken();
    if (!state.token || !state.storageBase) return show(unavailable);
    try {
      const res = await fetch(state.storageBase + '/links/' + encodeURIComponent(state.token) + '/manifest.bin', { cache: 'no-store' });
      if (!res.ok) return show(unavailable);
      const buffer = new Uint8Array(await res.arrayBuffer());
      if (buffer.length < 39 || new TextDecoder().decode(buffer.slice(0, 5)) !== 'ISIM1') return show(unavailable);
      const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
      state.header = {
        iteraciones: view.getUint32(6),
        salt: buffer.slice(10, 26),
        iv: buffer.slice(26, 38),
        ciphertext: buffer.slice(38),
      };
      show(auth);
      const intro = $('#authIntro');
      const name = paramsName();
      if (name) intro.textContent = 'Ingrese la cédula de ' + name + ' dos veces para confirmar su identidad.';
      iniciarCaptcha();
      $('#doc1').focus();
    } catch {
      show(unavailable);
    }
  }

  function paramsName() {
    const n = new URLSearchParams(location.search).get('n');
    return n ? decodeURIComponent(n) : '';
  }

  /* ---------------- Captcha (Cloudflare Turnstile) ---------------- */
  function iniciarCaptcha() {
    if (!SITE_KEY) return;
    if (window.turnstile) return montarCaptcha();
    if (captchaPidiendo) return;
    captchaPidiendo = true;
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    script.onload = () => { captchaPidiendo = false; montarCaptcha(); };
    script.onerror = () => {
      captchaPidiendo = false;
      const box = $('#captcha');
      if (box) box.innerHTML = '<p class="captcha-error">No se pudo cargar el captcha. Revise su conexión e intente de nuevo.</p>';
    };
    document.head.appendChild(script);
  }

  function montarCaptcha() {
    const box = $('#captcha');
    if (!box || !window.turnstile || !SITE_KEY || captchaWidget !== null) return;
    captchaWidget = window.turnstile.render(box, {
      sitekey: SITE_KEY,
      theme: 'light',
      language: 'es',
      callback: (token) => { captchaToken = token; },
      'expired-callback': () => { captchaToken = ''; },
      'error-callback': () => { captchaToken = ''; },
    });
  }

  function reiniciarCaptcha() {
    captchaToken = '';
    if (window.turnstile && captchaWidget !== null) {
      try { window.turnstile.reset(captchaWidget); } catch { /* ignorar */ }
    }
  }

  async function verificarCaptcha() {
    if (!SITE_KEY) return true;
    if (!captchaToken) throw new Error('Complete la verificación del captcha.');
    const res = await fetch('/api/turnstile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: captchaToken }),
    });
    let data = {};
    try { data = await res.json(); } catch { /* respuesta no JSON */ }
    if (!res.ok || !data.ok) throw new Error(data.error || 'No se pudo validar el captcha. Intente de nuevo.');
    return true;
  }

  async function deriveKey(documento) {
    const material = await crypto.subtle.importKey(
      'raw', new TextEncoder().encode(normalizeDoc(documento)),
      'PBKDF2',
      false,
      ['deriveKey']
    );
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: state.header.salt, iterations: state.header.iteraciones, hash: 'SHA-256' },
      material,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt']
    );
  }

  async function decryptManifest(documento) {
    const key = await deriveKey(documento);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: state.header.iv }, key, state.header.ciphertext);
    const manifest = JSON.parse(new TextDecoder().decode(plain));
    if (manifest.expiraEn && Date.parse(manifest.expiraEn) < Date.now()) {
      throw new Error('expirado');
    }
    return { key, manifest };
  }

  function descripcionExamen(e) {
    const candidato = [e.diagnostico, e.texto, e.analisis, e.observaciones].find((x) => x && String(x).trim());
    return candidato ? String(candidato).trim() : '';
  }

  function render(manifest, key) {
    state.manifest = manifest;
    state.key = key;
    state.examenes = Array.isArray(manifest.examenes) ? manifest.examenes : [];
    const inst = manifest.institucion || {};
    const logo = $('#logo');
    if (inst.logo) { logo.src = inst.logo; logo.hidden = false; }
    const nombre = manifest.paciente?.nombre || 'Paciente';
    const expira = manifest.expiraEn ? fmtFechaHora(manifest.expiraEn) : '';
    $('#resultHeader').innerHTML =
      '<div class="result-head">' +
        '<div><div class="muted small">Resultados de</div><div class="patient">' + esc(nombre) + '</div>' +
        '<div class="muted">' + esc(inst.nombre || 'Instituto de Salud Integral de la Mujer') + '</div></div>' +
        (expira ? '<span class="badge">Disponible hasta ' + esc(expira) + '</span>' : '') +
      '</div>';

    $('#examRows').innerHTML = state.examenes.length ? state.examenes.map((e, i) => {
      const medico = [e.medico, e.especialidad].filter(Boolean).join(' · ');
      const desc = descripcionExamen(e);
      return '<tr>' +
        '<td><div class="exam-type">' + esc(e.tipo_label || 'Examen') + '</div>' +
          '<div class="exam-name">' + esc(e.titulo || 'Resultado') + '</div>' +
          (medico ? '<div class="exam-sub">' + esc(medico) + '</div>' : '') + '</td>' +
        '<td class="nowrap">' + esc(fmtD(e.fecha)) + '</td>' +
        '<td class="desc"><span>' + esc(desc || '—') + '</span></td>' +
        '<td class="acciones"><button type="button" class="btn sm" data-ver="' + i + '">Ver</button>' +
          '<button type="button" class="btn sm ghost" data-print="' + i + '">Imprimir</button></td>' +
      '</tr>';
    }).join('') : '<tr><td colspan="4"><div class="empty">No hay resultados disponibles.</div></td></tr>';

    const pie = [inst.pie_general, 'Este enlace es personal y confidencial.'].filter(Boolean).join(' ');
    $('#footer').textContent = [inst.nombre, inst.direccion, inst.telefono ? 'Tel. ' + inst.telefono : '', pie].filter(Boolean).join('\n');
    show(results);
  }

  /* ---------------- Detalle e impresión ---------------- */
  function seccionesExamen(e) {
    const bloques = [];
    if (e.texto) bloques.push('<div class="detalle"><div class="label">Informe</div><p>' + esc(e.texto) + '</p></div>');
    if (e.analisis) bloques.push('<div class="detalle"><div class="label">Análisis médico</div><p>' + esc(e.analisis) + '</p></div>');
    if (e.diagnostico) bloques.push('<div class="detalle"><div class="label">Diagnóstico</div><p>' + esc(e.diagnostico) + '</p></div>');
    if (e.observaciones) bloques.push('<div class="detalle"><div class="label">Observaciones</div><p>' + esc(e.observaciones) + '</p></div>');
    return bloques.join('');
  }

  function archivosHtml(e) {
    const archivos = Array.isArray(e.archivos) ? e.archivos : [];
    if (!archivos.length) return '<p class="muted small">Sin archivos adjuntos.</p>';
    return '<div class="files">' + archivos.map((a) => {
      const esPdf = String(a.mime || '').toLowerCase() === 'application/pdf';
      return '<div class="file"><div class="file-name">' + esc(a.nombre || 'Archivo') + '</div><div class="file-actions">' +
        '<button type="button" class="btn ' + (esPdf ? 'pdf' : '') + '" data-file="' + a.n + '" data-mime="' + esc(a.mime || '') + '" data-name="' + esc(a.nombre || 'archivo') + '" data-accion="ver">' + (esPdf ? 'Abrir PDF' : 'Ver') + '</button>' +
        '<button type="button" class="btn" data-file="' + a.n + '" data-mime="' + esc(a.mime || '') + '" data-name="' + esc(a.nombre || 'archivo') + '" data-accion="descargar">Descargar</button>' +
      '</div></div>';
    }).join('') + '</div>';
  }

  function abrirExamen(indice) {
    const e = state.examenes[indice];
    if (!e) return;
    examenActual = indice;
    const inst = state.manifest?.institucion || {};
    const medico = [e.medico, e.especialidad].filter(Boolean).join(' · ');
    $('#modalTitle').textContent = e.titulo || 'Resultado';
    modalBody.innerHTML =
      '<div class="detalle-meta"><span class="badge">' + esc(e.tipo_label || 'Examen') + '</span>' +
        '<span class="muted small">' + esc(fmtD(e.fecha)) + (medico ? ' · ' + esc(medico) : '') + '</span></div>' +
      seccionesExamen(e) +
      '<div class="detalle"><div class="label">Archivos</div>' + archivosHtml(e) + '</div>' +
      '<p class="muted small">' + esc(inst.nombre || '') + ' · Documento confidencial</p>';
    modalEl.hidden = false;
    document.body.classList.add('modal-open');
    $('#modalClose').focus();
  }

  function cerrarModal() {
    modalEl.hidden = true;
    document.body.classList.remove('modal-open');
    modalBody.innerHTML = '';
    examenActual = -1;
  }

  function imprimirExamen(indice) {
    const e = state.examenes[indice];
    if (!e) return;
    const inst = state.manifest?.institucion || {};
    const nombre = state.manifest?.paciente?.nombre || 'Paciente';
    const medico = [e.medico, e.especialidad].filter(Boolean).join(' · ');
    $('#printArea').innerHTML =
      '<div class="print-head"><div class="print-brand">' + esc(inst.nombre || 'ISIM') + '</div>' +
        '<div class="print-sub">Resultados médicos</div></div>' +
      '<div class="print-patient"><b>' + esc(nombre) + '</b><span>' + esc(inst.direccion || '') + '</span></div>' +
      '<h1 class="print-title">' + esc(e.titulo || 'Resultado') + '</h1>' +
      '<div class="print-meta">' + esc(e.tipo_label || 'Examen') + ' · ' + esc(fmtD(e.fecha)) + (medico ? ' · ' + esc(medico) : '') + '</div>' +
      seccionesExamen(e).replace(/class="detalle"/g, 'class="print-block"').replace(/class="label"/g, 'class="print-label"') +
      '<div class="print-foot">' + esc([inst.nombre, inst.direccion, inst.telefono ? 'Tel. ' + inst.telefono : ''].filter(Boolean).join(' · ')) + '</div>';
    document.body.classList.add('printing');
    window.print();
  }

  async function fetchFile(n, mime, nombre) {
    const res = await fetch(state.storageBase + '/links/' + encodeURIComponent(state.token) + '/f/' + pad4(n) + '.bin', { cache: 'no-store' });
    if (!res.ok) throw new Error('No se pudo descargar el archivo.');
    const cipher = new Uint8Array(await res.arrayBuffer());
    const archivo = findFile(n);
    if (!archivo || !archivo.iv) throw new Error('Archivo no encontrado.');
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(archivo.iv) }, state.key, cipher);
    const blob = new Blob([plain], { type: mime || 'application/octet-stream' });
    return { blob, url: URL.createObjectURL(blob), nombre };
  }

  function findFile(n) {
    for (const ex of state.manifest?.examenes || []) {
      const f = (ex.archivos || []).find((a) => Number(a.n) === Number(n));
      if (f) return f;
    }
    return null;
  }

  authForm.onsubmit = async (event) => {
    event.preventDefault();
    authError.hidden = true;
    const doc1 = $('#doc1').value.trim();
    const doc2 = $('#doc2').value.trim();
    if (!doc1 || !doc2) {
      authError.textContent = 'Escriba la cédula en ambos campos.';
      authError.hidden = false;
      return;
    }
    if (normalizeDoc(doc1) !== normalizeDoc(doc2)) {
      authError.textContent = 'Las cédulas no coinciden. Verifique e intente de nuevo.';
      authError.hidden = false;
      return;
    }
    authBtn.disabled = true;
    authBtn.textContent = 'Verificando…';
    try {
      await verificarCaptcha();
      const { key, manifest } = await decryptManifest(doc1);
      render(manifest, key);
    } catch (error) {
      reiniciarCaptcha();
      authError.textContent = error.message === 'expirado'
        ? 'El enlace venció. Solicite uno nuevo en el centro médico.'
        : /captcha/i.test(error.message || '')
          ? error.message
          : 'Cédula incorrecta o enlace inválido. Verifique e intente de nuevo.';
      authError.hidden = false;
      authBtn.disabled = false;
      authBtn.textContent = 'Ver mis resultados';
    }
  };

  $('#examRows').addEventListener('click', (event) => {
    const ver = event.target.closest('[data-ver]');
    if (ver) { abrirExamen(Number(ver.dataset.ver)); return; }
    const imp = event.target.closest('[data-print]');
    if (imp) imprimirExamen(Number(imp.dataset.print));
  });

  modalBody.addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-file]');
    if (!btn) return;
    const n = Number(btn.dataset.file);
    const mime = btn.dataset.mime || '';
    const nombre = btn.dataset.name || 'archivo';
    const accion = btn.dataset.accion;
    const esPdf = String(mime).toLowerCase() === 'application/pdf';
    let ventanaPdf = null;
    if (accion === 'ver' && esPdf) {
      ventanaPdf = window.open('', '_blank');
      if (ventanaPdf) ventanaPdf.document.write('<p style="font-family:Arial,sans-serif;padding:24px;color:#284f8c">Abriendo documento…</p>');
    }
    btn.disabled = true;
    const original = btn.textContent;
    btn.textContent = 'Abriendo…';
    try {
      const { url } = await fetchFile(n, mime, nombre);
      if (accion === 'descargar') {
        const a = document.createElement('a');
        a.href = url;
        a.download = nombre;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      } else if (mime.startsWith('image/')) {
        lightboxImg.src = url;
        lightbox.hidden = false;
      } else if (ventanaPdf) {
        ventanaPdf.location.href = url;
        window.setTimeout(() => URL.revokeObjectURL(url), 120000);
      } else {
        const win = window.open(url, '_blank');
        if (!win) showToast('Permita las ventanas emergentes para abrir el PDF.');
        window.setTimeout(() => URL.revokeObjectURL(url), 120000);
      }
    } catch (error) {
      if (ventanaPdf) ventanaPdf.close();
      showToast(error.message || 'No se pudo abrir el archivo.');
    } finally {
      btn.disabled = false;
      btn.textContent = original;
    }
  });

  $('#modalClose').onclick = cerrarModal;
  $('#modalClose2').onclick = cerrarModal;
  $('#modalPrint').onclick = () => { if (examenActual >= 0) imprimirExamen(examenActual); };
  modalEl.addEventListener('click', (event) => { if (event.target === modalEl) cerrarModal(); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !modalEl.hidden) cerrarModal(); });
  window.addEventListener('afterprint', () => document.body.classList.remove('printing'));

  $('#lightboxClose').onclick = () => {
    lightbox.hidden = true;
    lightboxImg.src = '';
  };
  lightbox.onclick = (event) => {
    if (event.target === lightbox) $('#lightboxClose').click();
  };

  loadManifest();
})();
