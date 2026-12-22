/**
 * Apps Script สำหรับหน้าแผนที่แหล่งสินค้า Q (qmarket)
 * ติดตั้งในชีต Q MARKET: ส่วนขยาย > Apps Script > วางโค้ดนี้แทนของเดิม
 * ตั้งรหัสผ่าน: การตั้งค่าโปรเจ็กต์ > คุณสมบัติของสคริปต์ > เพิ่ม ADMIN_PIN
 * Deploy > New deployment > Web app: Execute as = Me, Who has access = Anyone
 */
const SHEET_GID = 0;
const VERSION = '2026-12-22-location';
// โฟลเดอร์ Drive ที่ใช้เก็บรูปสินค้า (รหัสจากลิงก์โฟลเดอร์)
const PHOTO_FOLDER_ID = '1eVJUMRfAU8VjJgi794OdTUqHN02FRls4';

// เก็บรูปที่อัปโหลดไว้ในโฟลเดอร์นี้ และเปิดให้ทุกคนที่มีลิงก์ดูได้
function folder_() {
  return DriveApp.getFolderById(PHOTO_FOLDER_ID);
}
function savePhoto_(dataUrl, name) {
  const m = String(dataUrl).match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
  if (!m) throw new Error('ไฟล์รูปไม่ถูกต้อง');
  const bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > 5 * 1024 * 1024) throw new Error('รูปใหญ่เกิน 5 MB');
  const file = folder_().createFile(Utilities.newBlob(bytes, m[1], name + '.jpg'));
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return 'https://drive.google.com/file/d/' + file.getId() + '/view';
}

function sheet_() {
  const ss = SpreadsheetApp.getActive();
  return ss.getSheets().find(s => s.getSheetId() === SHEET_GID) || ss.getSheets()[0];
}
function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// กด เรียกใช้ ที่ฟังก์ชันนี้หนึ่งครั้งใน Apps Script เพื่ออนุญาตให้ใช้ Drive สำหรับเก็บรูป และเปิดลิงก์ Google Maps แบบย่อ
function authorize() {
  // สร้างไฟล์ทดสอบแล้วลบทิ้ง เพื่อให้ Google ขอสิทธิ์สร้างไฟล์ใน Drive ครบ
  const f = folder_().createFile('ทดสอบสิทธิ์.txt', 'ok');
  f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  f.setTrashed(true);
  // ขอสิทธิ์เปิดลิงก์ภายนอก ใช้อ่านพิกัดจากลิงก์ Google Maps แบบย่อ
  UrlFetchApp.fetch('https://maps.app.goo.gl/', { followRedirects: false, muteHttpExceptions: true });
  Logger.log('อนุญาตแล้ว โฟลเดอร์รูป: ' + folder_().getName());
}

// อ่านข้อมูลทั้งชีต (ค่าตามที่เห็นในเซลล์)
function doGet() {
  return json_({ ok: true, version: VERSION, values: sheet_().getDataRange().getDisplayValues() });
}

