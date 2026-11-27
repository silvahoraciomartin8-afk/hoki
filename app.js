// Hoki · plataforma de kioscos escolares — lógica de la app (Firebase Auth + Firestore)
import { firebaseConfig } from './firebase-config.js';
import { bajar, imprimir } from './print.js';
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
const diaKey = (t = Date.now()) => { const d = new Date(t); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
const mesKey = (t = Date.now()) => { const d = new Date(t); return d.getFullYear() * 100 + d.getMonth() + 1; };
const mesNombre = m => new Date(Math.floor(m / 100), m % 100 - 1, 1).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' });
const mesPrev = (m = mesKey()) => m % 100 === 1 ? (Math.floor(m / 100) - 1) * 100 + 12 : m - 1;
const fechaCorta = t => new Date(t).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
const pctFmt = p => (Math.round(p * 10) / 10).toLocaleString('es-AR') + '%';
const hora = t => { const d = new Date(t); return (t >= hoy0() ? 'Hoy ' : d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }) + ' ') + d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }); };
const DEF_PRODS = [{ n: 'Alfajor', p: 900 }, { n: 'Agua 500 ml', p: 800 }, { n: 'Jugo', p: 1000 }, { n: 'Galletitas', p: 700 }, { n: 'Fruta', p: 500 }, { n: 'Sándwich', p: 1800 }, { n: 'Barra de cereal', p: 600 }, { n: 'Chocolatada', p: 1100 }];
const okEmail = e => /^\S+@\S+\.\S+$/.test(e);

function toast(t) { const e = $('toast'); e.textContent = t; e.classList.remove('hide'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.add('hide'), 2800); }
function msg(id, t, ok) { $(id).innerHTML = t ? `<div class="msg ${ok ? 'okm' : 'err'}">${esc(t)}</div>` : ''; }
const errTxt = e => ({ 'auth/invalid-credential': 'Email o contraseña incorrectos.', 'auth/wrong-password': 'Contraseña incorrecta.', 'auth/user-not-found': 'No hay una cuenta con ese email.',
  'auth/email-already-in-use': 'Ya existe una cuenta con ese email. Probá "Entrar".', 'auth/weak-password': 'La contraseña tiene que tener al menos 6 caracteres.',
  'auth/invalid-email': 'El email no es válido.', 'auth/too-many-requests': 'Demasiados intentos. Esperá unos minutos.',
  'auth/unauthorized-domain': 'Este dominio no está autorizado en Firebase (ver LEEME.md, paso 6).', 'auth/api-key-not-valid.-please-pass-a-valid-api-key.': 'La clave de Firebase no es válida: revisá apiKey en firebase-config.js.',
  'permission-denied': 'No tenés permiso para hacer esto.' }[e?.code] || 'Error: ' + (e?.message || e));

