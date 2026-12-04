(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const todos = (sel, root = document) => [...root.querySelectorAll(sel)];
  const state = {
    token: '', storageBase: '', prefix: '', manifest: null, key: null, header: null,
    examenes: [], recetas: [], filtro: '', tipo: '', orden: 'fecha-desc', tab: 'examenes',
  };
  const app = $('#app');
  const loading = $('#loading');
  const unavailable = $('#unavailable');
  const auth = $('#auth');
  const results = $('#results');
  const logoutBtn = $('#portalLogout');
  const authForm = $('#authForm');
  const authError = $('#authError');
  const authBtn = $('#authBtn');
  const toastEl = $('#toast');
  const lightbox = $('#lightbox');
  const lightboxImg = $('#lightboxImg');
  const modalEl = $('#examModal');
  const modalBody = $('#modalBody');
  const SITE_KEY = (window.ISIM_CONFIG && window.ISIM_CONFIG.turnstileSiteKey) || '';
  const R2_BASE = String((window.ISIM_CONFIG && window.ISIM_CONFIG.r2Base) || '').replace(/\/+$/, '');
  let captchaToken = '';
  let captchaWidget = null;
  let captchaPidiendo = false;
  let examenActual = -1;

  const ICONOS = {
    ver: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.2 12S5.7 5.6 12 5.6 21.8 12 21.8 12 18.3 18.4 12 18.4 2.2 12 2.2 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
    descargar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5v11"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M4.5 20h15"/></svg>',
    buscar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>',
    reloj: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    whatsapp: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.04 2a9.9 9.9 0 0 0-8.4 15.14L2 22l4.98-1.6A9.9 9.9 0 1 0 12.04 2Zm0 18.02a8.1 8.1 0 0 1-4.13-1.13l-.3-.18-2.96.95.95-2.88-.2-.3a8.12 8.12 0 1 1 6.64 3.54Zm4.45-6.08c-.24-.12-1.44-.71-1.66-.79-.22-.08-.38-.12-.55.12-.16.24-.63.79-.77.95-.14.16-.28.18-.52.06-.24-.12-1.03-.38-1.96-1.21-.72-.65-1.21-1.45-1.35-1.69-.14-.24-.02-.37.1-.49.11-.11.24-.28.36-.42.12-.14.16-.24.24-.4.08-.16.04-.3-.02-.42-.06-.12-.55-1.32-.75-1.81-.2-.47-.4-.41-.55-.42h-.47c-.16 0-.42.06-.64.3-.22.24-.84.82-.84 2s.86 2.32.98 2.48c.12.16 1.69 2.58 4.1 3.62.57.25 1.02.4 1.37.51.58.18 1.1.16 1.52.1.46-.07 1.44-.59 1.64-1.16.2-.57.2-1.06.14-1.16-.06-.1-.22-.16-.46-.28Z"/></svg>',
  };

  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const normaliza = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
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
    showToast.timer = window.setTimeout(() => { toastEl.hidden = true; }, 3600);
  };

  function show(el) {
    [loading, unavailable, auth, results].forEach((x) => { x.hidden = x !== el; });
    if (logoutBtn) logoutBtn.hidden = el !== results;
  }

  function cerrarSesionPortal() {
    state.manifest = null;
    state.key = null;
    state.examenes = [];
    state.recetas = [];
    state.filtro = '';
    state.tipo = '';
    state.orden = 'fecha-desc';
    state.tab = 'examenes';
    cerrarModal();
    lightbox.hidden = true;
    lightboxImg.src = '';
    authForm.reset();
    authError.hidden = true;
    authBtn.disabled = false;
    authBtn.textContent = 'Ver mis resultados';
    ['#resultHeader', '#examRows', '#recetasList', '#footer'].forEach((selector) => {
      const el = $(selector);
      if (el) el.innerHTML = '';
    });
    const buscador = $('#examSearch');
    if (buscador) buscador.value = '';
    const tipos = $('#examType');
    if (tipos) tipos.innerHTML = '';
    const orden = $('#examSort');
    if (orden) orden.value = 'fecha-desc';
    show(auth);
    reiniciarCaptcha();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    window.setTimeout(() => $('#doc1')?.focus(), 80);
  }

  function parseToken() {
    const params = new URLSearchParams(location.search);
    const path = location.pathname.match(/\/v\/([^/?#]+)/);
    state.token = params.get('t') || (path ? decodeURIComponent(path[1]) : '');
    state.storageBase = String(params.get('s') || '').replace(/\/+$/, '');
  }

  function leerHeader(buffer) {
    if (buffer.length < 39 || new TextDecoder().decode(buffer.slice(0, 5)) !== 'ISIM1') return null;
    const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
    return {
      iteraciones: view.getUint32(6),
      salt: buffer.slice(10, 26),
      iv: buffer.slice(26, 38),
      ciphertext: buffer.slice(38),
    };
  }

  async function cargarManifestDesde(token, storageBase) {
    if (!token) return false;
    const base = String(storageBase || R2_BASE).replace(/\/+$/, '');
    if (!base) return false;
    const prefix = 'links/' + token;
    const res = await fetch(base + '/' + prefix + '/manifest.bin', { cache: 'no-store' });
    if (!res.ok) return false;
    const buffer = new Uint8Array(await res.arrayBuffer());
    const header = leerHeader(buffer);
    if (!header) return false;
    state.token = token;
    state.storageBase = base;
    state.prefix = prefix;
    state.header = header;
    return true;
  }

  async function sha256Hex(texto) {
    const datos = new TextEncoder().encode(texto);
    const hash = await crypto.subtle.digest('SHA-256', datos);
    return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function iniciarPorCedula(cedula) {
    if (!R2_BASE) return false;
    const hash = await sha256Hex(normalizeDoc(cedula));
    const res = await fetch(R2_BASE + '/portal/' + hash + '/index.json', { cache: 'no-store' });
    if (!res.ok) return false;
    let indice = null;
    try { indice = await res.json(); } catch { return false; }
    if (!indice || !indice.token) return false;
    return cargarManifestDesde(String(indice.token), indice.storageBase || R2_BASE);
  }

  async function loadManifest() {
    parseToken();
    try {
      if (!(await cargarManifestDesde(state.token, state.storageBase))) return show(auth);
      show(auth);
      const intro = $('#authIntro');
      const name = paramsName();
      if (name) intro.textContent = 'Ingrese la cédula de ' + name + ' dos veces para confirmar su identidad.';
      iniciarCaptcha();
      $('#doc1').focus();
    } catch {
      show(auth);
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

  /* ---------------- Datos de los exámenes ---------------- */
  function descripcionExamen(e) {
    const candidato = [e.diagnostico, e.texto, e.observaciones].find((x) => x && String(x).trim());
    return candidato ? String(candidato).trim() : '';
  }

  function analisisExamen(e) {
    return String(e.analisis || '').trim();
  }

  function estaVencido(e) {
    const t = Date.parse(e.disponibleHasta || '');
    return Number.isFinite(t) && t < Date.now();
  }

  function numeroWhatsApp(tel) {
    const digitos = String(tel || '').replace(/\D/g, '');
    if (!digitos) return '';
    if (digitos.startsWith('593')) return digitos;
    if (digitos.startsWith('0')) return '593' + digitos.slice(1);
    return digitos;
  }

  function enlaceWhatsApp() {
    const inst = state.manifest?.institucion || {};
    const numero = numeroWhatsApp(inst.telefono);
    if (!numero) return '';
    const paciente = state.manifest?.paciente || {};
    const nombre = paciente.nombre || 'usuario';
    const texto = 'Hola ISIM, soy ' + nombre + '. Necesito revisar nuevamente mi examen médico que ya expiró en el portal en línea. EXAMEN realizado. Disponible nuevamente. Gracias.';
    return 'https://wa.me/' + numero + '?text=' + encodeURIComponent(texto);
  }

  function avisoVencido(e) {
    const inst = state.manifest?.institucion || {};
    const horario = String(inst.horario || '').trim() || 'lunes a viernes en horario de atención';
    const subido = e.subidoEn ? fmtD(e.subidoEn) : '';
    const vence = e.disponibleHasta ? fmtD(e.disponibleHasta) : '';
    const wa = enlaceWhatsApp();
    const motivo = vence
      ? 'Venció el ' + esc(vence) + ' o su acceso fue revocado.'
      : 'Su acceso fue revocado.';
    return '<div class="aviso-vencido">' +
      '<b>Este examen ya no está disponible.</b>' +
      '<p>' + motivo + ' El tiempo en línea es de 30 días' +
      (subido ? ' desde que se subió (el ' + esc(subido) + ')' : '') + '. ' +
      'Si necesita revisarlo nuevamente, envíe un mensaje por WhatsApp al instituto o acérquese a recepción de ' + esc(horario) + '.</p>' +
      (wa ? '<a class="btn-accion wa" href="' + wa + '" target="_blank" rel="noopener">' + ICONOS.whatsapp + '<span>Escribir por WhatsApp</span></a>' : '') +
      '</div>';
  }

  function textoBuscable(e) {
    return normaliza([
      e.titulo, e.tipo_label, e.tipo, e.medico, e.especialidad,
      e.texto, e.descripcion, e.analisis, e.diagnostico, e.observaciones,
    ].filter(Boolean).join(' '));
  }

  /* ---------------- Render de la tabla ---------------- */
  function render(manifest, key) {
    state.manifest = manifest;
    state.key = key;
    state.examenes = Array.isArray(manifest.examenes) ? manifest.examenes : [];
    state.recetas = Array.isArray(manifest.recetas) ? manifest.recetas : [];
    state.filtro = '';
    state.tipo = '';
    state.orden = 'fecha-desc';
    const inst = manifest.institucion || {};
    const logo = $('#logo');
    if (inst.logo) { logo.src = inst.logo; logo.hidden = false; }
    const nombre = manifest.paciente?.nombre || 'Paciente';
    $('#resultHeader').innerHTML =
      '<div class="result-head">' +
        '<div><div class="eyebrow">Exámenes y recetas médicas en línea</div>' +
        '<div class="patient">' + esc(nombre) + '</div>' +
        '<div class="muted">' + esc(inst.nombre || 'Instituto de Salud Integral de la Mujer') + '</div></div>' +
      '</div>';

    pintarTipos();
    const buscador = $('#examSearch');
    if (buscador) buscador.value = '';
    const selector = $('#examSort');
    if (selector) selector.value = state.orden;
    pintarTabla();
    pintarRecetas();
    actualizarTabs();
    setTab(state.examenes.length || !state.recetas.length ? 'examenes' : 'recetas');

    const pie = [inst.pie_general, 'Este enlace es personal y confidencial.'].filter(Boolean).join(' ');
    $('#footer').textContent = [inst.nombre, inst.direccion, inst.telefono ? 'Tel. ' + inst.telefono : '', pie].filter(Boolean).join('\n');
    show(results);
  }

  function renderVacio() {
    const institucion = { nombre: 'Instituto de Salud Integral de la Mujer' };
    state.manifest = { institucion, paciente: { nombre: 'Paciente' }, examenes: [], recetas: [] };
    state.key = null;
    state.examenes = [];
    state.recetas = [];
    state.filtro = '';
    state.tipo = '';
    state.orden = 'fecha-desc';
    $('#resultHeader').innerHTML =
      '<div class="result-head">' +
        '<div><div class="eyebrow">Exámenes y recetas médicas en línea</div>' +
        '<div class="patient">Paciente</div>' +
        '<div class="muted">' + esc(institucion.nombre) + '</div></div>' +
      '<div class="aviso-vacio">No hay exámenes ni recetas publicados para esta cédula en este momento. ' +
      'Si usted tiene documentos en el centro médico, solicite que sean publicados; también puede acercarse a recepción.</div>';
    pintarTipos();
    pintarTabla();
    pintarRecetas();
    actualizarTabs();
    setTab('examenes');
    $('#footer').textContent = institucion.nombre + '\nDocumento confidencial';
    show(results);
  }

  function actualizarTabs() {
    const examenes = $('#tabExamCount');
    if (examenes) examenes.textContent = String(state.examenes.length);
    const recetas = $('#tabRecetaCount');
    if (recetas) recetas.textContent = String(state.recetas.length);
  }

  function setTab(nombre) {
    state.tab = nombre === 'recetas' ? 'recetas' : 'examenes';
    todos('[data-tab]').forEach((boton) => {
      const activo = boton.dataset.tab === state.tab;
      boton.classList.toggle('on', activo);
      boton.setAttribute('aria-selected', activo ? 'true' : 'false');
    });
    const panelExamenes = $('#panelExamenes');
    if (panelExamenes) panelExamenes.hidden = state.tab !== 'examenes';
    const panelRecetas = $('#panelRecetas');
    if (panelRecetas) panelRecetas.hidden = state.tab !== 'recetas';
  }

  function pintarRecetas() {
    const contenedor = $('#recetasList');
    if (!contenedor) return;
    if (!state.recetas.length) {
      contenedor.innerHTML = '<div class="card empty">No hay recetas disponibles.</div>';
      return;
    }
    contenedor.innerHTML = state.recetas.map((receta, index) => {
      const numero = String(receta.numero || '').padStart(5, '0');
      const medico = [receta.medico, receta.especialidad].filter(Boolean).join(' · ');
      const archivo = receta.archivo;
      const acciones = (receta.html
          ? '<button type="button" class="btn-accion pdf" data-receta="' + index + '" title="Ver la receta con el mismo diseño del sistema ISIM">' + ICONOS.ver + '<span>Abrir</span></button>'
          : '') +
        (archivo
          ? '<button type="button" class="btn-accion" data-file="' + archivo.n + '" data-mime="' + esc(archivo.mime || 'application/pdf') + '" data-name="' + esc(archivo.nombre || 'receta.pdf') + '" data-accion="descargar">' + ICONOS.descargar + '<span>Descargar</span></button>'
          : (receta.html ? '' : '<span class="muted small">El PDF de esta receta no está disponible.</span>'));
      return '<article class="receta-card">' +
        '<div class="receta-head">' +
          '<div><div class="exam-type">Receta médica</div><h3>N.º ' + esc(numero) + '</h3></div>' +
          '<span class="badge suave">' + esc(fmtD(receta.fecha)) + '</span>' +
        '</div>' +
        (medico ? '<div class="exam-sub">' + esc(medico) + '</div>' : '') +
        (receta.registro ? '<div class="small muted">Registro: ' + esc(receta.registro) + '</div>' : '') +
        (receta.diagnostico ? '<div class="receta-sec"><div class="label">Diagnóstico</div><p>' + esc(receta.diagnostico) + '</p></div>' : '') +
        (receta.recomendaciones ? '<div class="receta-sec"><div class="label">Recomendaciones</div><p>' + esc(receta.recomendaciones) + '</p></div>' : '') +
        '<div class="receta-acciones">' + acciones + '</div>' +
        '</article>';
    }).join('');
  }

  function pintarTipos() {
    const select = $('#examType');
    if (!select) return;
    const tipos = [];
    for (const e of state.examenes) {
      const clave = String(e.tipo || 'clinico');
      if (!tipos.some((t) => t.clave === clave)) {
        tipos.push({ clave, label: e.tipo_label || clave });
      }
    }
    select.innerHTML = '<option value="">Todos los exámenes</option>' +
      tipos.map((t) => '<option value="' + esc(t.clave) + '">' + esc(t.label) + '</option>').join('');
    select.value = '';
  }

  function listaFiltrada() {
    const q = normaliza(state.filtro);
    const lista = state.examenes
      .map((e, i) => ({ e, i }))
      .filter(({ e }) => {
        if (state.tipo && String(e.tipo || 'clinico') !== state.tipo) return false;
        if (q && !textoBuscable(e).includes(q)) return false;
        return true;
      });
    const fecha = (e) => {
      const t = Date.parse(e.fecha || '');
      return Number.isFinite(t) ? t : 0;
    };
    const nombre = (e) => normaliza(e.titulo || e.tipo_label || '');
    lista.sort((a, b) => {
      if (state.orden === 'fecha-asc') return fecha(a.e) - fecha(b.e);
      if (state.orden === 'nombre-asc') return nombre(a.e).localeCompare(nombre(b.e), 'es');
      if (state.orden === 'nombre-desc') return nombre(b.e).localeCompare(nombre(a.e), 'es');
      if (state.orden === 'tipo') return normaliza(a.e.tipo_label).localeCompare(normaliza(b.e.tipo_label), 'es') || fecha(b.e) - fecha(a.e);
      return fecha(b.e) - fecha(a.e);
    });
    return lista;
  }

  function pintarTabla() {
    const lista = listaFiltrada();
    const cuerpo = $('#examRows');
    if (!cuerpo) return;
    const contador = $('#examCount');
    if (contador) {
      const total = state.examenes.length;
      contador.textContent = lista.length === total
        ? total + (total === 1 ? ' examen' : ' exámenes')
        : lista.length + ' de ' + total + ' exámenes';
    }
    if (!lista.length) {
      cuerpo.innerHTML = '<tr><td colspan="6"><div class="empty">' +
        (state.examenes.length ? 'Ningún examen coincide con la búsqueda.' : 'No hay resultados disponibles.') +
        '</div></td></tr>';
      return;
    }
    cuerpo.innerHTML = lista.map(({ e, i }) => {
      const medico = [e.medico, e.especialidad].filter(Boolean).join(' · ');
      const desc = descripcionExamen(e);
      const analisis = analisisExamen(e);
      const vencido = estaVencido(e);
      const hasta = e.disponibleHasta ? fmtD(e.disponibleHasta) : '';
      const archivos = Array.isArray(e.archivos) ? e.archivos : [];
      return '<tr class="' + (vencido ? 'fila-vencida' : '') + '">' +
        '<td><div class="exam-type">' + esc(e.tipo_label || 'Examen') + '</div>' +
          '<div class="exam-name">' + esc(e.titulo || 'Resultado') + '</div>' +
          (medico ? '<div class="exam-sub">' + esc(medico) + '</div>' : '') + '</td>' +
        '<td class="nowrap">' + esc(fmtD(e.fecha)) + '</td>' +
        '<td class="texto">' + (desc ? '<span>' + esc(desc) + '</span>' : '<span class="muted">—</span>') + '</td>' +
        '<td class="texto">' + (analisis ? '<span>' + esc(analisis) + '</span>' : '<span class="muted">—</span>') + '</td>' +
        '<td class="celda-vence">' + (vencido
          ? '<span class="badge vencido">Vencido</span>' +
            (e.subidoEn ? '<div class="small muted">Subido el ' + esc(fmtD(e.subidoEn)) + '</div>' : '') +
            '<div class="small vencido-nota">El tiempo en línea (30 días) expiró o su acceso fue revocado. ' +
            (enlaceWhatsApp() ? '<a href="' + enlaceWhatsApp() + '" target="_blank" rel="noopener">Escríbanos por WhatsApp</a> o ' : '') +
            'acérquese a recepción.</div>'
          : (hasta ? '<span class="fecha-limite">' + esc(hasta) + '</span>' : '<span class="muted">—</span>')) + '</td>' +
        '<td class="acciones">' +
          '<button type="button" class="btn-accion" data-ver="' + i + '" title="Ver detalle del examen">' + ICONOS.ver + '<span>Ver</span></button>' +
          (!vencido && archivos.length
            ? '<button type="button" class="btn-accion" data-descargar="' + i + '" title="Descargar archivos">' + ICONOS.descargar + '<span>Descargar</span></button>'
            : '') +
        '</td></tr>';
    }).join('');
  }

  /* ---------------- Detalle ---------------- */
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
    const vencido = estaVencido(e);
    if (vencido) return '<p class="muted small">Los archivos de este examen ya no están disponibles en línea.</p>';
    return '<div class="files">' + archivos.map((a) => {
      const esPdf = String(a.mime || '').toLowerCase() === 'application/pdf';
      return '<div class="file"><div class="file-name">' + esc(a.nombre || 'Archivo') + '</div><div class="file-actions">' +
        '<button type="button" class="btn-accion' + (esPdf ? ' pdf' : '') + '" data-file="' + a.n + '" data-mime="' + esc(a.mime || '') + '" data-name="' + esc(a.nombre || 'archivo') + '" data-accion="ver">' + ICONOS.ver + '<span>' + (esPdf ? 'Abrir' : 'Ver') + '</span></button>' +
        '<button type="button" class="btn-accion" data-file="' + a.n + '" data-mime="' + esc(a.mime || '') + '" data-name="' + esc(a.nombre || 'archivo') + '" data-accion="descargar">' + ICONOS.descargar + '<span>Descargar</span></button>' +
        '</div></div>';
    }).join('') + '</div>';
  }

  function abrirExamen(indice) {
    const e = state.examenes[indice];
    if (!e) return;
    examenActual = indice;
    const inst = state.manifest?.institucion || {};
    const medico = [e.medico, e.especialidad].filter(Boolean).join(' · ');
    const vencido = estaVencido(e);
    const hasta = e.disponibleHasta ? fmtD(e.disponibleHasta) : '';
    $('#modalTitle').textContent = e.titulo || 'Resultado';
    modalBody.innerHTML =
      '<div class="detalle-meta"><span class="badge">' + esc(e.tipo_label || 'Examen') + '</span>' +
        '<span class="muted small">' + esc(fmtD(e.fecha)) + (medico ? ' · ' + esc(medico) : '') + '</span>' +
        (vencido
          ? '<span class="badge vencido">Vencido</span>'
          : (hasta ? '<span class="badge suave">' + ICONOS.reloj + 'Disponible hasta ' + esc(hasta) + '</span>' : '')) + '</div>' +
      (vencido ? avisoVencido(e) : '') +
      seccionesExamen(e) +
      '<div class="detalle"><div class="label">Archivos</div>' + archivosHtml(e) + '</div>' +
      '<p class="muted small">' + esc(inst.nombre || '') + ' · Documento confidencial</p>';
    modalEl.hidden = false;
    document.body.classList.add('modal-open');
    $('#modalClose').focus();
  }

  // El HTML de la receta incluye su propio script de ajuste para el PDF. En
  // el portal la política de seguridad no permite scripts incrustados, así que
  // se retiran y el ajuste se hace desde aquí, sobre el mismo documento.
  function htmlRecetaSinScripts(html) {
    return String(html || '').replace(/<script[\s\S]*?<\/script>/gi, '');
  }

  function htmlRecetaParaIframe(html) {
    const limpio = htmlRecetaSinScripts(html);
    const ajuste = '<style>html,body{margin:0;padding:0;overflow:hidden;background:#fff}</style>';
    return /<\/body>/i.test(limpio) ? limpio.replace(/<\/body>/i, ajuste + '</body>') : limpio + ajuste;
  }

  function ajustarRecetaFrame(frame) {
    let doc;
    try { doc = frame.contentDocument; } catch { return; }
    if (!doc || !doc.body) return;
    const W = 210 * 96 / 25.4;
    const H = 148 * 96 / 25.4;
    const ajustar = () => {
      try {
        const z = Math.min((doc.documentElement.clientWidth || 1) / W, (doc.documentElement.clientHeight || 1) / H) || 1;
        doc.documentElement.style.width = '100%';
        doc.documentElement.style.height = '100%';
        doc.documentElement.style.overflow = 'hidden';
        doc.body.style.margin = '0';
        doc.body.style.width = W + 'px';
        doc.body.style.height = H + 'px';
        doc.body.style.zoom = String(z);
        doc.querySelectorAll('.pg').forEach((pg) => {
          pg.style.minHeight = H + 'px';
          pg.style.zoom = '';
        });
      } catch { /* documento aún no listo */ }
    };
    ajustar();
    if (frame.__recetaAjustar !== ajustar) {
      frame.__recetaAjustar = ajustar;
      try { new ResizeObserver(ajustar).observe(frame); } catch { /* sin observer */ }
    }
  }

  function abrirReceta(indice) {
    const receta = state.recetas[indice];
    if (!receta) return;
    const numero = String(receta.numero || '').padStart(5, '0');
    const archivo = receta.archivo;
    const medico = [receta.medico, receta.especialidad].filter(Boolean).join(' · ');
    $('#modalTitle').textContent = 'Receta N.º ' + numero;
    modalBody.innerHTML =
      '<div class="detalle-meta"><span class="badge">Receta médica</span>' +
        '<span class="muted small">' + esc(fmtD(receta.fecha)) + (medico ? ' · ' + esc(medico) : '') + '</span></div>' +
      (receta.html
        ? '<div class="receta-preview"><iframe id="recetaFrame" class="receta-frame" title="Receta N.º ' + esc(numero) + '"></iframe></div>'
        : '<div class="card empty">La vista de esta receta no está disponible. Descargue el PDF.</div>') +
      '<div class="receta-preview-acciones">' +
        (archivo ? '<button type="button" class="btn-accion" data-file="' + archivo.n + '" data-mime="' + esc(archivo.mime || 'application/pdf') + '" data-name="' + esc(archivo.nombre || 'receta.pdf') + '" data-accion="descargar">' + ICONOS.descargar + '<span>Descargar PDF</span></button>' : '') +
      '</div>';
    const frame = $('#recetaFrame', modalBody);
    if (frame) {
      frame.addEventListener('load', () => ajustarRecetaFrame(frame));
      frame.srcdoc = htmlRecetaParaIframe(receta.html);
      ajustarRecetaFrame(frame);
    }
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

  /* ---------------- Archivos ---------------- */
  async function descifrarArchivo(n) {
    const prefijo = state.prefix || ('links/' + state.token);
    const res = await fetch(state.storageBase + '/' + prefijo + '/f/' + pad4(n) + '.bin', { cache: 'no-store' });
    if (!res.ok) throw new Error('No se pudo descargar el archivo.');
    const cipher = new Uint8Array(await res.arrayBuffer());
    const archivo = findFile(n);
    if (!archivo || !archivo.iv) throw new Error('Archivo no encontrado.');
    const plano = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(archivo.iv) }, state.key, cipher);
    return {
      datos: plano,
      mime: archivo.mime || 'application/octet-stream',
      nombre: archivo.nombre || 'archivo',
    };
  }

  async function fetchFile(n, mime, nombre) {
    const archivo = await descifrarArchivo(n);
    const blob = new Blob([archivo.datos], { type: mime || archivo.mime });
    return { blob, url: URL.createObjectURL(blob), nombre: nombre || archivo.nombre };
  }

  function findFile(n) {
    for (const ex of state.manifest?.examenes || []) {
      const f = (ex.archivos || []).find((a) => Number(a.n) === Number(n));
      if (f) return f;
    }
    for (const receta of state.manifest?.recetas || []) {
      if (receta.archivo && Number(receta.archivo.n) === Number(n)) return receta.archivo;
    }
    return null;
  }

  function descargarBlob(blob, nombre) {
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = nombre;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  function nombreSeguro(v) {
    return String(v || 'examen').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80) || 'examen';
  }

  const CRC_TABLA = (() => {
    const tabla = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      tabla[n] = c >>> 0;
    }
    return tabla;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLA[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function crearZip(entradas) {
    const codificador = new TextEncoder();
    const partes = [];
    const central = [];
    let offset = 0;
    const ahora = new Date();
    const hora = ((ahora.getHours() << 11) | (ahora.getMinutes() << 5) | Math.floor(ahora.getSeconds() / 2)) & 0xffff;
    const fecha = (((ahora.getFullYear() - 1980) << 9) | ((ahora.getMonth() + 1) << 5) | ahora.getDate()) & 0xffff;

    for (const entrada of entradas) {
      const nombre = codificador.encode(entrada.nombre);
      const datos = new Uint8Array(entrada.datos);
      const crc = crc32(datos);

      const local = new Uint8Array(30 + nombre.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, hora, true);
      lv.setUint16(12, fecha, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, datos.length, true);
      lv.setUint32(22, datos.length, true);
      lv.setUint16(26, nombre.length, true);
      lv.setUint16(28, 0, true);
      local.set(nombre, 30);

      const cab = new Uint8Array(46 + nombre.length);
      const cv = new DataView(cab.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, hora, true);
      cv.setUint16(14, fecha, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, datos.length, true);
      cv.setUint32(24, datos.length, true);
      cv.setUint16(28, nombre.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      cab.set(nombre, 46);

      partes.push(local, datos);
      central.push(cab);
      offset += local.length + datos.length;
    }

    const cdSize = central.reduce((total, c) => total + c.length, 0);
    const fin = new Uint8Array(22);
    const fv = new DataView(fin.buffer);
    fv.setUint32(0, 0x06054b50, true);
    fv.setUint16(8, central.length, true);
    fv.setUint16(10, central.length, true);
    fv.setUint32(12, cdSize, true);
    fv.setUint32(16, offset, true);
    return new Blob([...partes, ...central, fin], { type: 'application/zip' });
  }

  async function descargarExamen(indice) {
    const e = state.examenes[indice];
    const archivos = Array.isArray(e?.archivos) ? e.archivos : [];
    if (!e || !archivos.length) return showToast('Este examen no tiene archivos adjuntos.');
    if (estaVencido(e)) return showToast('Este examen ya no está disponible.');
    try {
      if (archivos.length === 1) {
        const a = archivos[0];
        const { datos, mime, nombre } = await descifrarArchivo(a.n);
        descargarBlob(new Blob([datos], { type: mime }), nombre);
        return;
      }
      showToast('Preparando ' + archivos.length + ' archivos…');
      const entradas = [];
      for (const a of archivos) {
        const { datos, nombre } = await descifrarArchivo(a.n);
        entradas.push({ nombre, datos });
      }
      const base = nombreSeguro((e.titulo || 'examen') + '_' + String(e.fecha || '').slice(0, 10));
      descargarBlob(crearZip(entradas), base + '.zip');
    } catch (error) {
      showToast(error.message || 'No se pudieron descargar los archivos.');
    }
  }

  /* ---------------- Eventos ---------------- */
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
      let key, manifest;
      if (state.token && state.storageBase && state.header) {
        // Enlace compartido con token en la URL.
        ({ key, manifest } = await decryptManifest(doc1));
      } else {
        // El portal siempre entra por cédula: busca el índice público del
        // paciente en R2. Si no existe o no hay documentos, la cédula sigue
        // siendo válida y se muestra la vista vacía.
        const encontrado = await iniciarPorCedula(doc1);
        if (!encontrado) {
          renderVacio();
          reiniciarCaptcha();
          authBtn.disabled = false;
          authBtn.textContent = 'Ver mis resultados';
          return;
        }
        ({ key, manifest } = await decryptManifest(doc1));
      }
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
    const descargar = event.target.closest('[data-descargar]');
    if (descargar) { descargarExamen(Number(descargar.dataset.descargar)); }
  });

  $('#examSearch').addEventListener('input', (event) => {
    state.filtro = event.target.value;
    pintarTabla();
  });

  $('#examType').addEventListener('change', (event) => {
    state.tipo = event.target.value;
    pintarTabla();
  });

  $('#examSort').addEventListener('change', (event) => {
    state.orden = event.target.value;
    pintarTabla();
  });

  async function manejarArchivoClick(event) {
    const recetaBtn = event.target.closest('[data-receta]');
    if (recetaBtn) {
      abrirReceta(Number(recetaBtn.dataset.receta));
      return;
    }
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
    const original = btn.innerHTML;
    btn.innerHTML = '<span>Abriendo…</span>';
    try {
      if (accion === 'descargar') {
        const archivo = await descifrarArchivo(n);
        descargarBlob(new Blob([archivo.datos], { type: archivo.mime }), archivo.nombre);
      } else {
        const { url } = await fetchFile(n, mime, nombre);
        if (mime.startsWith('image/')) {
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
      }
    } catch (error) {
      if (ventanaPdf) ventanaPdf.close();
      showToast(error.message || 'No se pudo abrir el archivo.');
    } finally {
      btn.disabled = false;
      btn.innerHTML = original;
    }
  }

  modalBody.addEventListener('click', manejarArchivoClick);
  $('#recetasList').addEventListener('click', manejarArchivoClick);

  todos('[data-tab]').forEach((boton) => {
    boton.addEventListener('click', () => setTab(boton.dataset.tab));
  });

  $('#modalClose').onclick = cerrarModal;
  $('#modalClose2').onclick = cerrarModal;
  modalEl.addEventListener('click', (event) => { if (event.target === modalEl) cerrarModal(); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !modalEl.hidden) cerrarModal(); });

  $('#portalLogout').onclick = cerrarSesionPortal;

  $('#lightboxClose').onclick = () => {
    lightbox.hidden = true;
    lightboxImg.src = '';
  };
  lightbox.onclick = (event) => {
    if (event.target === lightbox) $('#lightboxClose').click();
  };

  // Este portal es para todos los pacientes: al cargar siempre mostramos el
  // formulario de cédula. Si la URL trae un token compartido, se precarga su
  // manifiesto; el paciente igualmente confirma su identidad con la cédula.
  parseToken();
  show(auth);
  const intro = $('#authIntro');
  const name = paramsName();
  if (name) intro.textContent = 'Ingrese la cédula de ' + name + ' dos veces para confirmar su identidad.';
  if (state.token && state.storageBase) {
    cargarManifestDesde(state.token, state.storageBase).catch(() => {});
  }
  iniciarCaptcha();
  $('#doc1').focus();
})();
