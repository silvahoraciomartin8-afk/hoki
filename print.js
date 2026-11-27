// Hoki · carnet para imprimir (PNG y hoja A4 en PDF)
function rr(x, a, b, w, h, r) { x.beginPath(); x.roundRect ? x.roundRect(a, b, w, h, r) : x.rect(a, b, w, h); }
async function carnetCanvas(a, kname) {
  try { await Promise.all([document.fonts.load('700 60px Fredoka'), document.fonts.load('800 30px Nunito')]); } catch { }
  const W = 900, H = 1300, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  x.fillStyle = '#14c8a8'; rr(x, 0, 0, W, H, 60); x.fill();
  x.fillStyle = '#22201c'; x.textAlign = 'center';
  x.font = '800 32px Nunito, sans-serif'; x.fillText(kname || 'Kiosco escolar', W / 2, 90);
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
export async function bajar(a, kname, tipo) {
  const c = await carnetCanvas(a, kname), link = document.createElement('a');
  if (tipo === 'png') { link.href = c.toDataURL('image/png'); link.download = slug(a) + '.png'; }
  else { link.href = URL.createObjectURL(hoja(c.toDataURL('image/png')).output('blob')); link.download = slug(a) + '.pdf'; }
  link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 4000);
}
export async function imprimir(a, kname, toast) {
  const c = await carnetCanvas(a, kname); const url = URL.createObjectURL(hoja(c.toDataURL('image/png')).output('blob'));
  const w = window.open(url, '_blank'); if (!w) { const l = document.createElement('a'); l.href = url; l.download = slug(a) + '.pdf'; l.click(); toast('Se descargó el PDF: abrilo e imprimilo'); }
}