// ---------- estado ----------
let S = {};
const reset = user => { S = { mesK: [], prevK: [], liqK: [], liqMes: [], allMes: [], pMes: mesKey(), user, plat: null, platLoaded: false, isOwner: false, kioscos: [], hijos: [], movsPadre: [], kid: null, pend: [], hoy: [], cur: null, curMovs: [], allHoy: [], allPend: [] }; };
reset(null);
let sel = null, cart = [], editProds = null, ajFor = null, unsub = {}, scanner = null;
const stop = k => { if (unsub[k]) { unsub[k](); delete unsub[k]; } };
const stopAll = () => Object.keys(unsub).forEach(stop);
const myEmail = () => (S.user?.email || '').toLowerCase();
const kioscoDe = id => S.kioscos.find(k => k.id === id);
const misKioscos = () => S.isOwner ? S.kioscos : (S.user?.emailVerified ? S.kioscos.filter(k => (k.staff || []).includes(myEmail())) : []);
const kActual = () => kioscoDe(S.kid);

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
  for (const x of ['noconfig', 'login', 'setup', 'familia', 'kiosco', 'plataforma']) $('v-' + x).classList.toggle('hide', x !== v);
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
  document.addEventListener('click', e => { if (e.target.id === 'btnReenviar' && auth.currentUser) sendEmailVerification(auth.currentUser).then(() => toast('Email enviado')).catch(() => toast('Probá en unos minutos')); });

  onAuthStateChanged(auth, user => {
    stopAll(); reset(user); sel = null; cart = []; editProds = null;
    $('btnSalir').classList.toggle('hide', !user);
    if (!user) { $('nav').classList.add('hide'); $('kname').textContent = ''; $('status').textContent = ''; $('verifyBar').classList.add('hide'); return show('login'); }
    $('status').textContent = 'Cargando…';
    const verifyNeeded = !user.emailVerified && user.providerData.some(p => p.providerId === 'password');
    $('verifyBar').classList.toggle('hide', !verifyNeeded);
    if (verifyNeeded) $('verifyBar').innerHTML = 'Revisá tu email para verificar la cuenta. <button class="sm" id="btnReenviar">Reenviar</button>';

    unsub.plat = onSnapshot(doc(db, 'plataforma', 'config'), s => {
      S.platLoaded = true; S.plat = s.exists() ? s.data() : null;
      const own = !!(S.plat && user.emailVerified && (S.plat.owners || []).includes(myEmail()));
      if (own !== S.isOwner) { S.isOwner = own; own ? subOwner() : (stop('allHoy'), stop('allPend')); }
      $('status').textContent = ''; pickKiosco(); route();
    }, e => { $('status').textContent = errTxt(e); });
    unsub.kioscos = onSnapshot(collection(db, 'kioscos'), s => {
      S.kioscos = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.escuela || '').localeCompare(b.escuela || '')); pickKiosco(); route(); });
    unsub.hijos = onSnapshot(query(collection(db, 'alumnos'), where('padre', '==', user.uid)), s => {
      S.hijos = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.creado - b.creado); route(); });
    unsub.movsPadre = onSnapshot(query(collection(db, 'movs'), where('padre', '==', user.uid)), s => {
      S.movsPadre = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.ts - a.ts); route(); });
  });

  // ----- kiosco elegido (personal) -----
  function pickKiosco() {
    const ks = misKioscos();
    if (!ks.find(k => k.id === S.kid)) {
      let saved = null; try { saved = localStorage.getItem('hoki-kid'); } catch { }
      setKiosco(ks.find(k => k.id === saved)?.id || ks[0]?.id || null);
    }
    $('kSelBox').classList.toggle('hide', ks.length < 2);
    $('kSel').innerHTML = ks.map(k => `<option value="${k.id}"${k.id === S.kid ? ' selected' : ''}>${esc(k.nombre)} · ${esc(k.escuela || '')}</option>`).join('');
  }
  function setKiosco(id) {
    if (id === S.kid) return;
    S.kid = id; S.pend = []; S.hoy = []; stop('pend'); stop('hoy'); cerrarVenta(); editProds = null;
    try { id && localStorage.setItem('hoki-kid', id); } catch { }
    if (!id) return;
    unsub.pend = onSnapshot(query(collection(db, 'movs'), where('kiosco', '==', id), where('estado', '==', 'pendiente')), s => {
      S.pend = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.ts - b.ts); route(); }, e => console.warn(e));
    stop('mesK'); stop('prevK'); stop('liqK'); S.mesK = []; S.prevK = []; S.liqK = [];
    unsub.prevK = onSnapshot(query(collection(db, 'movs'), where('kiosco', '==', id), where('mes', '==', mesPrev())), s => {
      S.prevK = s.docs.map(d => d.data()); route(); }, e => console.warn(e));
    unsub.liqK = onSnapshot(query(collection(db, 'liquidaciones'), where('kiosco', '==', id)), s => {
      S.liqK = s.docs.map(d => ({ id: d.id, ...d.data() })); route(); }, e => console.warn(e));
    unsub.mesK = onSnapshot(query(collection(db, 'movs'), where('kiosco', '==', id), where('mes', '==', mesKey())), s => {
      S.mesK = s.docs.map(d => d.data()); route(); }, e => console.warn(e));
    unsub.hoy = onSnapshot(query(collection(db, 'movs'), where('kiosco', '==', id), where('dia', '==', diaKey())), s => {
      S.hoy = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.ts - a.ts); route(); }, e => console.warn(e));
  }
  $('kSel').onchange = e => { setKiosco(e.target.value); route(); };

  function subOwner() {
    unsub.allHoy = onSnapshot(query(collection(db, 'movs'), where('dia', '==', diaKey())), s => { S.allHoy = s.docs.map(d => d.data()); route(); });
    subMes();
    unsub.allPend = onSnapshot(query(collection(db, 'movs'), where('estado', '==', 'pendiente')), s => { S.allPend = s.docs.map(d => d.data()); route(); });
  }

  function subMes() { stop('allMes'); stop('liqMes'); S.allMes = []; S.liqMes = [];
    unsub.liqMes = onSnapshot(query(collection(db, 'liquidaciones'), where('mes', '==', S.pMes)), s => { S.liqMes = s.docs.map(d => ({ id: d.id, ...d.data() })); route(); });
    unsub.allMes = onSnapshot(query(collection(db, 'movs'), where('mes', '==', S.pMes)), s => { S.allMes = s.docs.map(d => d.data()); route(); }); }
  const comisionDe = k => (k && typeof k.comision === 'number') ? k.comision : (S.plat?.comision || 0);
  const ventasDe = (list, kid) => list.filter(m => (!kid || m.kiosco === kid) && m.tipo === 'compra' && m.estado === 'ok').reduce((s, m) => s + m.monto, 0);

  // ----- primer uso -----
  $('fSetup').onsubmit = async e => { e.preventDefault(); const u = S.user;
    if (!u.emailVerified) return msg('setupMsg', 'Para ser dueño de la plataforma entrá con Google, o verificá tu email primero.');
    try { await setDoc(doc(db, 'plataforma', 'config'), { owners: [myEmail()], creado: Date.now() }); location.hash = 'plataforma'; toast('¡Listo! Ahora das de alta los kioscos'); }
    catch (err) { msg('setupMsg', errTxt(err)); } };

  // ----- navegación -----
  addEventListener('hashchange', route);
  function route() {
    if (!S.user || !S.platLoaded) return;
    if (!S.plat) { $('nav').classList.add('hide'); return show('setup'); }
    const staff = misKioscos().length > 0;
    $('navK').classList.toggle('hide', !staff); $('navP').classList.toggle('hide', !S.isOwner);
    $('nav').classList.toggle('hide', !staff && !S.isOwner);
    let v = location.hash.slice(1);
    if (v === 'kiosco' && !staff) v = 'familia'; if (v === 'plataforma' && !S.isOwner) v = 'familia'; if (!['kiosco', 'plataforma'].includes(v)) v = 'familia';
    $('kname').textContent = v === 'kiosco' && kActual() ? '· ' + kActual().nombre : '';
    show(v); v === 'kiosco' ? renderK() : v === 'plataforma' ? renderP() : renderFam();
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
    const activos = S.kioscos.filter(k => k.activo !== false);
    const cur = $('aKio').value;
    $('aKio').innerHTML = activos.length ? '<option value="">Elegí la escuela…</option>' + activos.map(k => `<option value="${k.id}"${k.id === cur ? ' selected' : ''}>${esc(k.escuela || k.nombre)}${k.ciudad ? ' — ' + esc(k.ciudad) : ''} (${esc(k.nombre)})</option>`).join('') : '<option value="">Todavía no hay kioscos adheridos</option>';
    $('famEmpty').classList.toggle('hide', !!hs.length); if (!hs.length) $('altaBox').open = true;
    for (const id of ['cargaBox', 'ajBox']) $(id).classList.toggle('hide', !sel);
    $('chips').innerHTML = hs.length > 1 ? hs.map(h => `<button class="chip" data-h="${h.id}" aria-pressed="${h.id === sel}">${esc(h.nombre.split(' ')[0])}</button>`).join('') : '';
    const a = hijo();
    if (!a) { $('carnet').innerHTML = ''; $('movsFam').innerHTML = ''; return; }
    const k = kioscoDe(a.kiosco);
    const ms = movsDe(S.movsPadre, a.id), sl = saldoDe(ms), gh = gastoHoyDe(ms);
    const q = qrcode(0, 'M'); q.addData('KQ1|' + a.id + '|' + a.codigo); q.make();
    $('carnet').innerHTML = `<div class="carnet"><div><div style="font-weight:600;font-size:13px;color:#9fb0ac;letter-spacing:.02em">${esc(k ? k.nombre + ' · ' + (k.escuela || '') : 'Kiosco')}</div><h2 style="margin:4px 0 2px">${esc(a.nombre)}</h2><div style="font-weight:600;color:#c3d1cd">${esc(a.curso || '')}</div>
      <div style="margin-top:16px;font-weight:600;font-size:13px;color:#9fb0ac">Saldo disponible</div><div class="saldo">${$$(sl)}</div>
      <div style="margin-top:12px;font-size:13px;font-weight:600;color:#9fb0ac">Código&nbsp; <span class="code">${esc(a.codigo)}</span></div>
      <div style="font-size:13.5px;margin-top:8px;color:#c3d1cd">${a.limite ? `Hoy gastó ${$$(gh)} de ${$$(a.limite)}` : `Hoy gastó ${$$(gh)} · sin tope diario`}</div>
      <div class="row" style="margin-top:12px;gap:8px"><button class="sm dark" data-edit><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" style="width:16px;height:16px"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>Editar</button><button class="sm white" data-print><svg class="ic" viewBox="0 0 24 24" aria-hidden="true" style="width:16px;height:16px"><path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z"/></svg>Imprimir</button><button class="sm white" data-pdf>PDF</button><button class="sm white" data-png>Imagen</button></div></div>
      <div class="qr" aria-label="Código QR para mostrar en el kiosco">${q.createSvgTag({ cellSize: 6, margin: 2, scalable: true })}</div></div>`;
    $('movsFam').innerHTML = ms.length ? ms.slice(0, 50).map(m => movLi(m)).join('') : '<li class="mute">Todavía no hay movimientos.</li>';
    const alias = k?.alias;
    $('pagoInfo').textContent = `Pagale al kiosco${k ? ' ' + k.nombre : ''} en efectivo${alias ? ' o por transferencia al alias ' + alias : ' o por transferencia'}. Cuando el kiosco confirme el pago, el crédito aparece en el saldo.`;
    if (ajFor !== a.id) { ajFor = a.id; $('ajNom').value = a.nombre || ''; $('ajCur').value = a.curso || ''; $('ajLim').value = a.limite || 0; delAsk(false); }
  }
  $('montos').innerHTML = [2000, 5000, 10000, 20000].map(m => `<button data-m="${m}">${$$(m)}</button>`).join('');
  $('montos').onclick = e => { const m = e.target.closest('[data-m]'); if (m) $('montoOtro').value = m.dataset.m; };
  $('chips').onclick = e => { const b = e.target.closest('[data-h]'); if (b) { sel = b.dataset.h; route(); } };
  $('fAlta').onsubmit = async e => { e.preventDefault(); const nombre = $('aNom').value.trim(), kiosco = $('aKio').value;
    if (!kiosco) return toast('Elegí la escuela'); if (!nombre) return;
    try { const r = await addDoc(collection(db, 'alumnos'), { nombre, curso: $('aCur').value.trim(), limite: +$('aLim').value || 0, padre: S.user.uid, kiosco, codigo: genCode(), creado: Date.now() });
      sel = r.id; $('fAlta').reset(); $('altaBox').open = false; toast('Carnet creado'); } catch (err) { toast(errTxt(err)); } };
  $('btnCarga').onclick = async () => { const a = hijo(), m = Math.round(+$('montoOtro').value);
    if (!a || !(m >= 100)) return msg('cargaMsg', 'Elegí un monto de al menos $100.');
    $('btnCarga').disabled = true;
    try { await addDoc(collection(db, 'movs'), { alumno: a.id, alumnoNombre: a.nombre, padre: S.user.uid, kiosco: a.kiosco, tipo: 'carga', estado: 'pendiente', monto: m, ts: Date.now(), dia: diaKey(), mes: mesKey(), items: [], por: S.user.uid });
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
  $('carnet').onclick = e => { const a = hijo(); if (!a) return; const kn = kioscoDe(a.kiosco)?.nombre;
    if (e.target.closest('[data-pdf]')) return bajar(a, kn, 'pdf'); if (e.target.closest('[data-png]')) return bajar(a, kn, 'png'); if (e.target.closest('[data-print]')) return imprimir(a, kn, toast);
    if (e.target.closest('[data-edit]')) { const d = $('ajBox'); d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'center' }); } };

  // =========================== KIOSCO ===========================
  function renderK() {
    const k = kActual(); if (!k) return;
    $('nPend').textContent = S.pend.length ? S.pend.length + ' pendiente' + (S.pend.length > 1 ? 's' : '') : '';
    $('pend').innerHTML = S.pend.length ? S.pend.map(m => `<li><span class="dot p">+</span><div><b>${esc(m.alumnoNombre || 'Alumno')}</b><div class="mute">${hora(m.ts)} · ${$$(m.monto)}</div></div><span class="amt row" style="gap:6px"><button class="ok sm" data-ok="${m.id}">Confirmar</button><button class="no sm" data-no="${m.id}">Rechazar</button></span></li>`).join('') : '<li class="mute">No hay cargas esperando.</li>';
    const vh = S.hoy.filter(m => m.tipo === 'compra' && m.estado === 'ok');
    $('vtaHoy').textContent = $$(vh.reduce((s, m) => s + m.monto, 0));
    $('movsK').innerHTML = vh.length ? vh.slice(0, 40).map(m => movLi(m, 1)).join('') : '<li class="mute">Sin ventas con crédito hoy.</li>';
    const pc = comisionDe(k), vm = ventasDe(S.mesK);
    $('comPct').textContent = pctFmt(pc);
    $('comTxt').textContent = pc ? `Hoki cobra el ${pctFmt(pc)} de las ventas con crédito. Resumen de ${mesNombre(mesKey())}.` : `Este kiosco no tiene comisión. Resumen de ${mesNombre(mesKey())}.`;
    $('comVta').textContent = $$(vm); $('comMonto').textContent = $$(vm * pc / 100);
    const pm = mesPrev(), liq = S.liqK.find(l => l.mes === pm), aPagar = liq?.monto ?? Math.round(ventasDe(S.prevK) * pc / 100), alias = S.plat?.alias;
    const prox = new Date(); prox.setDate(1); prox.setMonth(prox.getMonth() + 1);
    const info = `<div class="pagar"><div class="row"><b>Próximo pago</b><span class="pill pen" style="margin-left:auto">Mes en curso</span></div>
      <span class="mute">La comisión de ${esc(mesNombre(mesKey()))} (${$$(vm * pc / 100)} hasta hoy) se paga a partir del ${prox.toLocaleDateString('es-AR', { day: 'numeric', month: 'long' })}${alias ? ', por transferencia a:' : '.'}</span>
      ${alias ? `<div class="row"><span class="alias">${esc(alias)}</span><button class="sm" data-copy="${esc(alias)}">Copiar</button></div>` : ''}</div>`;
    $('comPagar').innerHTML = (!aPagar && !liq ? '' : liq?.estado === 'pagado'
      ? `<div class="pagar ok"><div class="row"><b>Comisión de ${esc(mesNombre(pm))}</b><span class="pill ok" style="margin-left:auto">Pagada ✓</span></div><span class="mute">${$$(liq.monto)} · recibida el ${fechaCorta(liq.pagadoTs)}. ¡Gracias!</span></div>`
      : `<div class="pagar pen"><div class="row"><b>A pagar: comisión de ${esc(mesNombre(pm))}</b><span class="pill ${liq?.estado === 'informado' ? 'inf' : 'pen'}" style="margin-left:auto">${liq?.estado === 'informado' ? 'Aviso enviado' : 'Pendiente'}</span></div>
        <div class="total">${$$(aPagar)}</div>
        <div class="mute">${alias ? 'Transferí a este alias y avisá con el botón:' : 'Coordiná el pago con Hoki y avisá con el botón cuando lo hagas.'}</div>
        ${alias ? `<div class="row"><span class="alias">${esc(alias)}</span><button class="sm" data-copy="${esc(alias)}">Copiar</button></div>` : ''}
        ${liq?.estado === 'informado' ? `<span class="mute">Avisaste el ${fechaCorta(liq.informadoTs)}. Hoki lo va a confirmar.</span>` : `<button class="pri" data-informar="${pm}" data-monto="${aPagar}">Ya transferí</button>`}</div>`) + (pc ? info : '');
    const prods = k.productos || [];
    $('prods').innerHTML = prods.map((p, i) => `<button class="prod" data-p="${i}"><b>${esc(p.n)}</b><span>${$$(p.p)}</span></button>`).join('') || '<p class="mute">Cargá productos en "Productos y datos del kiosco".</p>';
    if (!editProds && !['kNom', 'kAlias'].includes(document.activeElement?.id)) { $('kNom').value = k.nombre || ''; $('kAlias').value = k.alias || ''; }
    $('prodEd').innerHTML = (editProds || prods).map((p, i) => `<li><b>${esc(p.n)}</b><span class="amt">${$$(p.p)}</span><button class="no sm" data-del="${i}">Quitar</button></li>`).join('');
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
  function cerrarVenta() { stop('cur'); S.cur = null; S.curMovs = []; cart = []; if ($('venta')) renderVenta(); }
  async function abrir(id, cod) {
    stopScan(); msg('scanMsg', 'Buscando…', 1);
    try {
      const s = await getDoc(doc(db, 'alumnos', id));
      if (!s.exists()) return msg('scanMsg', 'No encontramos ese carnet, o es de otro kiosco.');
      const a = { id: s.id, ...s.data() };
      if (a.kiosco !== S.kid) return msg('scanMsg', `Este carnet es de otro kiosco (${kioscoDe(a.kiosco)?.nombre || 'otra escuela'}).`);
      if (cod && cod !== a.codigo) return msg('scanMsg', 'Este QR ya no es válido: la familia generó uno nuevo.');
      cerrarVenta(); S.cur = a; msg('scanMsg', ''); msg('ventaMsg', '');
      unsub.cur = onSnapshot(query(collection(db, 'movs'), where('kiosco', '==', S.kid), where('alumno', '==', a.id)), q => { S.curMovs = q.docs.map(d => ({ id: d.id, ...d.data() })); renderVenta(); });
      renderVenta(); $('venta').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) { msg('scanMsg', err?.code === 'permission-denied' ? 'Este carnet es de otro kiosco.' : errTxt(err)); }
  }
  function leerQR(txt) { const [k, id, cod] = String(txt).split('|'); if (k !== 'KQ1' || !id) return msg('scanMsg', 'Ese QR no es un carnet de Hoki.'); abrir(id, cod); }
  $('btnCod').onclick = async () => { const c = $('codIn').value.trim().toUpperCase(); if (c.length !== 6) return msg('scanMsg', 'El código tiene 6 letras o números.');
    try { const r = await getDocs(query(collection(db, 'alumnos'), where('kiosco', '==', S.kid), where('codigo', '==', c))); if (r.empty) return msg('scanMsg', 'No hay ningún carnet de este kiosco con ese código.'); $('codIn').value = ''; abrir(r.docs[0].id, c); } catch (err) { msg('scanMsg', errTxt(err)); } };
  $('codIn').onkeydown = e => { if (e.key === 'Enter') $('btnCod').click(); };
  $('btnScan').onclick = async () => {
    msg('scanMsg', ''); $('reader').classList.remove('hide'); $('btnStop').classList.remove('hide'); $('btnScan').classList.add('hide');
    try { scanner = scanner || new Html5Qrcode('reader');
      await scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 240, height: 240 } }, t => { navigator.vibrate?.(80); leerQR(t); }, () => {}); }
    catch { stopScan(); msg('scanMsg', 'No se pudo abrir la cámara. Dale permiso al navegador o usá "Desde una foto".'); } };
  function stopScan() { if (scanner?.isScanning) scanner.stop().catch(() => {}); $('reader').classList.add('hide'); $('btnStop').classList.add('hide'); $('btnScan').classList.remove('hide'); }
  $('btnStop').onclick = stopScan;
  $('scanFile').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; stopScan();
    try { const t = await new Html5Qrcode('reader-file').scanFile(f, false); leerQR(t); } catch { msg('scanMsg', 'No se pudo leer el QR de esa foto. Probá más cerca o escribí el código.'); } };
  $('prods').onclick = e => { const b = e.target.closest('[data-p]'); if (!b) return; const p = kActual().productos[+b.dataset.p]; const it = cart.find(i => i.n === p.n); it ? it.q++ : cart.push({ n: p.n, p: p.p, q: 1 }); renderVenta(); };
  $('cart').onclick = e => { const b = e.target.closest('[data-rm]'); if (!b) return; const i = cart[+b.dataset.rm]; if (--i.q <= 0) cart.splice(+b.dataset.rm, 1); renderVenta(); };
  $('btnVaciar').onclick = () => { cart = []; renderVenta(); };
  $('btnCerrar').onclick = () => { cerrarVenta(); scrollTo({ top: 0, behavior: 'smooth' }); };
  const nuevoMov = (a, extra) => addDoc(collection(db, 'movs'), { alumno: a.id, alumnoNombre: a.nombre, padre: a.padre, kiosco: a.kiosco, ts: Date.now(), dia: diaKey(), mes: mesKey(), por: S.user.uid, items: [], ...extra });
  $('btnCobrar').onclick = async () => { const a = S.cur; if (!a) return; const tot = cart.reduce((s, i) => s + i.p * i.q, 0), sl = saldoDe(S.curMovs), gh = gastoHoyDe(S.curMovs);
    if (tot > sl) return msg('ventaMsg', `Saldo insuficiente: tiene ${$$(sl)}.`);
    if (a.limite && gh + tot > a.limite) return msg('ventaMsg', `Supera el tope diario que puso la familia (${$$(a.limite)}). Le quedan ${$$(Math.max(0, a.limite - gh))} hoy.`);
    $('btnCobrar').disabled = true;
    try { await nuevoMov(a, { tipo: 'compra', estado: 'ok', monto: tot, items: cart.map(i => ({ ...i })) });
      cart = []; msg('ventaMsg', `Cobrado ${$$(tot)}. La familia ya lo ve en su app.`, 1); renderVenta(); } catch (err) { msg('ventaMsg', errTxt(err)); $('btnCobrar').disabled = false; } };
  $('btnEf').onclick = async () => { const a = S.cur, m = Math.round(+$('efMonto').value); if (!a || !(m >= 100)) return toast('Monto mínimo $100');
    try { await nuevoMov(a, { tipo: 'carga', estado: 'ok', monto: m }); $('efMonto').value = ''; toast('Acreditado ' + $$(m)); } catch (err) { toast(errTxt(err)); } };
  $('pend').onclick = async e => { const ok = e.target.closest('[data-ok]'), no = e.target.closest('[data-no]'); const id = ok?.dataset.ok || no?.dataset.no; if (!id) return; e.target.disabled = true;
    try { await updateDoc(doc(db, 'movs', id), { estado: ok ? 'ok' : 'rechazada', confirmo: S.user.uid, confirmado: Date.now() }); toast(ok ? 'Carga confirmada' : 'Carga rechazada'); } catch (err) { toast(errTxt(err)); } };
  $('comPagar').onclick = async e => {
    const c = e.target.closest('[data-copy]'); if (c) { try { await navigator.clipboard.writeText(c.dataset.copy); toast('Alias copiado'); } catch { toast(c.dataset.copy); } return; }
    const b = e.target.closest('[data-informar]'); if (!b) return; const k = kActual(), mes = +b.dataset.informar; b.disabled = true;
    try { await setDoc(doc(db, 'liquidaciones', k.id + '_' + mes), { kiosco: k.id, mes, monto: +b.dataset.monto, pct: comisionDe(k), estado: 'informado', informadoTs: Date.now(), informo: S.user.uid }); toast('Aviso enviado a Hoki'); }
    catch (err) { toast(errTxt(err)); b.disabled = false; } };
  $('btnPAdd').onclick = () => { const n = $('pN').value.trim(), p = Math.round(+$('pP').value); if (!n || !(p > 0)) return toast('Poné nombre y precio');
    editProds = [...(editProds || kActual().productos || []), { n, p }]; $('pN').value = ''; $('pP').value = ''; renderK(); };
  $('prodEd').onclick = e => { const b = e.target.closest('[data-del]'); if (!b) return; editProds = [...(editProds || kActual().productos || [])]; editProds.splice(+b.dataset.del, 1); renderK(); };
  $('btnCfg').onclick = async () => { const k = kActual(); if (!k) return;
    try { await updateDoc(doc(db, 'kioscos', k.id), { nombre: $('kNom').value.trim() || k.nombre, alias: $('kAlias').value.trim(), productos: editProds || k.productos || [] }); editProds = null; toast('Kiosco actualizado'); } catch (err) { toast(errTxt(err)); } };

  // =========================== PLATAFORMA (dueño) ===========================
  const liqDe = k => S.liqMes.find(l => l.kiosco === k.id);
  function estadoLiq(k) {
    const l = liqDe(k), cerrado = S.pMes < mesKey();
    if (l?.estado === 'pagado') return `<span class="pill ok">Cobrado ${fechaCorta(l.pagadoTs)}</span><button class="sm" data-despagar="${k.id}">Deshacer</button>`;
    const btn = `<button class="sm ok" data-pagado="${k.id}">Marcar cobrado</button>`;
    if (l?.estado === 'informado') return `<span class="pill inf">Avisó que pagó ${fechaCorta(l.informadoTs)}</span>${btn}`;
    return cerrado ? `<span class="pill pen">Pendiente</span>${btn}` : `<span class="pill pen">Mes en curso</span>`;
  }
  function renderP() {
    const ventas = id => S.allHoy.filter(m => m.kiosco === id && m.tipo === 'compra' && m.estado === 'ok').reduce((s, m) => s + m.monto, 0);
    const pend = id => S.allPend.filter(m => m.kiosco === id).length;
    $('pTot').textContent = $$(ventasDe(S.allHoy));
    const meses = [0, 1, 2, 3, 4, 5].map(i => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); return mesKey(d.getTime()); });
    $('pMes').innerHTML = meses.map(m => `<option value="${m}"${m === S.pMes ? ' selected' : ''}>${mesNombre(m)}</option>`).join('');
    const vmTot = ventasDe(S.allMes), comTot = S.kioscos.reduce((s, k) => s + ventasDe(S.allMes, k.id) * comisionDe(k) / 100, 0);
    $('pMesVta').textContent = $$(vmTot); $('pMesCom').textContent = $$(comTot);
    let cob = 0, inf = 0, pen = 0;
    for (const k of S.kioscos) { const l = S.liqMes.find(x => x.kiosco === k.id), m = l?.monto ?? ventasDe(S.allMes, k.id) * comisionDe(k) / 100;
      if (l?.estado === 'pagado') cob += m; else if (l?.estado === 'informado') inf += m; else pen += m; }
    $('pCobrado').textContent = $$(cob); $('pInformado').textContent = $$(inf); $('pPorCobrar').textContent = $$(pen);
    if (document.activeElement?.id !== 'ownAlias') $('ownAlias').value = S.plat?.alias || '';
    if (document.activeElement?.id !== 'defCom') $('defCom').value = S.plat?.comision ?? 0;
    $('nkCom').placeholder = 'Por defecto: ' + pctFmt(S.plat?.comision || 0);
    $('pList').innerHTML = S.kioscos.length ? S.kioscos.map(k => `<div class="card${k.activo === false ? ' off' : ''}">
      <div class="row"><div><h3>${esc(k.nombre)}</h3><div class="mute">${esc(k.escuela || '')}${k.ciudad ? ' · ' + esc(k.ciudad) : ''}${k.activo === false ? ' · <b>pausado</b>' : ''}</div></div>
      <div class="amt"><div class="total" style="font-size:22px">${$$(ventas(k.id))}</div><div class="mute">hoy${pend(k.id) ? ` · ${pend(k.id)} carga${pend(k.id) > 1 ? 's' : ''} pendiente${pend(k.id) > 1 ? 's' : ''}` : ''}</div></div></div>
      <div class="com"><span>Ventas ${esc(mesNombre(S.pMes))}: <b>${$$(ventasDe(S.allMes, k.id))}</b></span><span>Comisión: <b>${$$(liqDe(k)?.monto ?? ventasDe(S.allMes, k.id) * comisionDe(k) / 100)}</b></span>${estadoLiq(k)}
        <span class="row" style="gap:6px;margin-left:auto"><input type="number" min="0" max="50" step="0.1" id="cm-${k.id}" value="${typeof k.comision === 'number' ? k.comision : ''}" placeholder="${pctFmt(S.plat?.comision || 0)}" aria-label="Comisión en porcentaje">%<button class="sm" data-com="${k.id}">Guardar</button></span></div>
      <ul class="list">${(k.staff || []).map(e => `<li><span>${esc(e)}</span><button class="no sm amt" data-staff-del="${k.id}|${esc(e)}">Quitar</button></li>`).join('') || '<li class="mute">Sin personal asignado.</li>'}</ul>
      <div class="row"><input type="email" placeholder="Gmail de quien atiende" id="st-${k.id}" style="flex:1"><button class="sm" data-staff-add="${k.id}">Sumar</button></div>
      <div class="row" style="margin-top:10px"><button class="sm" data-ir="${k.id}">Abrir kiosco</button><button class="sm ${k.activo === false ? 'ok' : 'no'}" data-activo="${k.id}">${k.activo === false ? 'Reactivar' : 'Pausar'}</button></div></div>`).join('')
      : '<div class="card empty"><h3>Todavía no hay kioscos</h3><p class="mute">Dalo de alta con el formulario.</p></div>';
    $('owners').innerHTML = (S.plat?.owners || []).map(e => `<li><b>${esc(e)}</b>${e === myEmail() ? '<span class="mute amt">vos</span>' : `<button type="button" class="no sm amt" data-own="${esc(e)}">Quitar</button>`}</li>`).join('');
  }
  $('fKio').onsubmit = async e => { e.preventDefault(); const mail = $('nkMail').value.trim().toLowerCase();
    if (mail && !okEmail(mail)) return msg('kioMsg', 'El Gmail no es válido.');
    try { await addDoc(collection(db, 'kioscos'), { nombre: $('nkNom').value.trim(), escuela: $('nkEsc').value.trim(), ciudad: $('nkCiu').value.trim(), alias: '', productos: DEF_PRODS, staff: mail ? [mail] : [], activo: true, comision: $('nkCom').value.trim() === '' ? null : Math.round(+$('nkCom').value * 10) / 10, creado: Date.now() });
      $('fKio').reset(); msg('kioMsg', 'Kiosco creado. ' + (mail ? 'Pasale el link de Hoki a ' + mail + ': entrando con ese Gmail ya ve la pestaña Kiosco.' : 'Sumá el Gmail de quien lo atiende cuando lo tengas.'), 1); } catch (err) { msg('kioMsg', errTxt(err)); } };
  $('pList').onclick = async e => {
    const t = e.target.closest('button'); if (!t) return;
    try {
      if (t.dataset.staffAdd) { const id = t.dataset.staffAdd, k = kioscoDe(id), em = $('st-' + id).value.trim().toLowerCase();
        if (!okEmail(em)) return toast('Email no válido'); if ((k.staff || []).includes(em)) return toast('Ya está');
        await updateDoc(doc(db, 'kioscos', id), { staff: [...(k.staff || []), em] }); toast('Sumado: ' + em); }
      if (t.dataset.staffDel) { const [id, em] = t.dataset.staffDel.split('|'); const k = kioscoDe(id);
        await updateDoc(doc(db, 'kioscos', id), { staff: (k.staff || []).filter(x => x !== em) }); toast('Quitado'); }
      if (t.dataset.activo) { const k = kioscoDe(t.dataset.activo); await updateDoc(doc(db, 'kioscos', k.id), { activo: k.activo === false }); toast(k.activo === false ? 'Kiosco reactivado' : 'Kiosco pausado: las familias no lo ven para carnets nuevos'); }
      if (t.dataset.pagado) { const k = kioscoDe(t.dataset.pagado), l = liqDe(k), monto = l?.monto ?? Math.round(ventasDe(S.allMes, k.id) * comisionDe(k) / 100);
        await setDoc(doc(db, 'liquidaciones', k.id + '_' + S.pMes), { ...(l || {}), kiosco: k.id, mes: S.pMes, monto, pct: comisionDe(k), estado: 'pagado', pagadoTs: Date.now(), confirmo: S.user.uid }); toast('Comisión marcada como cobrada'); }
      if (t.dataset.despagar) { const k = kioscoDe(t.dataset.despagar), l = liqDe(k);
        await setDoc(doc(db, 'liquidaciones', k.id + '_' + S.pMes), { ...l, estado: l.informadoTs ? 'informado' : 'pendiente', pagadoTs: null }); toast('Vuelve a pendiente'); }
      if (t.dataset.com) { const v = $('cm-' + t.dataset.com).value.trim(); const n = v === '' ? null : Math.round(+v * 10) / 10;
        if (n !== null && !(n >= 0 && n <= 50)) return toast('La comisión va de 0 a 50%');
        await updateDoc(doc(db, 'kioscos', t.dataset.com), { comision: n }); toast(n === null ? 'Usa la comisión por defecto' : 'Comisión: ' + pctFmt(n)); }
      if (t.dataset.ir) { setKiosco(t.dataset.ir); pickKiosco(); location.hash = 'kiosco'; }
    } catch (err) { toast(errTxt(err)); }
  };
  $('pMes').onchange = e => { S.pMes = +e.target.value; subMes(); route(); };
  $('btnDefCom').onclick = async () => { const n = Math.round(+$('defCom').value * 10) / 10; if (!(n >= 0 && n <= 50)) return toast('La comisión va de 0 a 50%');
    try { await updateDoc(doc(db, 'plataforma', 'config'), { comision: n, alias: $('ownAlias').value.trim() }); toast('Guardado'); } catch (err) { toast(errTxt(err)); } };
  $('btnOwn').onclick = async () => { const em = $('ownIn').value.trim().toLowerCase(); if (!okEmail(em)) return toast('Email no válido');
    const list = S.plat.owners || []; if (list.includes(em)) return toast('Ya está');
    try { await updateDoc(doc(db, 'plataforma', 'config'), { owners: [...list, em] }); $('ownIn').value = ''; toast('Sumado: ' + em); } catch (err) { toast(errTxt(err)); } };
  $('owners').onclick = async e => { const b = e.target.closest('[data-own]'); if (!b) return;
    try { await updateDoc(doc(db, 'plataforma', 'config'), { owners: (S.plat.owners || []).filter(x => x !== b.dataset.own) }); toast('Quitado'); } catch (err) { toast(errTxt(err)); } };
}
