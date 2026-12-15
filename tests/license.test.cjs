const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../src/license.cjs');

const KEY = 'BRAIN-1A2B3C4D-5E6F-7A8B-9C0D-1E2F3A4B5C6D';
const BARE_KEY = '1A2B3C4D-5E6F-7A8B-9C0D-1E2F3A4B5C6D';
const DAY = 86400000;

test.afterEach(() => L.load(null));

test('đã bật bán: không bản quyền là free, bản quyền còn hiệu lực là pro', () => {
  const saved = process.env.BRAIN_TIER;
  delete process.env.BRAIN_TIER;
  try {
    assert.equal(L.SELLING, true);
    L.load(null);
    assert.equal(L.tier(), 'free');
    assert.equal(L.limits().appBlocking, false);
    assert.equal(L.limits().lockedMode, false);

    L.load({ key: KEY, status: 'active', checkedAt: Date.now() });
    assert.equal(L.tier(), 'pro');
    assert.equal(L.limits().appBlocking, true);
    assert.equal(L.limits().lockedMode, true);
  } finally { if (saved === undefined) delete process.env.BRAIN_TIER; else process.env.BRAIN_TIER = saved; }
});

test('hết hạn ân hạn thì tụt về free, nhưng hạn mức Free vẫn còn nguyên vòng lặp cốt lõi', () => {
  const saved = process.env.BRAIN_TIER;
  delete process.env.BRAIN_TIER;
  try {
    L.load({ key: KEY, status: 'active', checkedAt: Date.now() - 31 * DAY });
    assert.equal(L.tier(), 'free', 'quá 30 ngày không xác minh được thì hết hiệu lực');
    assert.ok(L.limits().maxTargets >= 5, 'bản Free vẫn chặn được ít nhất 5 mục');
    assert.ok(L.limits().historyDays >= 7, 'bản Free vẫn xem lại được ít nhất 7 ngày');
  } finally { if (saved === undefined) delete process.env.BRAIN_TIER; else process.env.BRAIN_TIER = saved; }
});

test('bảng so sánh chỉ liệt kê hạn mức mà engine thật sự đọc', () => {
  const keys = L.DIFFERENCES.map(d => d.key);
  assert.deepEqual(keys, ['maxTargets', 'appBlocking', 'lockedMode', 'historyDays']);
  for (const k of keys) {
    assert.ok(Object.hasOwn(L.PLANS.free, k), `PLANS.free thiếu ${k}`);
    assert.ok(Object.hasOwn(L.PLANS.pro, k), `PLANS.pro thiếu ${k}`);
  }
  for (const k of Object.keys(L.PLANS.pro)) {
    assert.ok(keys.includes(k), `${k} có trong PLANS nhưng không có dòng nào trong bảng so sánh`);
  }
});

test('hai bậc thật sự khác nhau ở cả bốn hạn mức', () => {
  for (const d of L.DIFFERENCES) {
    assert.notDeepEqual(L.PLANS.free[d.key], L.PLANS.pro[d.key], `${d.key} giống nhau ở cả hai bậc`);
  }
});

test('BRAIN_TIER ép được cả hai bậc, giá trị rác bị bỏ qua', () => {
  const saved = process.env.BRAIN_TIER;
  try {
    L.load({ key: KEY, status: 'active', checkedAt: Date.now() });
    process.env.BRAIN_TIER = 'free';
    assert.equal(L.tier(), 'free');
    assert.equal(L.limits().maxTargets, 5);
    assert.equal(L.limits().historyDays, 7);
    process.env.BRAIN_TIER = 'pro';
    assert.equal(L.tier(), 'pro');
    for (const rac of ['rác', '', 'PRO', 'undefined', '0']) {
      process.env.BRAIN_TIER = rac;
      assert.equal(L.tier(), 'pro');
    }
    L.load(null);
    for (const rac of ['rác', '', 'PRO', 'undefined', '0']) {
      process.env.BRAIN_TIER = rac;
      assert.equal(L.tier(), 'free');
    }
  } finally {
    if (saved === undefined) delete process.env.BRAIN_TIER; else process.env.BRAIN_TIER = saved;
  }
});

test('định dạng mã: nhận key Polar có prefix (1 hoặc 2 dấu gạch) hoặc UUID thuần, bỏ khoảng trắng, không phân biệt hoa thường', () => {
  assert.ok(L.validFormat(KEY));
  assert.ok(L.validFormat('BRAIN--DBE7AFD4-D659-434F-9A82-A564DB3BC7BD'));
  assert.ok(L.validFormat(BARE_KEY));
  assert.ok(L.validFormat('  ' + KEY.toLowerCase() + '  '));
  assert.equal(L.normalizeKey(' brain-1a2b3c4d-5e6f-7a8b-9c0d-1e2f3a4b5c6d '), KEY);
  assert.match(L.maskKey('BRAIN--DBE7AFD4-D659-434F-9A82-A564DB3BC7BD'), /^BRAIN-DBE7AFD4-•+-•+-•+-A564DB3BC7BD$/);
  for (const xau of ['', 'abc', KEY.slice(0, -1), KEY + 'X', BARE_KEY.replace(/-/g, ''), 'BRAIN-ZZZZZZZZ-5E6F-7A8B-9C0D-1E2F3A4B5C6D', null, undefined, 42]) {
    assert.equal(L.validFormat(xau), false, `phải từ chối ${JSON.stringify(xau)}`);
  }
});

