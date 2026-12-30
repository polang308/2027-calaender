/**
 * 「2027 한 장」 밤 알림 + 기록 백업
 *
 * - 밤 10시: 매일 알림
 * - 밤 11시 30분: 그날 기록이 없을 때만 알림
 * - 기록(날짜, 색, 한 줄)은 이 시트의 "기록" 탭에도 남음
 *
 * 붙여 넣고 저장한 다음  배포 > 새 배포 > 웹 앱
 *   실행 계정: 나 / 액세스 권한: 모든 사용자
 * 배포하면 나오는 웹 앱 주소(…/exec)를 앱의 종 모양 버튼에 붙여 넣으면 끝.
 * 이 주소는 비밀번호처럼 나만 알고 있을 것.
 */
var TZ = 'Asia/Seoul', FIRST = '2027-01-01', LAST = '2027-12-31', APP = 'https://polang308.github.io';

function doGet() {
  return ContentService.createTextOutput('잘 만들어졌어요! 지금 주소창에 있는 주소를 복사해서 「2027 한 장」 앱의 종 모양 버튼에 붙여 넣어 주세요.');
}

function doPost(e) {
  var out;
  try {
    var q = JSON.parse(e.postData.contents), P = PropertiesService.getScriptProperties();
    if (q.a === 'key') out = { key: keys_().pub };
    else if (q.a === 'put') { put_(q.rows || []); out = { ok: 1 }; }
    else if (q.a === 'all') out = { rows: all_() };
    else if (q.a === 'sub') {
      if (!/^https:\/\/[^\/]+\/.+/.test(q.end)) throw new Error('알림 주소가 이상해요');
      P.setProperty('end', q.end); timer_(true); out = { ok: 1 };
    }
    else if (q.a === 'unsub') { P.deleteProperty('end'); timer_(false); out = { ok: 1 }; }
    else if (q.a === 'test') out = { code: push_() };
    else out = { err: '모르는 요청' };
  } catch (err) { out = { err: String(err && err.message || err) }; }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- 5분마다 시각을 보고 알림 보내기 ---------- */
function timer_(on) {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'tick') ScriptApp.deleteTrigger(t); });
  if (on) ScriptApp.newTrigger('tick').timeBased().everyMinutes(5).create();
}

function tick() {
  var now = new Date(), day = Utilities.formatDate(now, TZ, 'yyyy-MM-dd'), hm = Utilities.formatDate(now, TZ, 'HH:mm');
  if (day < FIRST || day > LAST) return;
  var which = hm >= '22:00' && hm < '22:30' ? 'ten' : hm >= '23:30' && hm < '23:58' ? 'last' : '';
  if (!which) return;
  var P = PropertiesService.getScriptProperties(), mark = day + which;
  if (P.getProperty(which) === mark) return;
  if (which === 'last' && all_().some(function (r) { return r[0] === day && r[1]; })) { P.setProperty(which, mark); return; }
  var code = push_();
  if (code >= 200 && code < 300) P.setProperty(which, mark);
}

