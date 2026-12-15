// Đường nối cho việc bán hàng.
//
// Module này cố ý KHÔNG require electron: tests/engine.test.cjs nạp nó bằng node trần.
// Việc đọc/ghi file bản quyền nằm ở main.cjs, rồi bơm vào đây qua load().
//
// Bản quyền cũng cố ý KHÔNG nằm trong state của engine. Nút "Xóa toàn bộ dữ liệu" gọi
// initial(), nên để bản quyền ở đó thì người đã trả tiền reset dữ liệu là mất luôn thứ
// họ mua. Cùng lý do mà quà 15 credit được giữ ngoài initial().
//
// Ba quy tắc phải giữ, vì đây là app kỷ luật chứ không phải app giải trí:
//   1. License hỏng không bao giờ làm mất credit người dùng đã kiếm.
//   2. License hỏng không bao giờ làm bộ chặn ngừng chặn — họ trả tiền để bị chặn.
//   3. License hỏng không bao giờ làm app không mở được; chỉ tụt xuống bậc 'free'.

// ─────────────────────────────────────────────────────────────────────────────
// CÔNG TẮC BÁN HÀNG. Đây là chỗ duy nhất quyết định có ai bị giới hạn hay không.
//
// false → mọi người đều ở bậc 'pro', không ai bị khóa gì.
// true  → không có bản quyền hợp lệ thì tụt xuống 'free'.
const { t } = require('./i18n.js');

const SELLING = true;
// ─────────────────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────────────────
// CỔNG THANH TOÁN. Polar.sh đứng tên merchant of record: họ thu tiền, xuất hóa
// đơn, nộp thuế thay. Ba endpoint /v1/customer-portal/license-keys/... dưới đây
// là endpoint CÔNG KHAI — không cần API key, nên không có bí mật nào phải nhét
// vào app.asar.
const API = 'https://api.polar.sh/v1/customer-portal/license-keys';
// Ghim phiên bản API Polar để không bị tự động nhảy sang bản phát hành mới gây vỡ tương thích.
const API_VERSION = '2026-10';
const TIMEOUT = 15000;

// Mã tổ chức (Organization ID) trên Polar.sh, lấy từ Settings trong dashboard.
// PHẢI điền trước khi bật SELLING để giới hạn mã chỉ thuộc tổ chức của mình.
const ORGANIZATION_ID = 'f1f72f9d-c029-47d9-ab61-dd3182517aff';
// ─────────────────────────────────────────────────────────────────────────────

// Chỉ liệt kê những hạn mức mà engine thật sự đọc.
const PLANS = {
  free: {
    maxTargets: 5,        // đủ cho YouTube, Facebook, TikTok, Instagram và một cái nữa
    historyDays: 7,
    appBlocking: false,   // chặn ứng dụng & game Windows, có từ 0.5.0
    lockedMode: false,    // khóa cứng không tự gỡ được, có từ 0.4.0
  },
  pro: {
    maxTargets: 50,
    // Bằng đúng HISTORY_DAYS trong engine.cjs, tức là "tất cả những gì còn lưu".
    historyDays: 3700,
    appBlocking: true,
    lockedMode: true,
  },
};

// Bốn dòng này là toàn bộ khác biệt giữa hai bậc. Giao diện đọc thẳng từ đây nên
// bảng so sánh trong ⚙ không bao giờ lệch khỏi thứ engine thật sự áp dụng.
const DIFFERENCES = [
  { key:'maxTargets', label:'Số mục chặn được',        free:`${PLANS.free.maxTargets} mục`,  pro:`${PLANS.pro.maxTargets} mục` },
  { key:'appBlocking',label:'Chặn ứng dụng và game Windows', free:false,                     pro:true },
  { key:'lockedMode', label:'Chế độ khóa không tự gỡ được',  free:false,                     pro:true },
  { key:'historyDays',label:'Lịch sử xem lại được',    free:`${PLANS.free.historyDays} ngày`, pro:'Toàn bộ, từ ngày cài' },
];

// Vòng lặp cốt lõi miễn phí vĩnh viễn. Nó là thứ khiến người ta kể cho bạn bè.
const ALWAYS_FREE = [
  'Trọn vòng lặp credit: tập trung → credit → mở khóa',
  'Chặn website qua tiện ích trình duyệt',
  'Tỉ lệ 5 phút = 1 credit, cố định',
  'Dữ liệu nằm trên máy bạn và được mã hóa',
];