test('mã hiện lên màn hình luôn bị che phần giữa', () => {
  const masked = L.maskKey(KEY);
  assert.match(masked, /^BRAIN-1A2B3C4D-•+-•+-•+-1E2F3A4B5C6D$/);
  assert.ok(!masked.includes('5E6F'), 'không được lộ khối giữa');
  const maskedBare = L.maskKey(BARE_KEY);
  assert.match(maskedBare, /^1A2B3C4D-•+-•+-•+-1E2F3A4B5C6D$/);
});

test('activation() không bao giờ trả mã thô ra giao diện', () => {
  L.load({ key: KEY, status: 'active', checkedAt: Date.now() });
  const a = L.activation();
  assert.equal(JSON.stringify(a).includes(KEY), false, 'mã thô lọt ra renderer');
  assert.equal(a.hasKey, true);
  assert.match(a.maskedKey, /•/);
});

test('ân hạn 30 ngày khi mất mạng, quá hạn thì hết hiệu lực', () => {
  const now = Date.now();
  assert.equal(L.healthy({ key: KEY, status: 'active', checkedAt: now }, now), true);
  assert.equal(L.healthy({ key: KEY, status: 'active', checkedAt: now - 29 * DAY }, now), true);
  assert.equal(L.healthy({ key: KEY, status: 'active', checkedAt: now - 31 * DAY }, now), false);
  assert.equal(L.healthy({ key: KEY, status: 'expired', checkedAt: now }, now), false);
  assert.equal(L.healthy({ status: 'active', checkedAt: now }, now), false);
  assert.equal(L.healthy(null, now), false);
});

test('graceDaysLeft đếm ngược đúng', () => {
  const now = Date.now();
  L.load({ key: KEY, status: 'active', checkedAt: now - 10 * DAY });
  assert.equal(L.activation(now).graceDaysLeft, 20);
  L.load({ key: KEY, status: 'active', checkedAt: now - 40 * DAY });
  assert.equal(L.activation(now).graceDaysLeft, 0);
});

// ─── Cổng thanh toán Polar ───────────────────────────────────────────────────
function gia(body, status = 200) {
  const calls = [];
  L.setTransport(async (url, init) => {
    calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    return { status, json: async () => body };
  });
  return calls;
}
function mangHong(loi = new Error('ECONNREFUSED')) {
  L.setTransport(async () => { throw loi; });
}
const OK_ACTIVATE = {
  id: 'act-abc-123',
  organization_id: L.ORGANIZATION_ID,
  key: KEY,
  label: 'MAY-CUA-TOI',
  license_key: { status: 'granted', usage: 1, limit_activations: 3 },
};

test.afterEach(() => L.setTransport(null));

test('bật SELLING phải có ORGANIZATION_ID của Polar', () => {
  if (L.SELLING) assert.ok(L.ORGANIZATION_ID && L.ORGANIZATION_ID.length > 10, 'đã bật bán nhưng ORGANIZATION_ID còn trống');
});

test('verify() từ chối mã sai định dạng trước khi gọi mạng', async () => {
  const calls = gia(OK_ACTIVATE);
  const xau = await L.verify('không-phải-mã');
  assert.equal(xau.ok, false);
  assert.match(xau.error, /định dạng/);
  assert.equal(calls.length, 0);
});

test('verify() kích hoạt được qua Polar API: chuẩn hóa mã, lưu activation id, không gửi gì thừa', async () => {
  const calls = gia(OK_ACTIVATE);
  const r = await L.verify(KEY.toLowerCase());
  assert.equal(r.ok, true);
  assert.equal(r.wired, true);
  assert.equal(r.record.key, KEY);
  assert.equal(r.record.instanceId, 'act-abc-123');
  assert.equal(r.record.status, 'active');
  assert.match(r.message, /1 trên 3/);

  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/v1\/customer-portal\/license-keys\/activate$/);
  assert.equal(calls[0].headers['Polar-Version'], '2026-10');
  assert.equal(calls[0].body.key, KEY);
  assert.equal(calls[0].body.organization_id, L.ORGANIZATION_ID);
  assert.deepEqual(Object.keys(calls[0].body).sort(), ['key', 'label', 'organization_id']);
});