// เพิ่ม แก้ ลบ ต้องส่งรหัส ADMIN_PIN มาด้วยทุกครั้ง
function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'คำขอไม่ถูกต้อง' }); }
  const pin = PropertiesService.getScriptProperties().getProperty('ADMIN_PIN');
  if (!pin) return json_({ ok: false, error: 'ยังไม่ได้ตั้ง ADMIN_PIN ใน Apps Script' });
  if (String(b.pin || '') !== pin) return json_({ ok: false, error: 'รหัสผ่านไม่ถูกต้อง' });
  if (b.action === 'login') return json_({ ok: true });
  if (b.action === 'resolve') {
    try { return resolve_(b.url); } catch (err) { return json_({ ok: false, error: String(err && err.message || err) }); }
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return handle_(b);
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

// เปิดลิงก์ Google Maps แบบย่อ (maps.app.goo.gl) เพื่อหาลิงก์เต็มที่มีพิกัด
function resolve_(url) {
  url = String(url || '').trim();
  if (!/^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps)\//.test(url)) return json_({ ok: false, error: 'รองรับเฉพาะลิงก์ Google Maps แบบย่อ' });
  const coords = /(!3d-?\d+\.\d+!4d-?\d+\.\d+|@-?\d+\.\d+,-?\d+\.\d+|[?&](q|query|ll|center)=-?\d+\.\d+(,|%2C)\+?-?\d+\.\d+)/;
  for (let i = 0; i < 5; i++) {
    const r = UrlFetchApp.fetch(url, { followRedirects: false, muteHttpExceptions: true });
    const h = r.getAllHeaders(), loc = h.Location || h.location;
    if (!loc) {
      const m = r.getContentText().match(coords);
      return json_({ ok: true, url: url, hint: m ? m[0] : '' });
    }
    url = String(Array.isArray(loc) ? loc[0] : loc);
    if (!/^https:\/\/([\w-]+\.)*(google\.[a-z.]+|goo\.gl)\//.test(url)) break;
    if (coords.test(url)) break;
  }
  return json_({ ok: true, url: url, hint: '' });
}

function handle_(b) {
  {
    const sh = sheet_();
    const v = sh.getDataRange().getDisplayValues();
    let h = v.findIndex(r => r.some(c => String(c).trim() === 'ชื่อร้าน'));
    if (h < 0) return json_({ ok: false, error: 'ไม่พบหัวคอลัมน์ ชื่อร้าน' });
    // หัวคอลัมน์อาจแบ่งเป็นสองแถว (เซลล์ผสาน) จึงรวมแถวหัวกับแถวบน
    const H = v[h].map((x, i) => String(x).trim() || (h > 0 ? String(v[h - 1][i]).trim() : ''));
    const C = name => H.indexOf(name);
    const ID = C('ลำดับที่'), NAME = C('ชื่อร้าน'), PROD = C('สินค้า Q');

    // หาแถวของรายการ และแถวต่อท้ายที่มีแต่สินค้า (ไม่มีลำดับที่และชื่อ)
    const block = id => {
      let s = -1;
      for (let i = h + 1; i < v.length; i++) if (String(v[i][ID]).trim() === String(id)) { s = i; break; }
      if (s < 0) return null;
      let end = s + 1;
      while (end < v.length && !String(v[end][ID]).trim() && !String(v[end][NAME]).trim()) end++;
      return [s, end];
    };
    const toDate = s => { const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : ''; };
    const write = (rowIndex, r) => {
      // เก็บค่าที่จะเขียนไว้ก่อน แล้วเขียนทีละช่วงคอลัมน์ที่ติดกัน จะเร็วกว่าเขียนทีละเซลล์
      const out = {};
      const set = (name, val) => { const c = C(name); if (c >= 0) out[c] = val; };
      // บันทึกรูปลง Drive ก่อน ถ้าพลาดจะได้ไม่บันทึกข้อมูลไปครึ่งเดียว
      const urls = r.photos ? r.photos.slice(0, 4).map((p, i) => p.url ? String(p.url) : savePhoto_(p.data, (r.name || 'รูป') + ' ' + (i + 1))) : null;
      if (urls) set('รูปสินค้า', urls.join('\n'));
      set('ชื่อร้าน', r.name || '');
      set('ที่อยู่', r.addr || '');
      set('โทรศัพท์', r.phone || '-');
      set('การรับรอง', r.cert || '');
      set('สินค้า Q', (r.products || []).join(', '));
      set('ประเภท', r.type || '');
      set('มาตรฐาน', r.std || '');
      set('หน่วยรับรอง', r.agency || '');
      set('แหล่งผลิต', r.source || '-');
      set('วันที่รับรอง/ติดตาม', toDate(r.certDate));
      set('วันที่หมดอายุ', toDate(r.expiry));
      set('ละติจูด', r.lat === '' ? '' : Number(r.lat));
      set('ลองจิจูด', r.lon === '' ? '' : Number(r.lon));
      const cols = Object.keys(out).map(Number).sort((a, b) => a - b);
      for (let i = 0; i < cols.length;) {
        let j = i;
        while (j + 1 < cols.length && cols[j + 1] === cols[j] + 1) j++;
        sh.getRange(rowIndex + 1, cols[i] + 1, 1, j - i + 1).setValues([cols.slice(i, j + 1).map(c => out[c])]);
        i = j + 1;
      }
    };
    // ส่งข้อมูลทั้งชีตกลับไปด้วย หน้าเว็บจะได้ไม่ต้องโหลดซ้ำ
    const done = extra => { SpreadsheetApp.flush(); return json_(Object.assign({ ok: true, version: VERSION, values: sh.getDataRange().getDisplayValues() }, extra || {})); };

    const wantsPhotos = b.record && b.record.photos && b.record.photos.length;
    if (wantsPhotos && C('รูปสินค้า') < 0) return json_({ ok: false, error: 'ยังไม่มีคอลัมน์ รูปสินค้า ในชีต' });

    if (b.action === 'add') {
      const ids = v.slice(h + 1).map(r => parseInt(r[ID], 10)).filter(n => !isNaN(n));
      const id = (ids.length ? Math.max.apply(null, ids) : 0) + 1;
      const row = sh.getLastRow() + 1;
      sh.getRange(row, ID + 1).setValue(id);
      write(row - 1, b.record || {});
      return done({ id: id });
    }
    const bl = block(b.id);
    if (!bl) return json_({ ok: false, error: 'ไม่พบรายการลำดับที่ ' + b.id });
    if (b.action === 'update') {
      write(bl[0], b.record || {});
      // สินค้าทั้งหมดอยู่ในแถวหลักแล้ว จึงล้างสินค้าในแถวต่อท้าย
      if (bl[1] - bl[0] > 1 && PROD >= 0) sh.getRange(bl[0] + 2, PROD + 1, bl[1] - bl[0] - 1, 1).clearContent();
      return done();
    }
    if (b.action === 'delete') {
      sh.deleteRows(bl[0] + 1, bl[1] - bl[0]);
      return done();
    }
    return json_({ ok: false, error: 'ไม่รู้จักคำสั่ง' });
  }
}
