// Hoki · kiosco escolar — lógica de la app (Firebase Auth + Firestore)
import { firebaseConfig } from './firebase-config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithRedirect,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail,
  sendEmailVerification, signOut } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { initializeFirestore, getFirestore, persistentLocalCache, doc, collection, query, where, onSnapshot,
  addDoc, updateDoc, deleteDoc, setDoc, getDoc, getDocs } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $$ = n => '$' + Math.round(n || 0).toLocaleString('es-AR');
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const genCode = () => Array.from(crypto.getRandomValues(new Uint32Array(6)), v => ABC[v % ABC.length]).join('');
const hoy0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };
const hora = t => { const d = new Date(t); return (t >= hoy0() ? 'Hoy ' : d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }) + ' ') + d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }); };
const DEF_PRODS = [{ n: 'Alfajor', p: 900 }, { n: 'Agua 500 ml', p: 800 }, { n: 'Jugo', p: 1000 }, { n: 'Galletitas', p: 700 }, { n: 'Fruta', p: 500 }, { n: 'Sándwich', p: 1800 }, { n: 'Barra de cereal', p: 600 }, { n: 'Chocolatada', p: 1100 }];

function toast(t) { const e = $('toast'); e.textContent = t; e.classList.remove('hide'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.add('hide'), 2800); }
function msg(id, t, ok) { $(id).innerHTML = t ? `<div class="msg ${ok ? 'okm' : 'err'}">${esc(t)}</div>` : ''; }
const errTxt = e => ({ 'auth/invalid-credential': 'Email o contraseña incorrectos.', 'auth/wrong-password': 'Contraseña incorrecta.', 'auth/user-not-found': 'No hay una cuenta con ese email.',
  'auth/email-already-in-use': 'Ya existe una cuenta con ese email. Probá "Entrar".', 'auth/weak-password': 'La contraseña tiene que tener al menos 6 caracteres.',
  'auth/invalid-email': 'El email no es válido.', 'auth/too-many-requests': 'Demasiados intentos. Esperá unos minutos.',
  'auth/unauthorized-domain': 'Este dominio no está autorizado en Firebase (ver LEEME.md, paso 6).', 'permission-denied': 'No tenés permiso para hacer esto.' }[e?.code] || 'Error: ' + (e?.message || e));

// ---------- estado ----------
let S = { user: null, cfg: null, cfgLoaded: false, isAdmin: false, hijos: [], movsPadre: [], pend: [], hoy: [], cur: null, curMovs: [] };
let sel = null, cart = [], editProds = null, ajFor = null, unsub = {}, scanner = null;
const stop = k => { if (unsub[k]) { unsub[k](); delete unsub[k]; } };
const stopAll = () => Object.keys(unsub).forEach(stop);

// ---------- arranque ----------
if (!firebaseConfig.apiKey || firebaseConfig.apiKey.includes('PEGAR')) {
  show('noconfig');
} else {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app); auth.languageCode = 'es';
  let db;
  try { db = initializeFirestore(app, { localCache: persistentLocalCache() }); } catch { db = getFirestore(app); }
  main(auth, db);
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});

function show(v) {
  for (const x of ['noconfig', 'login', 'setup', 'familia', 'kiosco']) $('v-' + x).classList.toggle('hide', x !== v);
  document.querySelectorAll('#nav a').forEach(a => a.setAttribute('aria-current', a.dataset.v === v));
}