/* ---------- 기록 탭 ---------- */
function sheet_() {
  var S = SpreadsheetApp.getActiveSpreadsheet(), s = S.getSheetByName('기록');
  if (!s) {
    s = S.insertSheet('기록'); s.getRange('A:D').setNumberFormat('@');
    s.getRange(1, 1, 1, 4).setValues([['날짜', '색', '한 줄', '적은 때']]).setFontWeight('bold'); s.setFrozenRows(1); s.setColumnWidth(3, 420);
  }
  return s;
}
function all_() {
  var s = sheet_(), n = s.getLastRow() - 1;
  return n < 1 ? [] : s.getRange(2, 1, n, 4).getDisplayValues();
}
function put_(rows) {
  var lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    var s = sheet_(), have = all_();
    rows.forEach(function (r) {
      if (!/^2027-\d\d-\d\d$/.test(r[0]) || (r[1] && !/^#[0-9a-f]{6}$/i.test(r[1]))) return;
      var t = String(r[2] || '').slice(0, 200), row = [r[0], r[1] || '', t, String(r[3] || '')], i = -1;
      have.forEach(function (h, k) { if (h[0] === r[0]) i = k; });
      if (i >= 0 && have[i][3] > row[3]) return;
      if (i < 0) { i = have.length; have.push(row); } else have[i] = row;
      var g = s.getRange(i + 2, 1, 1, 4); g.setNumberFormat('@');
      g.setValues([row.map(function (v) { return /^[=+\-@']/.test(v) ? "'" + v : v; })]);
      if (row[1]) s.getRange(i + 2, 2).setBackground(row[1]); else s.getRange(i + 2, 2).setBackground(null);
    });
  } finally { lock.releaseLock(); }
}

/* ---------- 웹 푸시 보내기 (내용 없이 "울려라"만 보냄. 문구는 앱이 정함) ---------- */
function push_() {
  var P = PropertiesService.getScriptProperties(), end = P.getProperty('end');
  if (!end) return 0;
  var k = keys_(), head = b64_(bytes_('{"typ":"JWT","alg":"ES256"}')),
    body = b64_(bytes_(JSON.stringify({ aud: end.match(/^https:\/\/[^\/]+/)[0], exp: Math.floor(Date.now() / 1000) + 43200, sub: APP }))),
    jwt = head + '.' + body + '.' + b64_(sign_(head + '.' + body, k.priv));
  var r = UrlFetchApp.fetch(end, { method: 'post', payload: '', muteHttpExceptions: true, headers: { TTL: '1500', Urgency: 'high', Authorization: 'vapid t=' + jwt + ', k=' + k.pub } }), c = r.getResponseCode();
  if (c === 404 || c === 410) P.deleteProperty('end');
  if (c >= 300) console.log(c + ' ' + r.getContentText().slice(0, 300));
  return c;
}

/* 알림 서명용 열쇠: 처음 한 번 여기서 만들어지고 이 스크립트 안에만 있음 */
function keys_() {
  var P = PropertiesService.getScriptProperties(), pub = P.getProperty('pub'), priv = P.getProperty('priv');
  if (pub && priv) return { pub: pub, priv: priv };
  var lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    pub = P.getProperty('pub'); priv = P.getProperty('priv');
    if (!pub || !priv) {
      var d = rand_(''), Q = mul_(d, G_());
      priv = hex_(d); pub = b64_(fromHex_('04' + hex_(Q[0]) + hex_(Q[1])));
      P.setProperties({ priv: priv, pub: pub });
    }
  } finally { lock.releaseLock(); }
  return { pub: pub, priv: priv };
}

/* P-256 서명 (ES256) */
var H_ = function (h) { return BigInt('0x' + h); };
var p_ = H_('ffffffff00000001000000000000000000000000ffffffffffffffffffffffff'), n_ = H_('ffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
var O0 = BigInt(0), O1 = BigInt(1), O2 = BigInt(2), O3 = BigInt(3), O4 = BigInt(4), O8 = BigInt(8);
function G_() { return [H_('6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'), H_('4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5')]; }
function m_(a, q) { a = a % q; return a < O0 ? a + q : a; }
function inv_(a, q) { var r0 = q, r1 = m_(a, q), t0 = O0, t1 = O1; while (r1) { var u = r0 / r1, x = r0 - u * r1; r0 = r1; r1 = x; x = t0 - u * t1; t0 = t1; t1 = x; } return m_(t0, q); }
function dbl_(P) {
  if (!P[1] || !P[2]) return [O0, O1, O0];
  var X = P[0], Y = P[1], Z = P[2], d = m_(Z * Z, p_), g = m_(Y * Y, p_), b = m_(X * g, p_), a = m_(O3 * (X - d) * (X + d), p_), x = m_(a * a - O8 * b, p_);
  return [x, m_(a * (O4 * b - x) - O8 * g * g, p_), m_(O2 * Y * Z, p_)];
}
function add_(P, Q) {
  if (!P[2]) return Q; if (!Q[2]) return P;
  var z1 = m_(P[2] * P[2], p_), z2 = m_(Q[2] * Q[2], p_), u1 = m_(P[0] * z2, p_), u2 = m_(Q[0] * z1, p_), s1 = m_(P[1] * Q[2] * z2, p_), s2 = m_(Q[1] * P[2] * z1, p_);
  if (u1 === u2) return s1 === s2 ? dbl_(P) : [O0, O1, O0];
  var h = m_(u2 - u1, p_), r = m_(s2 - s1, p_), h2 = m_(h * h, p_), h3 = m_(h2 * h, p_), v = m_(u1 * h2, p_), x = m_(r * r - h3 - O2 * v, p_);
  return [x, m_(r * (v - x) - s1 * h3, p_), m_(h * P[2] * Q[2], p_)];
}
function mul_(k, A) {
  var R = [O0, O1, O0], B = [A[0], A[1], O1], bits = k.toString(2);
  for (var i = 0; i < bits.length; i++) { R = dbl_(R); if (bits.charAt(i) === '1') R = add_(R, B); }
  var z = inv_(R[2], p_), z2 = m_(z * z, p_); return [m_(R[0] * z2, p_), m_(R[1] * z2 * z, p_)];
}
function sign_(msg, privHex) {
  var d = H_(privHex), z = H_(sha_(msg));
  while (true) {
    var k = rand_(privHex + msg), r = m_(mul_(k, G_())[0], n_); if (!r) continue;
    var s = m_(inv_(k, n_) * (z + r * d), n_); if (!s) continue;
    return fromHex_(hex_(r) + hex_(s));
  }
}
function rand_(extra) { while (true) { var u = extra; for (var i = 0; i < 4; i++) u += Utilities.getUuid(); var v = H_(sha_(u)); if (v > O0 && v < n_) return v; } }
function hex_(v) { var h = v.toString(16); while (h.length < 64) h = '0' + h; return h; }
function sha_(t) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, t, Utilities.Charset.UTF_8).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }
function fromHex_(h) { var a = []; for (var i = 0; i < h.length; i += 2) { var b = parseInt(h.substr(i, 2), 16); a.push(b > 127 ? b - 256 : b); } return a; }
function bytes_(t) { return Utilities.newBlob(t).getBytes(); }
function b64_(a) { return Utilities.base64EncodeWebSafe(a).replace(/=+$/, ''); }
