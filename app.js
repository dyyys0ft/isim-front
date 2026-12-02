(() => {
  const $ = (sel) => document.querySelector(sel);
  const state = { token: '', storageBase: '', manifest: null, key: null, header: null };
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
      $('#doc1').focus();
    } catch {
      show(unavailable);
    }
  }

  function paramsName() {
    const n = new URLSearchParams(location.search).get('n');
    return n ? decodeURIComponent(n) : '';
  }

  async function deriveKey(documento) {
    const material = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(normalizeDoc(documento)),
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

  function logoHtml(inst) {
    if (inst.logo) return '<img id="logo" alt="ISIM" src="' + inst.logo + '">';
    return '';
  }

  function render(manifest, key) {
    state.manifest = manifest;
    state.key = key;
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
    const examenes = Array.isArray(manifest.examenes) ? manifest.examenes : [];
    $('#examList').innerHTML = examenes.length ? examenes.map((e, i) => {
      const archivos = Array.isArray(e.archivos) ? e.archivos : [];
      return '<article class="exam">' +
        '<div class="exam-head"><div><div class="exam-type">' + esc(e.tipo_label || 'Examen') + '</div>' +
          '<div class="exam-title">' + esc(e.titulo || 'Resultado') + '</div>' +
          '<div class="exam-meta">' + esc(fmtD(e.fecha)) +
            (e.medico ? ' · ' + esc(e.medico) : '') +
            (e.especialidad ? ' · ' + esc(e.especialidad) : '') +
          '</div></div></div>' +
        '<div class="exam-body">' +
          (e.texto ? '<div class="label">Informe</div><p>' + esc(e.texto) + '</p>' : '') +
          (e.analisis ? '<div class="label">Análisis médico</div><p>' + esc(e.analisis) + '</p>' : '') +
          (e.diagnostico ? '<div class="label">Diagnóstico</div><p>' + esc(e.diagnostico) + '</p>' : '') +
          (e.observaciones ? '<div class="label">Observaciones</div><p>' + esc(e.observaciones) + '</p>' : '') +
          (archivos.length ? '<div class="label">Archivos</div><div class="files">' + archivos.map((a) => {
            const esPdf = String(a.mime || '').toLowerCase() === 'application/pdf';
            return '<div class="file"><div class="file-name">' + esc(a.nombre || 'Archivo') + '</div><div class="file-actions">' +
              '<button class="btn ' + (esPdf ? 'pdf' : '') + '" data-file="' + a.n + '" data-mime="' + esc(a.mime || '') + '" data-name="' + esc(a.nombre || 'archivo') + '" data-accion="ver">' + (esPdf ? 'Abrir PDF' : 'Ver') + '</button>' +
              '<button class="btn" data-file="' + a.n + '" data-mime="' + esc(a.mime || '') + '" data-name="' + esc(a.nombre || 'archivo') + '" data-accion="descargar">Descargar</button>' +
            '</div></div>';
          }).join('') + '</div>' : '') +
        '</div></article>';
    }).join('') : '<div class="card center"><p class="muted">No hay resultados disponibles.</p></div>';
    const pie = [inst.pie_general, 'Este enlace es personal y confidencial.'].filter(Boolean).join(' ');
    $('#footer').textContent = [inst.nombre, inst.direccion, inst.telefono ? 'Tel. ' + inst.telefono : '', pie].filter(Boolean).join('\n');
    show(results);
  }

  async function fetchFile(n, mime, accion, nombre) {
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
      const { key, manifest } = await decryptManifest(doc1);
      render(manifest, key);
    } catch (error) {
      authError.textContent = error.message === 'expirado'
        ? 'El enlace venció. Solicite uno nuevo en el centro médico.'
        : 'Cédula incorrecta o enlace inválido. Verifique e intente de nuevo.';
      authError.hidden = false;
      authBtn.disabled = false;
      authBtn.textContent = 'Ver mis resultados';
    }
  };

  results.addEventListener('click', async (event) => {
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
      if (ventanaPdf) {
        ventanaPdf.document.write('<p style="font-family:Arial,sans-serif;padding:24px;color:#284f8c">Abriendo documento…</p>');
      }
    }
    btn.disabled = true;
    const original = btn.textContent;
    btn.textContent = 'Abriendo…';
    try {
      const { url } = await fetchFile(n, mime, accion, nombre);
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

  $('#lightboxClose').onclick = () => {
    lightbox.hidden = true;
    lightboxImg.src = '';
  };
  lightbox.onclick = (event) => {
    if (event.target === lightbox) $('#lightboxClose').click();
  };

  loadManifest();
})();