function main(auth, db) {
  // ----- login -----
  $('btnGoogle').onclick = async () => {
    const p = new GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
    try { await signInWithPopup(auth, p); } catch (e) {
      if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment'].includes(e.code)) return signInWithRedirect(auth, p);
      if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') msg('loginMsg', errTxt(e));
    }
  };
  $('fLogin').onsubmit = async e => { e.preventDefault();
    try { await signInWithEmailAndPassword(auth, $('lEmail').value.trim(), $('lPass').value); } catch (err) { msg('loginMsg', errTxt(err)); } };
  $('btnRegistro').onclick = async () => {
    const em = $('lEmail').value.trim(), pw = $('lPass').value;
    if (!em || pw.length < 6) return msg('loginMsg', 'Escribí tu email y una contraseña de al menos 6 caracteres.');
    try { const c = await createUserWithEmailAndPassword(auth, em, pw); sendEmailVerification(c.user).catch(() => {}); toast('Cuenta creada'); } catch (err) { msg('loginMsg', errTxt(err)); } };
  $('btnOlvide').onclick = async () => {
    const em = $('lEmail').value.trim(); if (!em) return msg('loginMsg', 'Escribí tu email arriba y tocá de nuevo.');
    try { await sendPasswordResetEmail(auth, em); msg('loginMsg', 'Te mandamos un email para cambiar la contraseña.', 1); } catch (err) { msg('loginMsg', errTxt(err)); } };
  $('btnSalir').onclick = () => { stopScan(); signOut(auth); };

  onAuthStateChanged(auth, user => {
    stopAll(); S = { ...S, user, cfg: null, cfgLoaded: false, isAdmin: false, hijos: [], movsPadre: [], pend: [], hoy: [], cur: null, curMovs: [] }; sel = null; cart = [];
    $('btnSalir').classList.toggle('hide', !user);
    if (!user) { $('nav').classList.add('hide'); $('kname').textContent = ''; $('status').textContent = ''; return show('login'); }
    $('status').textContent = 'Cargando…';
    const verifyNeeded = !user.emailVerified && user.providerData.some(p => p.providerId === 'password');
    $('verifyBar').classList.toggle('hide', !verifyNeeded);
    if (verifyNeeded) $('verifyBar').innerHTML = 'Revisá tu email para verificar la cuenta. <button class="sm" id="btnReenviar">Reenviar</button>';
    // configuración del kiosco
    unsub.cfg = onSnapshot(doc(db, 'config', 'kiosco'), s => {
      S.cfgLoaded = true; S.cfg = s.exists() ? s.data() : null;
      const admin = !!(S.cfg && user.emailVerified && (S.cfg.admins || []).includes((user.email || '').toLowerCase()));
      if (admin !== S.isAdmin) { S.isAdmin = admin; admin ? subAdmin() : (stop('pend'), stop('hoy'), stop('cur')); }
      $('status').textContent = ''; route();
    }, e => { $('status').textContent = errTxt(e); });
    // datos de la familia
    unsub.hijos = onSnapshot(query(collection(db, 'alumnos'), where('padre', '==', user.uid)), s => {
      S.hijos = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.creado - b.creado); route(); });
    unsub.movsPadre = onSnapshot(query(collection(db, 'movs'), where('padre', '==', user.uid)), s => {
      S.movsPadre = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.ts - a.ts); route(); });
  });
  document.addEventListener('click', e => { if (e.target.id === 'btnReenviar' && auth.currentUser) sendEmailVerification(auth.currentUser).then(() => toast('Email enviado')).catch(() => toast('Probá en unos minutos')); });

  function subAdmin() {
    unsub.pend = onSnapshot(query(collection(db, 'movs'), where('estado', '==', 'pendiente')), s => {
      S.pend = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.ts - b.ts); route(); });
    unsub.hoy = onSnapshot(query(collection(db, 'movs'), where('ts', '>=', hoy0())), s => {
      S.hoy = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.ts - a.ts); route(); });
  }

  // ----- primer uso -----
  $('fSetup').onsubmit = async e => { e.preventDefault(); const u = S.user;
    if (!u.emailVerified) return msg('setupMsg', 'Para administrar el kiosco entrá con Google, o verificá tu email primero.');
    try { await setDoc(doc(db, 'config', 'kiosco'), { nombre: $('sNom').value.trim(), alias: $('sAlias').value.trim(), productos: DEF_PRODS, admins: [u.email.toLowerCase()], creado: Date.now() }); location.hash = 'kiosco'; toast('¡Kiosco listo!'); }
    catch (err) { msg('setupMsg', errTxt(err)); } };

  // ----- navegación -----
  addEventListener('hashchange', route);
  function route() {
    if (!S.user) return;
    if (!S.cfgLoaded) return;
    $('kname').textContent = S.cfg?.nombre ? '· ' + S.cfg.nombre : '';
    $('nav').classList.toggle('hide', !S.isAdmin);
    if (!S.cfg) return show('setup');
    const v = location.hash === '#kiosco' && S.isAdmin ? 'kiosco' : 'familia';
    show(v); v === 'kiosco' ? renderK() : renderFam();
  }

  // =========================== FAMILIA ===========================
  const movsDe = (list, id) => list.filter(m => m.alumno === id);
  const saldoDe = ms => ms.reduce((s, m) => m.estado === 'ok' ? s + (m.tipo === 'carga' ? m.monto : -m.monto) : s, 0);
  const gastoHoyDe = ms => { const h = hoy0(); return ms.filter(m => m.tipo === 'compra' && m.estado === 'ok' && m.ts >= h).reduce((s, m) => s + m.monto, 0); };
  function movLi(m, conNombre) {
    const c = m.tipo === 'carga', p = m.estado === 'pendiente', r = m.estado === 'rechazada';
    const det = c ? (p ? 'Carga pendiente de confirmar' : r ? 'Carga rechazada' : 'Carga de crédito') : (m.items || []).map(i => (i.q > 1 ? i.q + '× ' : '') + i.n).join(', ') || 'Compra';
    return `<li><span class="dot ${p ? 'p' : c ? 'c' : 'v'}">${c ? '+' : '−'}</span><div><b>${conNombre ? esc(m.alumnoNombre || '') + ' · ' : ''}${esc(det)}</b><div class="mute">${hora(m.ts)}</div></div><span class="amt ${p || r ? 'mute' : c ? 'plus' : 'minus'}">${c ? '+' : '−'}${$$(m.monto)}</span></li>`;
  }
  const hijo = () => S.hijos.find(h => h.id === sel);

  function renderFam() {
    const hs = S.hijos; if (!hijo()) sel = hs[0]?.id || null;
    $('famEmpty').classList.toggle('hide', !!hs.length); if (!hs.length) $('altaBox').open = true;
    for (const id of ['cargaBox', 'ajBox']) $(id).classList.toggle('hide', !sel);
    $('chips').innerHTML = hs.length > 1 ? hs.map(h => `<button class="chip" data-h="${h.id}" aria-pressed="${h.id === sel}">${esc(h.nombre.split(' ')[0])}</button>`).join('') : '';
    const a = hijo();
    if (!a) { $('carnet').innerHTML = ''; $('movsFam').innerHTML = ''; return; }
    const ms = movsDe(S.movsPadre, a.id), sl = saldoDe(ms), gh = gastoHoyDe(ms);
    const q = qrcode(0, 'M'); q.addData('KQ1|' + a.id + '|' + a.codigo); q.make();
    $('carnet').innerHTML = `<div class="carnet"><div><div style="font-weight:800;font-size:14px">${esc(S.cfg?.nombre || 'Kiosco escolar')}</div><h2 style="margin:4px 0 2px">${esc(a.nombre)}</h2><div style="font-weight:700">${esc(a.curso || '')}</div>
      <div style="margin-top:14px;font-weight:700;font-size:14px">Saldo disponible</div><div class="saldo">${$$(sl)}</div>
      <div style="margin-top:10px;font-size:14px;font-weight:700">Código: <span class="code">${esc(a.codigo)}</span></div>
      <div style="font-size:14px;margin-top:6px">${a.limite ? `Hoy gastó ${$$(gh)} de ${$$(a.limite)}` : `Hoy gastó ${$$(gh)} · sin tope diario`}</div>
      <div class="row" style="margin-top:12px;gap:8px"><button class="sm dark" data-edit>✏️ Editar</button><button class="sm white" data-print>🖨️ Imprimir</button><button class="sm white" data-pdf>PDF</button><button class="sm white" data-png>Imagen</button></div></div>
      <div class="qr" aria-label="Código QR para mostrar en el kiosco">${q.createSvgTag({ cellSize: 6, margin: 2, scalable: true })}</div></div>`;
    $('movsFam').innerHTML = ms.length ? ms.slice(0, 50).map(m => movLi(m)).join('') : '<li class="mute">Todavía no hay movimientos.</li>';
    const alias = S.cfg?.alias;
    $('pagoInfo').textContent = `Pagale al kiosco en efectivo${alias ? ' o por transferencia al alias ' + alias : ' o por transferencia'}. Cuando el kiosco confirme el pago, el crédito aparece en el saldo.`;
    if (ajFor !== a.id) { ajFor = a.id; $('ajNom').value = a.nombre || ''; $('ajCur').value = a.curso || ''; $('ajLim').value = a.limite || 0; delAsk(false); }
  }
  $('montos').innerHTML = [2000, 5000, 10000, 20000].map(m => `<button data-m="${m}">${$$(m)}</button>`).join('');
  $('montos').onclick = e => { const m = e.target.closest('[data-m]'); if (m) $('montoOtro').value = m.dataset.m; };
  $('chips').onclick = e => { const b = e.target.closest('[data-h]'); if (b) { sel = b.dataset.h; route(); } };
  $('fAlta').onsubmit = async e => { e.preventDefault(); const nombre = $('aNom').value.trim(); if (!nombre) return;
    try { const r = await addDoc(collection(db, 'alumnos'), { nombre, curso: $('aCur').value.trim(), limite: +$('aLim').value || 0, padre: S.user.uid, codigo: genCode(), creado: Date.now() });
      sel = r.id; $('fAlta').reset(); $('altaBox').open = false; toast('Carnet creado'); } catch (err) { toast(errTxt(err)); } };
  $('btnCarga').onclick = async () => { const a = hijo(), m = Math.round(+$('montoOtro').value);
    if (!a || !(m >= 100)) return msg('cargaMsg', 'Elegí un monto de al menos $100.');
    $('btnCarga').disabled = true;
    try { await addDoc(collection(db, 'movs'), { alumno: a.id, alumnoNombre: a.nombre, padre: S.user.uid, tipo: 'carga', estado: 'pendiente', monto: m, ts: Date.now(), items: [], por: S.user.uid });
      $('montoOtro').value = ''; msg('cargaMsg', `Pedido de ${$$(m)} enviado. Queda pendiente hasta que el kiosco confirme el pago.`, 1); } catch (err) { msg('cargaMsg', errTxt(err)); }
    $('btnCarga').disabled = false; };
  $('btnGuardarAj').onclick = async () => { const a = hijo(); if (!a) return; const nombre = $('ajNom').value.trim(); if (!nombre) return toast('Poné un nombre');
    try { await updateDoc(doc(db, 'alumnos', a.id), { nombre, curso: $('ajCur').value.trim(), limite: Math.max(0, +$('ajLim').value || 0) }); ajFor = null; toast('Cambios guardados'); } catch (err) { toast(errTxt(err)); } };
  $('btnNuevoQR').onclick = async () => { const a = hijo(); if (!a) return;
    try { await updateDoc(doc(db, 'alumnos', a.id), { codigo: genCode() }); toast('QR nuevo: volvé a imprimir el carnet'); } catch (err) { toast(errTxt(err)); } };
  function delAsk(on) { const a = hijo(); const sl = a ? saldoDe(movsDe(S.movsPadre, a.id)) : 0;
    $('delBox').innerHTML = on && a ? `<div class="msg err">¿Eliminar el carnet de ${esc(a.nombre)}? El QR deja de funcionar${sl > 0 ? ` y el saldo de ${$$(sl)} queda sin usar (pedí la devolución al kiosco)` : ''}.</div><div class="row" style="margin-top:8px"><button class="no" id="delSi">Sí, eliminar</button><button id="delNo">Cancelar</button></div>` : '<button class="no" id="btnDel">Eliminar carnet</button>'; }
  $('delBox').onclick = async e => { const t = e.target.id; if (t === 'btnDel') return delAsk(true); if (t === 'delNo') return delAsk(false);
    if (t === 'delSi') { try { await deleteDoc(doc(db, 'alumnos', sel)); sel = null; ajFor = null; $('ajBox').open = false; toast('Carnet eliminado'); } catch (err) { toast(errTxt(err)); } } };
  $('carnet').onclick = e => { const a = hijo(); if (!a) return;
    if (e.target.closest('[data-pdf]')) return bajar(a, 'pdf'); if (e.target.closest('[data-png]')) return bajar(a, 'png'); if (e.target.closest('[data-print]')) return imprimir(a);
    if (e.target.closest('[data-edit]')) { const d = $('ajBox'); d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'center' }); } };

  // ---------- carnet para imprimir ----------
  function rr(x, a, b, w, h, r) { x.beginPath(); x.roundRect ? x.roundRect(a, b, w, h, r) : x.rect(a, b, w, h); }
  async function carnetCanvas(a) {
    try { await Promise.all([document.fonts.load('700 60px Fredoka'), document.fonts.load('800 30px Nunito')]); } catch { }
    const W = 900, H = 1300, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    x.fillStyle = '#14c8a8'; rr(x, 0, 0, W, H, 60); x.fill();
    x.fillStyle = '#22201c'; x.textAlign = 'center';
    x.font = '800 32px Nunito, sans-serif'; x.fillText(S.cfg?.nombre || 'Kiosco escolar', W / 2, 90);
    let s = 64; do { x.font = `700 ${s}px Fredoka, sans-serif`; s -= 2; } while (x.measureText(a.nombre).width > W - 100 && s > 24);
    x.fillText(a.nombre, W / 2, 175);
    x.font = '700 36px Nunito, sans-serif'; if (a.curso) x.fillText(a.curso, W / 2, 228);
    const q = qrcode(0, 'M'); q.addData('KQ1|' + a.id + '|' + a.codigo); q.make();
    const n = q.getModuleCount(), box = 700, bx = (W - box) / 2, by = 270; x.fillStyle = '#fff'; rr(x, bx, by, box, box, 36); x.fill();
    const cell = Math.floor((box - 80) / n), off = (box - cell * n) / 2; x.fillStyle = '#000';
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect(bx + off + k * cell, by + off + r * cell, cell, cell);
    x.fillStyle = '#22201c'; rr(x, W / 2 - 210, 1010, 420, 90, 20); x.fill();
    x.fillStyle = '#14c8a8'; x.font = '700 56px Fredoka, sans-serif'; x.fillText(a.codigo.split('').join(' '), W / 2, 1074);
    x.fillStyle = '#22201c'; x.font = '800 30px Nunito, sans-serif'; x.fillText('Mostrá este QR en el kiosco para comprar', W / 2, 1170);
    x.font = '600 24px Nunito, sans-serif'; x.fillText('Si el QR no se lee, decí el código de 6 letras', W / 2, 1215);
    const lx = W / 2 - 52; x.save(); x.translate(lx - 50, 1238); x.scale(44 / 260, 44 / 260);
    x.fillStyle = '#14c8a8'; x.strokeStyle = '#0e1111'; x.lineWidth = 10; rr(x, 4, 4, 252, 252, 62); x.fill(); x.stroke();
    x.lineWidth = 16; x.lineCap = 'round'; x.lineJoin = 'round'; x.stroke(new Path2D('M40 70 V40 H70 M190 40 H220 V70 M220 190 V220 H190 M70 220 H40 V190'));
    x.fillStyle = '#0e1111'; rr(x, 78, 66, 32, 128, 12); x.fill(); rr(x, 150, 66, 32, 128, 12); x.fill(); x.fillStyle = '#fff'; rr(x, 58, 116, 144, 28, 14); x.fill(); x.restore();
    x.fillStyle = '#22201c'; x.textAlign = 'left'; x.font = '700 34px Fredoka, sans-serif'; x.fillText('hoki', lx + 6, 1274);
    return c;
  }
  const slug = a => 'carnet-' + a.nombre.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  function hoja(img) { const { jsPDF } = window.jspdf; const pdf = new jsPDF({ unit: 'mm', format: 'a4' }); const w = 70, h = w * 1300 / 900;
    pdf.setFontSize(10); pdf.text('Recortá por la línea punteada. Tamaño: 7 × 10 cm.', 105, 14, { align: 'center' });
    pdf.setLineDashPattern([2, 2], 0); pdf.setDrawColor(150);
    [[25, 22], [115, 22], [25, 130], [115, 130]].forEach(([px, py]) => { pdf.addImage(img, 'PNG', px, py, w, h); pdf.rect(px - 2, py - 2, w + 4, h + 4); });
    return pdf; }
  async function bajar(a, tipo) {
    const c = await carnetCanvas(a), link = document.createElement('a');
    if (tipo === 'png') { link.href = c.toDataURL('image/png'); link.download = slug(a) + '.png'; }
    else { link.href = URL.createObjectURL(hoja(c.toDataURL('image/png')).output('blob')); link.download = slug(a) + '.pdf'; }
    link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  }
  async function imprimir(a) {
    const c = await carnetCanvas(a); const url = URL.createObjectURL(hoja(c.toDataURL('image/png')).output('blob'));
    const w = window.open(url, '_blank'); if (!w) { const l = document.createElement('a'); l.href = url; l.download = slug(a) + '.pdf'; l.click(); toast('Se descargó el PDF: abrilo e imprimilo'); }
  }

  // =========================== KIOSCO ===========================
  function renderK() {
    $('nPend').textContent = S.pend.length ? S.pend.length + ' pendiente' + (S.pend.length > 1 ? 's' : '') : '';
    $('pend').innerHTML = S.pend.length ? S.pend.map(m => `<li><span class="dot p">+</span><div><b>${esc(m.alumnoNombre || 'Alumno')}</b><div class="mute">${hora(m.ts)} · ${$$(m.monto)}</div></div><span class="amt row" style="gap:6px"><button class="ok sm" data-ok="${m.id}">Confirmar</button><button class="no sm" data-no="${m.id}">Rechazar</button></span></li>`).join('') : '<li class="mute">No hay cargas esperando.</li>';
    const vh = S.hoy.filter(m => m.tipo === 'compra' && m.estado === 'ok' && m.ts >= hoy0());
    $('vtaHoy').textContent = $$(vh.reduce((s, m) => s + m.monto, 0));
    $('movsK').innerHTML = vh.length ? vh.slice(0, 40).map(m => movLi(m, 1)).join('') : '<li class="mute">Sin ventas con crédito hoy.</li>';
    const prods = S.cfg?.productos || [];
    $('prods').innerHTML = prods.map((p, i) => `<button class="prod" data-p="${i}"><b>${esc(p.n)}</b><span>${$$(p.p)}</span></button>`).join('') || '<p class="mute">Cargá productos en "Productos y datos del kiosco".</p>';
    if (!editProds && document.activeElement?.id !== 'kNom' && document.activeElement?.id !== 'kAlias') { $('kNom').value = S.cfg?.nombre || ''; $('kAlias').value = S.cfg?.alias || ''; }
    $('prodEd').innerHTML = (editProds || prods).map((p, i) => `<li><b>${esc(p.n)}</b><span class="amt">${$$(p.p)}</span><button class="no sm" data-del="${i}">Quitar</button></li>`).join('');
    const me = (S.user.email || '').toLowerCase();
    $('admins').innerHTML = (S.cfg?.admins || []).map(e => `<li><b>${esc(e)}</b>${e === me ? '<span class="mute amt">vos</span>' : `<button class="no sm amt" data-adm="${esc(e)}">Quitar</button>`}</li>`).join('');
    renderVenta();
  }
  function renderVenta() {
    const a = S.cur; $('venta').classList.toggle('hide', !a); if (!a) return;
    const sl = saldoDe(S.curMovs), gh = gastoHoyDe(S.curMovs), tot = cart.reduce((s, i) => s + i.p * i.q, 0);
    $('vNom').textContent = a.nombre; $('vCur').textContent = a.curso || ''; $('vSaldo').textContent = $$(sl);
    $('vHoy').textContent = 'Hoy gastó ' + $$(gh); $('vLim').textContent = a.limite ? 'Tope ' + $$(a.limite) : 'Sin tope diario';
    $('vBar').style.width = a.limite ? Math.min(100, gh / a.limite * 100) + '%' : '0%';
    $('cart').innerHTML = cart.map((i, k) => `<li><b>${i.q}× ${esc(i.n)}</b><span class="amt">${$$(i.p * i.q)}</span><button class="sm" data-rm="${k}" aria-label="Sacar uno">−</button></li>`).join('');
    $('cTot').textContent = $$(tot); $('btnCobrar').disabled = !tot;
  }
  async function abrir(id, cod) {
    stopScan(); msg('scanMsg', 'Buscando…', 1);
    try {
      const s = await getDoc(doc(db, 'alumnos', id));
      if (!s.exists()) return msg('scanMsg', 'No encontramos ese carnet (puede haber sido eliminado).');
      const a = { id: s.id, ...s.data() };
      if (cod && cod !== a.codigo) return msg('scanMsg', 'Este QR ya no es válido: la familia generó uno nuevo.');
      stop('cur'); S.cur = a; S.curMovs = []; cart = []; msg('scanMsg', ''); msg('ventaMsg', '');
      unsub.cur = onSnapshot(query(collection(db, 'movs'), where('alumno', '==', a.id)), q => { S.curMovs = q.docs.map(d => ({ id: d.id, ...d.data() })); renderVenta(); });
      renderVenta(); $('venta').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) { msg('scanMsg', errTxt(err)); }
  }
  function leerQR(txt) { const [k, id, cod] = String(txt).split('|'); if (k !== 'KQ1' || !id) return msg('scanMsg', 'Ese QR no es un carnet de Hoki.'); abrir(id, cod); }
  $('btnCod').onclick = async () => { const c = $('codIn').value.trim().toUpperCase(); if (c.length !== 6) return msg('scanMsg', 'El código tiene 6 letras o números.');
    try { const r = await getDocs(query(collection(db, 'alumnos'), where('codigo', '==', c))); if (r.empty) return msg('scanMsg', 'No hay ningún carnet con ese código.'); $('codIn').value = ''; abrir(r.docs[0].id, c); } catch (err) { msg('scanMsg', errTxt(err)); } };
  $('codIn').onkeydown = e => { if (e.key === 'Enter') $('btnCod').click(); };
  $('btnScan').onclick = async () => {
    msg('scanMsg', ''); $('reader').classList.remove('hide'); $('btnStop').classList.remove('hide'); $('btnScan').classList.add('hide');
    try { scanner = scanner || new Html5Qrcode('reader');
      await scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 240, height: 240 } }, t => { navigator.vibrate?.(80); leerQR(t); }, () => {}); }
    catch (err) { stopScan(); msg('scanMsg', 'No se pudo abrir la cámara. Dale permiso al navegador o usá "Desde una foto".'); } };
  function stopScan() { if (scanner?.isScanning) scanner.stop().catch(() => {}); $('reader').classList.add('hide'); $('btnStop').classList.add('hide'); $('btnScan').classList.remove('hide'); }
  $('btnStop').onclick = stopScan;
  $('scanFile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; stopScan();
    try { const t = await new Html5Qrcode('reader-file').scanFile(f, false); leerQR(t); } catch { msg('scanMsg', 'No se pudo leer el QR de esa foto. Probá más cerca o escribí el código.'); } };
  $('prods').onclick = e => { const b = e.target.closest('[data-p]'); if (!b) return; const p = S.cfg.productos[+b.dataset.p]; const it = cart.find(i => i.n === p.n); it ? it.q++ : cart.push({ n: p.n, p: p.p, q: 1 }); renderVenta(); };
  $('cart').onclick = e => { const b = e.target.closest('[data-rm]'); if (!b) return; const i = cart[+b.dataset.rm]; if (--i.q <= 0) cart.splice(+b.dataset.rm, 1); renderVenta(); };
  $('btnVaciar').onclick = () => { cart = []; renderVenta(); };
  $('btnCerrar').onclick = () => { stop('cur'); S.cur = null; cart = []; renderVenta(); scrollTo({ top: 0, behavior: 'smooth' }); };
  $('btnCobrar').onclick = async () => { const a = S.cur; if (!a) return; const tot = cart.reduce((s, i) => s + i.p * i.q, 0), sl = saldoDe(S.curMovs), gh = gastoHoyDe(S.curMovs);
    if (tot > sl) return msg('ventaMsg', `Saldo insuficiente: tiene ${$$(sl)}.`);
    if (a.limite && gh + tot > a.limite) return msg('ventaMsg', `Supera el tope diario que puso la familia (${$$(a.limite)}). Le quedan ${$$(Math.max(0, a.limite - gh))} hoy.`);
    $('btnCobrar').disabled = true;
    try { await addDoc(collection(db, 'movs'), { alumno: a.id, alumnoNombre: a.nombre, padre: a.padre, tipo: 'compra', estado: 'ok', monto: tot, items: cart.map(i => ({ ...i })), ts: Date.now(), por: S.user.uid });
      cart = []; msg('ventaMsg', `Cobrado ${$$(tot)}. La familia ya lo ve en su app.`, 1); renderVenta(); } catch (err) { msg('ventaMsg', errTxt(err)); $('btnCobrar').disabled = false; } };
  $('btnEf').onclick = async () => { const a = S.cur, m = Math.round(+$('efMonto').value); if (!a || !(m >= 100)) return toast('Monto mínimo $100');
    try { await addDoc(collection(db, 'movs'), { alumno: a.id, alumnoNombre: a.nombre, padre: a.padre, tipo: 'carga', estado: 'ok', monto: m, ts: Date.now(), items: [], por: S.user.uid }); $('efMonto').value = ''; toast('Acreditado ' + $$(m)); } catch (err) { toast(errTxt(err)); } };
  $('pend').onclick = async e => { const ok = e.target.closest('[data-ok]'), no = e.target.closest('[data-no]'); const id = ok?.dataset.ok || no?.dataset.no; if (!id) return; e.target.disabled = true;
    try { await updateDoc(doc(db, 'movs', id), { estado: ok ? 'ok' : 'rechazada', confirmo: S.user.uid, confirmado: Date.now() }); toast(ok ? 'Carga confirmada' : 'Carga rechazada'); } catch (err) { toast(errTxt(err)); } };
  $('btnPAdd').onclick = () => { const n = $('pN').value.trim(), p = Math.round(+$('pP').value); if (!n || !(p > 0)) return toast('Poné nombre y precio');
    editProds = [...(editProds || S.cfg.productos || []), { n, p }]; $('pN').value = ''; $('pP').value = ''; renderK(); };
  $('prodEd').onclick = e => { const b = e.target.closest('[data-del]'); if (!b) return; editProds = [...(editProds || S.cfg.productos || [])]; editProds.splice(+b.dataset.del, 1); renderK(); };
  $('btnCfg').onclick = async () => { try { await updateDoc(doc(db, 'config', 'kiosco'), { nombre: $('kNom').value.trim() || 'Kiosco escolar', alias: $('kAlias').value.trim(), productos: editProds || S.cfg.productos || [] }); editProds = null; toast('Kiosco actualizado'); } catch (err) { toast(errTxt(err)); } };
  $('btnAdm').onclick = async () => { const em = $('admIn').value.trim().toLowerCase(); if (!/^\S+@\S+\.\S+$/.test(em)) return toast('Email no válido');
    const list = S.cfg.admins || []; if (list.includes(em)) return toast('Ya está');
    try { await updateDoc(doc(db, 'config', 'kiosco'), { admins: [...list, em] }); $('admIn').value = ''; toast('Sumado: ' + em); } catch (err) { toast(errTxt(err)); } };
  $('admins').onclick = async e => { const b = e.target.closest('[data-adm]'); if (!b) return;
    try { await updateDoc(doc(db, 'config', 'kiosco'), { admins: (S.cfg.admins || []).filter(x => x !== b.dataset.adm) }); toast('Quitado'); } catch (err) { toast(errTxt(err)); } };
}