function plansFor(lang = 'vi') {
  if (lang !== 'en') return { differences: DIFFERENCES, alwaysFree: ALWAYS_FREE };
  return {
    differences: [
      { key: 'maxTargets',  label: t('en', 'plan.maxTargets'),  free: t('en', 'plan.maxTargetsFree', { n: PLANS.free.maxTargets }), pro: t('en', 'plan.maxTargetsPro', { n: PLANS.pro.maxTargets }) },
      { key: 'appBlocking', label: t('en', 'plan.appBlocking'), free: false, pro: true },
      { key: 'lockedMode',  label: t('en', 'plan.lockedMode'),  free: false, pro: true },
      { key: 'historyDays', label: t('en', 'plan.historyDays'), free: t('en', 'plan.historyFree', { n: PLANS.free.historyDays }),   pro: t('en', 'plan.historyPro') },
    ],
    alwaysFree: [
      'Full credit loop: focus → credits → temporary unlock',
      'Website blocking via browser extension',
      'Fixed 5 minutes = 1 credit rate',
      'Local-first encrypted storage on your device',
    ],
  };
}

const DAY = 86400000;
const RECHECK_DAYS = 14;   // khoảng cách giữa hai lần gọi validate
const GRACE_DAYS = 30;     // mất mạng bao lâu thì vẫn còn là 'pro'

// Bản ghi kích hoạt đang có hiệu lực, do main.cjs đọc từ đĩa và bơm vào.
let record = null;

function load(next) { record = next && typeof next === 'object' ? next : null; }
function stored() { return record; }

// Chuẩn hóa key người dùng dán vào: bỏ khoảng trắng thừa, viết hoa.
function normalizeKey(raw) {
  return String(raw == null ? '' : raw).trim().replace(/\s+/g, '').toUpperCase();
}