test('verify() dịch lỗi của Polar và luôn kèm cách xử lý', async () => {
  for (const [status, body, mong] of [
    [400, { detail: 'License key activation limit reached' }, /hết lượt kích hoạt/],
    [404, { detail: 'License key does not exist' }, /Không tìm thấy mã/],
    [400, { detail: 'License key has been disabled' }, /vô hiệu hóa/],
    [400, { detail: 'License key is expired' }, /hết hạn/],
  ]) {
    gia(body, status);
    const r = await L.verify(KEY);
    assert.equal(r.ok, false);
    assert.match(r.error, mong);
  }
});

test('verify() từ chối mã thuộc organization khác', async () => {
  gia({ ...OK_ACTIVATE, organization_id: '00000000-0000-0000-0000-000000000000' });
  const r = await L.verify(KEY);
  assert.equal(r.ok, false);
  assert.match(r.error, /sản phẩm khác/);
});

test('mất mạng lúc kích hoạt: báo lỗi rõ ràng, không giả vờ đã kích hoạt', async () => {
  mangHong();
  const r = await L.verify(KEY);
  assert.equal(r.ok, false);
  assert.match(r.error, /Không nối được/);
  assert.equal(r.record, undefined);
});

test('máy chủ lỗi 500 không phải là phán quyết mã sai', async () => {
  gia({ detail: 'server exploded' }, 503);
  const r = await L.verify(KEY);
  assert.equal(r.ok, false);
  assert.match(r.error, /Không nối được/);
});

test('revalidate() chỉ gọi mạng khi tới hạn hai tuần', async () => {
  const now = Date.now();
  const calls = gia({ status: 'granted', organization_id: L.ORGANIZATION_ID });

  L.load({ key: KEY, instanceId: 'act-abc-123', status: 'active', checkedAt: now - 13 * DAY });
  assert.equal(L.needsRecheck(L.stored(), now), false);
  assert.equal((await L.revalidate(now)).changed, false);
  assert.equal(calls.length, 0);

  L.load({ key: KEY, instanceId: 'act-abc-123', status: 'active', checkedAt: now - 15 * DAY });
  const r = await L.revalidate(now);
  assert.equal(r.changed, true);
  assert.equal(r.record.status, 'active');
  assert.equal(r.record.checkedAt, now);
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/v1\/customer-portal\/license-keys\/validate$/);
  assert.equal(calls[0].headers['Polar-Version'], '2026-10');
  assert.equal(calls[0].body.activation_id, 'act-abc-123');
});

test('QUY TẮC SỐ MỘT: mất mạng lúc kiểm lại KHÔNG được hạ bậc người đã trả tiền', async () => {
  const now = Date.now();
  const cu = { key: KEY, instanceId: 'act-abc-123', status: 'active', checkedAt: now - 20 * DAY };

  for (const hong of [() => mangHong(), () => gia({ detail: 'gateway down' }, 502)]) {
    hong();
    L.load({ ...cu });
    const r = await L.revalidate(now);
    assert.equal(r.changed, false);
    assert.equal(L.stored().status, 'active');
    assert.equal(L.stored().checkedAt, cu.checkedAt);
  }
});

test('máy chủ nói mã không còn hợp lệ thì thu hồi, và revoked không phải là active', async () => {
  const now = Date.now();
  gia({ status: 'revoked' }, 200);
  L.load({ key: KEY, instanceId: 'act-abc-123', status: 'active', checkedAt: now - 20 * DAY });
  const r = await L.revalidate(now);
  assert.equal(r.changed, true);
  assert.equal(r.record.status, 'revoked');
  assert.equal(L.healthy(r.record, now), false);
});

test('gỡ mã trả lại lượt kích hoạt cho máy chủ (hỗ trợ 204 No Content)', async () => {
  const calls = gia(null, 204);
  L.load({ key: KEY, instanceId: 'act-abc-123', status: 'active', checkedAt: Date.now() });
  const r = await L.deactivate();
  assert.equal(r.freed, true);
  assert.match(calls[0].url, /\/v1\/customer-portal\/license-keys\/deactivate$/);
  assert.equal(calls[0].headers['Polar-Version'], '2026-10');
  assert.equal(calls[0].body.activation_id, 'act-abc-123');
});

test('gỡ mã không bao giờ bị mạng chặn lại', async () => {
  mangHong();
  L.load({ key: KEY, instanceId: 'act-abc-123', status: 'active', checkedAt: Date.now() });
  const r = await L.deactivate();
  assert.equal(r.freed, false);
});

test('mã chưa xác minh không tự biến thành pro khi bật bán', () => {
  const now = Date.now();
  L.load({ key: KEY, status: 'unverified', checkedAt: now });
  assert.equal(L.healthy(L.stored(), now), false);
});
