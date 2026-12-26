/* สร้างรายงาน Excel (.xlsx) ในเบราว์เซอร์ ไม่ต้องใช้ไลบรารีภายนอก ใช้ข้อมูลรูปแบบเดียวกับ exportPdf
   o = {file, title, unit, filter, note, rows:[{name, amp, items:[[ป้าย, [สินค้า]]], date:'YYYY-MM-DD' วันหมดอายุ}]} */
(function () {
  const enc = new TextEncoder();
  const X = v => String(v ?? '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const crcT = Array.from({length:256}, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = b => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
  function zip(files) {
    const parts = [], dir = []; let at = 0, dirLen = 0;
    for (const [name, text] of files) {
      const n = enc.encode(name), d = enc.encode(text), h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46)), k = crc(d);
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(12, 0x21, true);
      h.setUint32(14, k, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, n.length, true);
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x800, true); c.setUint16(14, 0x21, true);
      c.setUint32(16, k, true); c.setUint32(20, d.length, true); c.setUint32(24, d.length, true); c.setUint16(28, n.length, true); c.setUint32(42, at, true);
      parts.push(h.buffer, n, d); dir.push(c.buffer, n); at += 30 + n.length + d.length; dirLen += 46 + n.length;
    }
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, dirLen, true); e.setUint32(16, at, true);
    return new Blob([...parts, ...dir, e.buffer], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  }
  const MS = 'ม.ค. ก.พ. มี.ค. เม.ย. พ.ค. มิ.ย. ก.ค. ส.ค. ก.ย. ต.ค. พ.ย. ธ.ค.'.split(' ');
  const thai = s => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s || ''); return m ? `${+m[3]} ${MS[m[2]-1]} ${+m[1]+543}` : '-'; };

  window.exportXlsx = async function (o) {
    const now = new Date(), p = n => String(n).padStart(2, '0'), iso = `${now.getFullYear()}-${p(now.getMonth()+1)}-${p(now.getDate())}`;
    const count = {}; o.rows.forEach(r => count[r.amp] = (count[r.amp] || 0) + 1);
    const rank = Object.fromEntries(Object.entries(count).filter(a => a[0] !== '-').sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'th')).map((a, i) => [a[0], i]));
    const rows = o.rows.slice().sort((a, b) => (rank[a.amp] ?? 99) - (rank[b.amp] ?? 99) || (a.date || '9').localeCompare(b.date || '9') || a.name.localeCompare(b.name, 'th'));
    const labels = (rows[0] ? rows[0].items : []).map(g => g[0] === 'ผ่านการรับรอง' ? 'สินค้าที่ผ่านการรับรอง' : g[0] || 'สินค้า Q');
    const head = ['ที่', 'ชื่อร้าน', 'อำเภอ', ...labels, 'วันที่หมดอายุ', 'สถานะ'], widths = [6, 40, 16, ...labels.map(() => labels.length > 1 ? 38 : 56), 16, 14];
    const col = i => String.fromCharCode(65 + i), end = col(head.length - 1), H0 = 4;
    const cell = (x, y, v, s) => typeof v === 'number' ? `<c r="${col(x)}${y}" s="${s}"><v>${v}</v></c>` : `<c r="${col(x)}${y}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${X(v)}</t></is></c>`;
    const line = (y, a, h) => `<row r="${y}"${h ? ` ht="${h}" customHeight="1"` : ''}>${a.join('')}</row>`;
    const lines = (t, w) => Math.ceil(String(t).replace(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g, '').length / (w * .9)) || 1;
    const body = [line(1, [cell(0, 1, o.title, 1)], 26), line(2, [cell(0, 2, `ข้อมูล ณ วันที่ ${thai(iso)}  |  ${rows.length} ${o.unit}` + (o.filter ? `  |  เฉพาะ: ${o.filter}` : '') + (o.note ? `  |  ${o.note}` : ''), 2)], 18), line(H0, head.map((v, x) => cell(x, H0, v, 3)), 22),
      ...rows.map((r, i) => {
        const y = H0 + 1 + i, late = r.date && r.date < iso, v = [i + 1, r.name, r.amp, ...r.items.map(g => g[1].join(', ') || '-'), thai(r.date), !r.date ? '-' : late ? 'หมดอายุแล้ว' : 'ยังไม่หมดอายุ'];
        return line(y, v.map((t, x) => cell(x, y, t, x === 0 ? 5 : late && x >= v.length - 2 ? 6 : 4)), Math.max(...v.map((t, x) => lines(t, widths[x])))*15 + 4);
      })].join('');
    const D = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006', O = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
    const font = (b, sz, c) => `<font>${b ? '<b/>' : ''}<sz val="${sz}"/><color rgb="FF${c}"/><name val="Tahoma"/></font>`, side = s => `<${s} style="thin"><color rgb="FFE6DCC6"/></${s}>`;
    const xf = (f, fill, b, al) => `<xf numFmtId="0" fontId="${f}" fillId="${fill}" borderId="${b}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment ${al}/></xf>`;
    const sheet = o.file === 'QMarket' ? 'แหล่งสินค้า Q' : 'ร้านอาหาร Q', ref = `$A$${H0}:$${end}$${H0 + rows.length}`;
    const blob = zip([
      ['[Content_Types].xml', `${D}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${O}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${O}worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${O}styles+xml"/></Types>`],
      ['_rels/.rels', `${D}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `${D}<workbook xmlns="${M}" xmlns:r="${R}"><sheets><sheet name="${sheet}" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${sheet}'!${ref}</definedName><definedName name="_xlnm.Print_Titles" localSheetId="0">'${sheet}'!$${H0}:$${H0}</definedName></definedNames></workbook>`],
      ['xl/_rels/workbook.xml.rels', `${D}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', `${D}<styleSheet xmlns="${M}"><fonts count="5">${font(0, 10, '1F2937')}${font(1, 15, '1B3F73')}${font(0, 9, '5B6472')}${font(1, 10, 'FFFFFF')}${font(1, 10, 'B42318')}</fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1B3F73"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${['left','right','top','bottom'].map(side).join('')}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="7"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${xf(1, 0, 0, 'vertical="center"')}${xf(2, 0, 0, 'vertical="center"')}${xf(3, 2, 1, 'vertical="center"')}${xf(0, 0, 1, 'vertical="top" wrapText="1"')}${xf(0, 0, 1, 'horizontal="center" vertical="top"')}${xf(4, 0, 1, 'vertical="top"')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
      ['xl/worksheets/sheet1.xml', `${D}<worksheet xmlns="${M}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane ySplit="${H0}" topLeftCell="A${H0 + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${body}</sheetData><autoFilter ref="${ref.replace(/\$/g, '')}"/><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`]
    ]);
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = `${o.file}_${now.getFullYear() + 543}-${p(now.getMonth() + 1)}-${p(now.getDate())}.xlsx`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  };

  /* เมนูเลือกรูปแบบรายงาน: run('pdf' | 'xlsx') */
  window.reportMenu = function (run) {
    const box = document.getElementById('exportBox'), btn = document.getElementById('exportBtn'), menu = document.getElementById('exportMenu');
    const show = on => { menu.hidden = !on; btn.setAttribute('aria-expanded', on); };
    btn.onclick = () => { show(menu.hidden); if (!menu.hidden) menu.querySelector('button').focus({preventScroll:true}); };
    menu.onclick = async e => { const b = e.target.closest('[data-kind]'); if (!b) return; show(false); btn.disabled = true; try { await run(b.dataset.kind); } finally { btn.disabled = false; } };
    document.addEventListener('click', e => { if (!box.contains(e.target)) show(false); });
    box.addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) { show(false); btn.focus(); } });
  };
})();