// Chỉ kiểm hình dạng, không kiểm tính hợp lệ — điều đó chỉ máy chủ mới biết.
// Polar phát key dạng <PREFIX>-8-4-4-4-12 (hoặc <PREFIX>--... nếu prefix có sẵn dấu '-') hoặc UUID thuần.
function validFormat(raw) {
  return /^([A-Z0-9]{1,16}-+)?[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/.test(normalizeKey(raw));
}

// ─── Link kích hoạt ──────────────────────────────────────────────────────────
const PROTOCOL = 'thebrainproject';

function keyFromUrl(raw) {
  const v = String(raw == null ? '' : raw).trim();
  if (!v.toLowerCase().startsWith(PROTOCOL + '://')) return null;
  let u;
  try { u = new URL(v); } catch { return null; }
  if (u.hostname.toLowerCase() !== 'activate') return null;
  const k = u.searchParams.get('key');
  return validFormat(k) ? normalizeKey(k) : null;
}

// Windows đưa link vào qua argv, lẫn giữa các tham số khác của Electron.
function keyFromArgv(argv) {
  if (!Array.isArray(argv)) return null;
  for (const a of argv) { const k = keyFromUrl(a); if (k) return k; }
  return null;
}

// Chỉ để hiện lên màn hình: giữ phần đầu và khối cuối, giấu phần giữa.
function maskKey(raw) {
  const k = normalizeKey(raw);
  const parts = k.split('-').filter(Boolean);
  if (parts.length === 6) return `${parts[0]}-${parts[1]}-••••-••••-••••-${parts[5]}`;
  if (parts.length === 5) return `${parts[0]}-••••-••••-••••-${parts[4]}`;
  return k.slice(0, 8) + '…';
}

// Bản ghi còn hiệu lực hay không, xét cả thời gian ân hạn khi mất mạng.
function healthy(r, now = Date.now()) {
  if (!r || r.status !== 'active' || !r.key) return false;
  const seen = typeof r.checkedAt === 'number' ? r.checkedAt : 0;
  return now - seen <= GRACE_DAYS * DAY;
}

function tier() {
  const forced = process.env.BRAIN_TIER;
  if (Object.hasOwn(PLANS, forced || '')) return forced;
  if (!SELLING) return 'pro';
  return healthy(record) ? 'pro' : 'free';
}

const limits = () => PLANS[tier()];

// Thứ giao diện được phép nhìn thấy. Không trả key thô ra renderer.
function activation(now = Date.now()) {
  return {
    selling: SELLING,
    tier: tier(),
    hasKey: !!(record && record.key),
    maskedKey: record && record.key ? maskKey(record.key) : null,
    status: record ? record.status : null,
    checkedAt: record ? record.checkedAt || null : null,
    graceDaysLeft: record && typeof record.checkedAt === 'number'
      ? Math.max(0, Math.ceil((record.checkedAt + GRACE_DAYS * DAY - now) / DAY)) : null,
    recheckDays: RECHECK_DAYS,
    graceDays: GRACE_DAYS,
  };
}

// ─── Lớp mạng ────────────────────────────────────────────────────────────────
let transport = (url, init) => fetch(url, init);
function setTransport(fn) {
  transport = typeof fn === 'function' ? fn : (url, init) => fetch(url, init);
}

function instanceName() {
  try { return String(require('node:os').hostname() || 'máy tính').slice(0, 60); }
  catch { return 'máy tính'; }
}

// Trả về một trong ba dạng:
//   { answered:false }                  — không nối được, hoặc máy chủ lỗi. KHÔNG phải phán quyết.
//   { answered:true, http, data }       — máy chủ đã trả lời rõ ràng.
async function call(path, body) {
  let res;
  try {
    res = await transport(`${API}/${path}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'Polar-Version': API_VERSION,
      },
      body: JSON.stringify({ ...body, organization_id: ORGANIZATION_ID }),
      signal: AbortSignal.timeout(TIMEOUT),
    });
  } catch { return { answered: false }; }
  if (res.status >= 500) return { answered: false };
  if (res.status === 204) return { answered: true, http: 204, data: null };
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  if (!data || typeof data !== 'object') return { answered: false };
  return { answered: true, http: res.status, data };
}

function ownedByUs(d) {
  if (!ORGANIZATION_ID) return true;
  if (d && d.organization_id && String(d.organization_id) !== ORGANIZATION_ID) return false;
  return true;
}

// Polar trả lỗi dạng { error, detail } (FastAPI / Pydantic). Dịch những lỗi thường gặp sang tiếng Việt.
function extractErrorText(data) {
  if (!data) return '';
  if (typeof data.detail === 'string') return data.detail;
  if (Array.isArray(data.detail) && data.detail[0]?.msg) return data.detail[0].msg;
  if (typeof data.error === 'string') return data.error;
  return '';
}

function refusal(data, http, lang = 'vi') {
  const msg = extractErrorText(data);
  const raw = msg.toLowerCase();
  if (raw.includes('limit') || raw.includes('maximum')) return t(lang, 'lic.limit');
  if (http === 404 || raw.includes('not found') || raw.includes('does not exist')) return t(lang, 'lic.notFound');
  if (raw.includes('disabled') || raw.includes('revoked')) return t(lang, 'lic.disabled');
  if (raw.includes('expired')) return t(lang, 'lic.expired');
  return msg ? t(lang, 'lic.rejected', { msg }) : t(lang, 'lic.failed');
}

async function verify(key, now = Date.now(), lang = 'vi') {
  if (!validFormat(key))
    return { ok: false, error: t(lang, 'lic.badFormat') };
  const k = normalizeKey(key);
  const r = await call('activate', { key: k, label: instanceName() });
  if (!r.answered)
    return { ok: false, error: t(lang, 'lic.offline') };
  const d = r.data;
  if (r.http >= 400 || !d.id) return { ok: false, error: refusal(d, r.http, lang) };
  if (!ownedByUs(d))
    return { ok: false, error: t(lang, 'lic.wrongOrg') };

  const lk = d.license_key || {};
  const dung = Number(lk.usage), toi_da = Number(lk.limit_activations);
  const slot = Number.isFinite(dung) && Number.isFinite(toi_da) && toi_da > 0
    ? t(lang, 'lic.slot', { used: dung, max: toi_da }) : '';
  return {
    ok: true, wired: true,
    record: { key: k, instanceId: d.id, status: 'active', checkedAt: now },
    message: t(lang, 'lic.activated', { slot }),
  };
}

function needsRecheck(r, now = Date.now()) {
  if (!r || !r.key || r.status !== 'active') return false;
  return now - (typeof r.checkedAt === 'number' ? r.checkedAt : 0) >= RECHECK_DAYS * DAY;
}

// Kiểm lại định kỳ. Quy tắc số một: KHÔNG nối được thì không đụng gì vào bản ghi.
async function revalidate(now = Date.now(), lang = 'vi') {
  const r = record;
  if (!needsRecheck(r, now)) return { changed: false, reason: 'chưa tới hạn' };
  const body = r.instanceId ? { key: r.key, activation_id: r.instanceId } : { key: r.key };
  const res = await call('validate', body);
  if (!res.answered) return { changed: false, reason: 'không nối được' };
  const d = res.data;
  if (res.http >= 200 && res.http < 300 && d.status === 'granted' && ownedByUs(d))
    return { changed: true, record: { ...r, status: 'active', checkedAt: now } };
  return { changed: true, reason: refusal(d, res.http, lang), record: { ...r, status: 'revoked', checkedAt: now } };
}

// Trả lại lượt kích hoạt cho máy chủ khi người dùng gỡ mã khỏi máy này.
async function deactivate() {
  const r = record;
  if (!r || !r.key || !r.instanceId) return { freed: false };
  const res = await call('deactivate', { key: r.key, activation_id: r.instanceId });
  return { freed: !!(res.answered && res.http >= 200 && res.http < 300) };
}

module.exports = {
  PLANS, DIFFERENCES, ALWAYS_FREE, plansFor, SELLING, RECHECK_DAYS, GRACE_DAYS,
  ORGANIZATION_ID, API, API_VERSION, PROTOCOL,
  tier, limits, load, stored, activation,
  verify, revalidate, deactivate, needsRecheck, setTransport,
  normalizeKey, validFormat, maskKey, healthy, keyFromUrl, keyFromArgv,
};
