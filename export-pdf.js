/* สร้างรายงาน PDF (A4) สำหรับนำเสนอผู้บริหาร ในเบราว์เซอร์ ไม่ต้องใช้ไลบรารีภายนอก
   วาดแต่ละหน้าด้วย canvas เพื่อให้สระและวรรณยุกต์ไทยวางถูกตำแหน่ง แล้วรวมเป็น PDF */
(function () {
  const W = 595, H = 842, S = 2.8, L = 40, R = W - 40;
  const C = {navy:'#1b3f73', gold:'#c99a3c', red:'#b42318', cream:'#fff8ea', ink:'#1f2937', mute:'#5b6472', line:'#e6dcc6'};
  const MS = 'ม.ค. ก.พ. มี.ค. เม.ย. พ.ค. มิ.ย. ก.ค. ส.ค. ก.ย. ต.ค. พ.ย. ธ.ค.'.split(' ');
  const ML = 'มกราคม กุมภาพันธ์ มีนาคม เมษายน พฤษภาคม มิถุนายน กรกฎาคม สิงหาคม กันยายน ตุลาคม พฤศจิกายน ธันวาคม'.split(' ');
  const FF = 'Sarabun, "Noto Sans Thai", "IBM Plex Sans Thai", "Thonburi", "Tahoma", sans-serif';
  const thai = s => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s || ''); return m ? `${+m[3]} ${MS[m[2]-1]} ${+m[1]+543}` : '-'; };
  let fontReady;
  function fonts() {
    return fontReady = fontReady || new Promise(ok => {
      const l = document.createElement('link'); l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700&display=swap';
      l.onload = () => Promise.all([400,600,700].map(w => document.fonts.load(`${w} 20px Sarabun`, 'กขค abc 123'))).then(ok, ok);
      l.onerror = ok; document.head.appendChild(l); setTimeout(ok, 5000);
    });
  }
  const image = src => new Promise(ok => { if (!src) return ok(null); const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

  /* o = {file, title, unit, logo, filter, note, rows:[{name, amp, items:[[ป้าย, [สินค้า]]], date:'YYYY-MM-DD' วันหมดอายุ}]} */
  window.exportPdf = async function (o) {
    const [logo] = await Promise.all([image(o.logo), fonts()]);
    const count = {}; o.rows.forEach(r => count[r.amp] = (count[r.amp] || 0) + 1);
    const known = Object.entries(count).filter(a => a[0] !== '-').sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'th'));
    const rank = Object.fromEntries(known.map((a, i) => [a[0], i]));
    const rows = o.rows.slice().sort((a, b) => (rank[a.amp] ?? 99) - (rank[b.amp] ?? 99) || (a.date || '9').localeCompare(b.date || '9') || a.name.localeCompare(b.name, 'th'));
    const now = new Date(), today = `${now.getDate()} ${ML[now.getMonth()]} ${now.getFullYear() + 543}`;
    const day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const left = r => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(r.date || ''); return m ? Math.round((new Date(+m[1], m[2] - 1, +m[3]) - day0) / 864e5) : null; };
    const expired = o.rows.filter(r => left(r) !== null && left(r) < 0).length, near = o.rows.filter(r => left(r) !== null && left(r) >= 0 && left(r) < 365).length;
    const pages = []; let x;
    const text = (s, px, py, size, color, w = 400, al = 'left', max) => {
      x.fillStyle = color; x.textAlign = al; x.font = `${w} ${size}px ${FF}`; s = String(s);
      if (max) while (x.measureText(s).width > max && size > 7.5) { size -= .25; x.font = `${w} ${size}px ${FF}`; }
      if (max && x.measureText(s).width > max) { while (s && x.measureText(s + '…').width > max) s = s.slice(0, -1); s += '…'; }
      x.fillText(s, px, py);
    };
    const rect = (a, b, w, h, c) => { x.fillStyle = c; x.fillRect(a, b, w, h); };
    const page = () => { const c = document.createElement('canvas'); c.width = Math.round(W*S); c.height = Math.round(H*S); x = c.getContext('2d'); x.scale(S, S); rect(0, 0, W, H, '#fff'); pages.push(c); };
    /* ตัดบรรทัด: รายการสินค้าตัดที่จุลภาค ชื่อยาวตัดตามคำไทย */
    const spaced = s => s.match(/\S+\s*/g) || [s];
    const words = s => !(window.Intl && Intl.Segmenter) ? spaced(s) : [...new Intl.Segmenter('th', {granularity:'word'}).segment(s)].reduce((a, g) => { const t = g.segment; if (a.length && (t.trim().length < 3 || /[(\-.]$/.test(a[a.length - 1]))) a[a.length - 1] += t; else a.push(t); return a; }, []);
    const wrap = (parts, max, size, w = 400) => {
      x.font = `${w} ${size}px ${FF}`; const fit = s => x.measureText(s.trimEnd()).width <= max, out = []; let cur = '';
      const add = t => { if (fit(cur + t)) cur += t; else { if (cur.trim()) out.push(cur.trim()); cur = t.trimStart(); } };
      parts.forEach(t => fit(t) ? add(t) : words(t).forEach(add)); if (cur.trim()) out.push(cur.trim()); return out;
    };
    const LH = 13.2, FS = 9.8, cols = [L + 13, L + 30, L + 176, L + 250, R - 74], wName = 138, wItem = cols[4] - cols[3] - 12;
    const head = y => { rect(L, y, R - L, 22, C.navy); text('ที่', cols[0], y + 15, 10, '#fff', 600, 'center'); text('ชื่อร้าน', cols[1], y + 15, 10, '#fff', 600); text('อำเภอ', cols[2], y + 15, 10, '#fff', 600); text('สินค้า Q / สินค้าที่ผ่านการรับรอง', cols[3], y + 15, 10, '#fff', 600, 'left', wItem); text('วันที่หมดอายุ', cols[4], y + 15, 10, '#fff', 600); return y + 22; };

    page();
    rect(0, 0, W, 88, C.navy); rect(0, 88, W, 3, C.gold);
    let tx = L;
    if (logo) { x.fillStyle = '#fff'; x.beginPath(); x.arc(L + 27, 44, 29, 0, 7); x.fill(); const k = Math.min(42 / logo.width, 42 / logo.height); x.drawImage(logo, L + 27 - logo.width*k/2, 44 - logo.height*k/2, logo.width*k, logo.height*k); tx = L + 70; }
    text(o.title, tx, 38, 19, '#fff', 700, 'left', R - tx);
    text('กลุ่มยุทธศาสตร์พัฒนาการเกษตร สำนักงานเกษตรและสหกรณ์จังหวัดนครพนม', tx, 57, 11, '#f3e3bd', 400, 'left', R - tx);
    text(`ข้อมูล ณ วันที่ ${today}` + (o.filter ? `  |  เฉพาะ: ${o.filter}` : ''), tx, 73, 10, '#dbe5f3', 400, 'left', R - tx);

    const T = [['จำนวนทั้งหมด', o.rows.length, o.unit], ['อำเภอที่มี' + (o.unit === 'ร้าน' ? 'ร้าน' : 'แหล่งสินค้า'), known.length, 'จาก 12 อำเภอ'], ['หมดอายุภายใน 1 ปี', near, o.unit], ['หมดอายุแล้ว', expired, o.unit, expired ? C.red : 0]], tw = (R - L - 36) / 4;
    T.forEach((t, i) => { const a = L + i*(tw + 12); rect(a, 106, tw, 52, C.cream); rect(a, 106, 3, 52, C.gold); text(t[0], a + 13, 123, 10, C.mute); text(t[1], a + 13, 147, 20, t[3] || C.navy, 700); const w = x.measureText(String(t[1])).width; text(t[2], a + 19 + w, 147, 10.5, C.mute); });

    text(`จำนวนแยกตามอำเภอ (${o.unit})`, L, 181, 12, C.navy, 700);
    const half = Math.ceil(known.length / 2), cw = (R - L - 28) / 2, top = known.length ? known[0][1] : 1;
    known.forEach((a, i) => { const cx = L + (i < half ? 0 : cw + 28), y = 191 + (i % half)*16.5; text(a[0], cx, y + 10, 10.5, C.ink); const bx = cx + 78, bw = cw - 104; rect(bx, y + 2, bw, 9, '#f1ece0'); rect(bx, y + 2, Math.max(2, bw*a[1]/top), 9, C.gold); text(a[1], cx + cw, y + 10, 10.5, C.ink, 600, 'right'); });

    let y = 191 + half*16.5 + 20;
    text('รายชื่อ', L, y, 12, C.navy, 700); y = head(y + 8);
    rows.forEach((r, i) => {
      const name = wrap(spaced(r.name), wName, FS), items = [];
      r.items.filter(g => g[1].length).forEach(([label, list]) => wrap(list.map((t, k) => (!k && label ? label + ': ' : '') + t + (k < list.length - 1 ? ', ' : '')), wItem, FS).forEach((t, k) => items.push([t, !k && label])));
      if (!items.length) items.push(['-']);
      const d = left(r), exp = d !== null && d < 0, h = Math.max(name.length, items.length, exp ? 2 : 1)*LH + 7;
      if (y + h > H - 42) { page(); rect(0, 0, W, 6, C.navy); rect(0, 6, W, 2, C.gold); text(o.title + ' (ต่อ)', L, 34, 12, C.navy, 700); y = head(44); }
      if (i % 2) rect(L, y, R - L, h, C.cream);
      rect(L, y + h - .5, R - L, .5, C.line);
      const b = k => y + 13 + k*LH;
      text(i + 1, cols[0], b(0), FS, C.mute, 400, 'center'); name.forEach((t, k) => text(t, cols[1], b(k), FS, C.ink)); text(r.amp, cols[2], b(0), FS, C.ink, 400, 'left', 70);
      items.forEach(([t, label], k) => {
        if (label) { text(label + ':', cols[3], b(k), FS, C.navy, 600); const w = x.measureText(label + ':').width; text(t.slice(label.length + 1).trim(), cols[3] + w + 3, b(k), FS, C.ink, 400, 'left', wItem - w + 6); }
        else text(t, cols[3], b(k), FS, C.ink);
      });
      text(thai(r.date), cols[4], b(0), FS, exp ? C.red : C.ink, exp ? 600 : 400); if (exp) text('หมดอายุแล้ว', cols[4], b(1), 8.8, C.red);
      y += h;
    });
    pages.forEach((c, i) => { x = c.getContext('2d'); rect(L, H - 32, R - L, .6, C.line); text(o.note || '', L, H - 19, 8.5, C.mute, 400, 'left', R - L - 60); text(`หน้า ${i + 1}/${pages.length}`, R, H - 19, 8.5, C.mute, 400, 'right'); });

    /* รวมภาพทุกหน้าเป็นไฟล์ PDF */
    const enc = new TextEncoder(), out = [], pos = []; let at = 0;
    const put = b => { b = typeof b === 'string' ? enc.encode(b) : b; out.push(b); at += b.length; };
    const obj = (n, d, data) => { pos[n] = at; put(`${n} 0 obj\n${d}\n`); if (data) { put('stream\n'); put(data); put('\nendstream\n'); } put('endobj\n'); };
    put('%PDF-1.4\n%\u00e2\u00e3\n');
    const hex = '<FEFF' + [...o.title].map(c => c.charCodeAt(0).toString(16).padStart(4, '0')).join('').toUpperCase() + '>';
    obj(1, '<</Type/Catalog/Pages 2 0 R/Lang(th)/ViewerPreferences<</DisplayDocTitle true>>>>');
    obj(2, `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${4 + i*3} 0 R`).join(' ')}]>>`);
    obj(3, `<</Title ${hex}>>`);
    for (let i = 0; i < pages.length; i++) {
      const c = pages[i], n = 4 + i*3, jpg = new Uint8Array(await (await new Promise(ok => c.toBlob(ok, 'image/jpeg', .92))).arrayBuffer());
      const cmd = enc.encode(`q ${W} 0 0 ${H} 0 0 cm /I Do Q`);
      obj(n, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</XObject<</I ${n + 2} 0 R>>>>/Contents ${n + 1} 0 R>>`);
      obj(n + 1, `<</Length ${cmd.length}>>`, cmd);
      obj(n + 2, `<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>`, jpg);
    }
    const N = 4 + pages.length*3, xr = at;
    put(`xref\n0 ${N}\n0000000000 65535 f \n` + Array.from({length:N - 1}, (_, i) => String(pos[i + 1]).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<</Size ${N}/Root 1 0 R/Info 3 0 R>>\nstartxref\n${xr}\n%%EOF`);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(out, {type:'application/pdf'}));
    const p = n => String(n).padStart(2, '0'); a.download = `${o.file}_${now.getFullYear() + 543}-${p(now.getMonth() + 1)}-${p(now.getDate())}.pdf`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  };
})();
