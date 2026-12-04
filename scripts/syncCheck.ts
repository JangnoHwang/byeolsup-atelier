// 서버 저장 점검: 가짜 Upstash(Redis) + api/sync.ts + cloudSync 두 기기 흉내
// 실행: npm run check:sync
import http from 'node:http';
import { createHash } from 'node:crypto';

// ---------- 가짜 Redis (Upstash REST pipeline) ----------
const kv = new Map<string, any>();
const expires = new Map<string, number>();
function alive(k: string) {
  const e = expires.get(k);
  if (e && Date.now() > e) { kv.delete(k); expires.delete(k); }
  return kv.has(k);
}
function exec(cmd: string[]): any {
  const [name, ...a] = cmd;
  switch (name.toUpperCase()) {
    case 'GET': return alive(a[0]) ? kv.get(a[0]) : null;
    case 'SET': {
      const [k, v, ...opts] = a;
      const up = opts.map((o) => o.toUpperCase());
      if (up.includes('NX') && alive(k)) return null;
      kv.set(k, v); expires.delete(k);
      const px = up.indexOf('PX'); if (px >= 0) expires.set(k, Date.now() + Number(opts[px + 1]));
      const ex = up.indexOf('EX'); if (ex >= 0) expires.set(k, Date.now() + Number(opts[ex + 1]) * 1000);
      return 'OK';
    }
    case 'DEL': { let n = 0; for (const k of a) if (kv.delete(k)) n++; return n; }
    case 'MGET': return a.map((k) => (alive(k) ? kv.get(k) : null));
    case 'EXISTS': return a.filter((k) => alive(k)).length;
    case 'INCR': { const v = Number(alive(a[0]) ? kv.get(a[0]) : 0) + 1; kv.set(a[0], String(v)); return v; }
    case 'HGET': { const h = kv.get(a[0]); return h?.get(a[1]) ?? null; }
    case 'HMGET': { const h = kv.get(a[0]); return a.slice(1).map((f) => h?.get(f) ?? null); }
    case 'HSET': { let h = kv.get(a[0]); if (!h) { h = new Map(); kv.set(a[0], h); } h.set(a[1], a[2]); return 1; }
    case 'HGETALL': { const h = kv.get(a[0]); const out: string[] = []; if (h) for (const [f, v] of h) out.push(f, v); return out; }
    case 'LPUSH': { let l = kv.get(a[0]); if (!l) { l = []; kv.set(a[0], l); } for (const v of a.slice(1)) l.unshift(v); return l.length; }
    case 'LTRIM': { const l = kv.get(a[0]); if (l) kv.set(a[0], l.slice(Number(a[1]), Number(a[2]) + 1)); return 'OK'; }
    case 'LRANGE': { const l = kv.get(a[0]) ?? []; return l.slice(Number(a[1]), Number(a[2]) === -1 ? undefined : Number(a[2]) + 1); }
    default: throw new Error('unknown ' + name);
  }
}
let redisCalls = 0;
const redisServer = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    if (req.headers.authorization !== 'Bearer test-token') { res.statusCode = 401; res.end('{}'); return; }
    const cmds = JSON.parse(body) as string[][];
    redisCalls += cmds.length;
    const out = cmds.map((c) => { try { return { result: exec(c) }; } catch (e) { return { error: String(e) }; } });
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify(out));
  });
});
await new Promise<void>((r) => redisServer.listen(0, r));
const redisPort = (redisServer.address() as any).port;

// 실제 가족 저장소를 건드리지 않도록 저장소 관련 환경 변수를 모두 지운다
for (const name of Object.keys(process.env)) {
  if (name.startsWith('UPSTASH_') || name.includes('KV_REST_API') || name === 'KV_URL') delete process.env[name];
}
process.env.KV_REST_API_URL = `http://127.0.0.1:${redisPort}`; // 실제로는 https 만 받음 → 아래에서 확인 후 바꿈
process.env.KV_REST_API_TOKEN = 'test-token';
process.env.FAMILY_PIN = 'pin-1234-abcd';

const { default: handler } = await import('../api/sync.ts');

// ---------- api/sync.ts 를 http 로 ----------
const apiServer = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', async () => {
    const r: any = {
      status(c: number) { res.statusCode = c; return r; },
      setHeader(n: string, v: string) { res.setHeader(n, v); },
      json(d: unknown) { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(d)); },
      end(b?: string) { res.end(b); },
    };
    let parsed: unknown = body;
    try { parsed = JSON.parse(body); } catch { /* 그대로 */ }
    await handler({ method: req.method, headers: req.headers as any, body: parsed, socket: { remoteAddress: '127.0.0.1' } }, r);
  });
});
await new Promise<void>((r) => apiServer.listen(0, r));
const apiPort = (apiServer.address() as any).port;
const API = `http://127.0.0.1:${apiPort}/api/sync`;

let failures = 0;
function check(name: string, ok: boolean, extra?: unknown) {
  console.log(`${ok ? '통과' : '실패'} — ${name}${ok ? '' : ' ' + JSON.stringify(extra)}`);
  if (!ok) failures++;
}
async function call(body: unknown, pin = 'pin-1234-abcd', ip?: string) {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'x-family-pin': pin };
  if (ip) headers['x-forwarded-for'] = ip;
  const res = await fetch(API, { method: 'POST', headers, body: JSON.stringify(body) });
  return { status: res.status, data: (await res.json().catch(() => ({}))) as any };
}

// 저장소 주소가 https 가 아니면 '연결 안 됨'으로 본다
{
  const r = await call({ action: 'status' });
  check('https 가 아닌 저장소 주소는 거절(NO_STORAGE)', r.status === 503 && r.data.error.code === 'NO_STORAGE', r);
}
// 테스트용으로 http 를 허용하도록 fetch 를 가로챈다: https://fake-redis → http://127.0.0.1
process.env.KV_REST_API_URL = 'https://fake-redis.test';
const realFetch = globalThis.fetch;
globalThis.fetch = ((input: any, init?: any) => {
  const url = String(input);
  if (url.startsWith('https://fake-redis.test')) return realFetch(url.replace('https://fake-redis.test', `http://127.0.0.1:${redisPort}`), init);
  return realFetch(input, init);
}) as typeof fetch;

// ---------- API 직접 점검 ----------
{
  const bad = await call({ action: 'manifest' }, 'wrong');
  check('틀린 PIN → 401', bad.status === 401, bad);
  const none = await call({ action: 'manifest' }, '');
  check('PIN 없음 → 401', none.status === 401, none);
  const ok = await call({ action: 'status' });
  check('맞는 PIN → 200', ok.status === 200, ok);
  const badKey = await call({ action: 'put', key: '../etc', baseRev: 0, hash: 'a'.repeat(64), data: '{}' });
  check('이상한 항목 이름 → 400', badKey.status === 400, badKey);
  const h = 'b'.repeat(64);
  const p1 = await call({ action: 'put', key: 'book:t1', baseRev: 0, hash: h, data: '{"title":"one"}' });
  check('새 항목 올리기 → rev 1', p1.status === 200 && p1.data.rev === 1, p1);
  const p2 = await call({ action: 'put', key: 'book:t1', baseRev: 0, hash: h, data: '{"title":"two"}' });
  check('옛 판 번호로 덮어쓰기 → 409', p2.status === 409 && p2.data.rev === 1, p2);
  const p3 = await call({ action: 'put', key: 'book:t1', baseRev: 1, hash: h, data: '{"title":"three"}' });
  check('맞는 판 번호 → rev 2', p3.status === 200 && p3.data.rev === 2, p3);
  const hist = exec(['LRANGE', 'bs1:h:book:t1', '0', '-1']);
  check('직전 판이 보관함에', hist.length === 1 && JSON.parse(hist[0]).data === '{"title":"one"}', hist);
  const notJson = await call({ action: 'put', key: 'book:t2', baseRev: 0, hash: h, data: 'not json' });
  check('JSON 아닌 내용 → 400', notJson.status === 400, notJson);
  const img = 'data:image/png;base64,' + Buffer.from('x'.repeat(5000)).toString('base64');
  const ih = createHash('sha256').update(img).digest('hex');
  const wrongHash = await call({ action: 'imgPut', hash: 'c'.repeat(64), data: img });
  check('그림 이름(해시)이 틀리면 → 400', wrongHash.status === 400, wrongHash);
  const notImg = await call({ action: 'imgPut', hash: createHash('sha256').update('data:text/html;base64,AAAA').digest('hex'), data: 'data:text/html;base64,AAAA' });
  check('그림이 아닌 data → 400', notImg.status === 400, notImg);
  const ip = await call({ action: 'imgPut', hash: ih, data: img });
  check('그림 올리기 → 200', ip.status === 200, ip);
  const has = await call({ action: 'imgHas', hashes: [ih, 'd'.repeat(64)] });
  check('그림 있는지 확인', has.data.present?.length === 1 && has.data.present[0] === ih, has);
  const ig = await call({ action: 'imgGet', hash: ih });
  check('그림 받기', ig.data.data === img);
  const del = await call({ action: 'put', key: 'book:t1', baseRev: 2, hash: h, deleted: true });
  const man = await call({ action: 'manifest' });
  const t1 = man.data.items.find((i: any) => i.k === 'book:t1');
  check('지우기 → 표시(d) 남음, 내용은 보관함', del.status === 200 && t1?.d === true && exec(['LRANGE', 'bs1:h:book:t1', '0', '-1']).length === 2, { del, t1 });
  // PIN 실패 제한 (다른 주소로 시험)
  for (let i = 0; i < 3; i++) await call({ action: 'status' }, 'nope' + i, '10.0.0.7');
  const okAfter = await call({ action: 'status' }, 'pin-1234-abcd', '10.0.0.7');
  check('맞히면 그 주소의 틀린 횟수를 지움', okAfter.status === 200 && exec(['GET', 'bs1:fail:10.0.0.7']) === null, exec(['GET', 'bs1:fail:10.0.0.7']));
  for (let i = 0; i < 10; i++) await call({ action: 'status' }, 'nope' + i, '10.0.0.8');
  const locked = await call({ action: 'status' }, 'pin-1234-abcd', '10.0.0.8');
  check('10번 틀리면 맞는 PIN 도 15분 막힘 → 429', locked.status === 429, locked);
  const other = await call({ action: 'status' }, 'pin-1234-abcd', '10.0.0.9');
  check('다른 주소는 그대로 됨', other.status === 200, other);
  const allCount = Number(exec(['GET', 'bs1:failall']));
  check('모든 주소 합계도 셈', allCount >= 13, allCount);
  kv.delete('bs1:failall');
  // AI 주소(api/gemini.ts)로 맞혀 봐도 같은 횟수에 들어간다
  process.env.GEMINI_API_KEY = 'test-key';
  const { default: geminiHandler } = await import('../api/gemini.ts');
  const fakeRes: any = { status() { return fakeRes; }, setHeader() {}, json() {}, end() {} };
  await geminiHandler({ method: 'POST', headers: { 'x-family-pin': 'wrong', 'x-forwarded-for': '10.0.0.20' }, body: {} }, fakeRes);
  check('AI 주소로 틀려도 같은 저장소 횟수에 기록', exec(['GET', 'bs1:fail:10.0.0.20']) === '1', exec(['GET', 'bs1:fail:10.0.0.20']));
  kv.delete('bs1:failall');
  // 깨끗이
  for (const k of [...kv.keys()]) if (k.startsWith('bs1:')) kv.delete(k);
}

// ---------- 두 기기 흉내 ----------
class MemStorage {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, String(v)); }
  removeItem(k: string) { this.m.delete(k); }
}
const g = globalThis as any;
g.window = { localStorage: new MemStorage(), setTimeout, clearTimeout, location: { protocol: 'http:', hostname: 'localhost' } };

const sync = await import('../src/services/cloudSync.ts');
const sample = await import('../src/data/sampleData.ts');
const storage = await import('../src/services/storage.ts');
const extraMod = await import('../src/services/extraStorage.ts');

interface Device { name: string; ls: MemStorage; snap: any }
function newDevice(name: string): Device {
  return {
    name,
    ls: new MemStorage(),
    snap: {
      books: sample.SAMPLE_BOOKS.map((b: any) => storage.normalizeBook(JSON.parse(JSON.stringify(b)))),
      characters: JSON.parse(JSON.stringify(sample.SAMPLE_CHARACTERS)),
      worlds: JSON.parse(JSON.stringify(sample.SAMPLE_WORLDS)),
      lessonProgress: {},
      extras: extraMod.normalizeExtras({}),
    },
  };
}
async function runSync(d: Device, confirm?: (t: string[]) => boolean) {
  g.window.localStorage = d.ls;
  const res = await sync.runCloudSync({
    settings: { familyPin: 'pin-1234-abcd', familyProxyBaseUrl: `http://127.0.0.1:${apiPort}` },
    getSnapshot: () => d.snap,
    confirmDeletes: confirm,
    applyRemote: async (ops: any[]) => {
      const applied = new Set<string>();
      for (const op of ops) {
        const listName = op.kind === 'book' ? 'books' : op.kind === 'char' ? 'characters' : op.kind === 'world' ? 'worlds' : null;
        if (listName) {
          const cur = d.snap[listName].find((x: any) => x.id === op.id);
          if (cur !== op.expected) continue;
          d.snap = { ...d.snap, [listName]: op.value === null ? d.snap[listName].filter((x: any) => x.id !== op.id) : cur ? d.snap[listName].map((x: any) => (x.id === op.id ? op.value : x)) : [op.value, ...d.snap[listName]] };
        } else if (op.kind === 'lesson') {
          if (d.snap.lessonProgress[op.id] !== op.expected) continue;
          const lp = { ...d.snap.lessonProgress };
          if (op.value === null) delete lp[op.id]; else lp[op.id] = op.value;
          d.snap = { ...d.snap, lessonProgress: lp };
        } else if (op.kind === 'extra') {
          if (d.snap.extras[op.id] !== op.expected) continue;
          d.snap = { ...d.snap, extras: { ...d.snap.extras, [op.id]: op.value } };
        }
        applied.add(op.key);
      }
      return applied;
    },
  });
  return res;
}
function makeBook(id: string, text: string, updatedAt: string, imageUrl?: string) {
  return storage.normalizeBook({ id, title: `책 ${id}`, pages: [{ id: `${id}-p1`, pageNumber: 1, text, sceneDescription: '', imagePrompt: '', narrationNote: '', imageUrl }], createdAt: '2026-12-01T00:00:00.000Z', updatedAt });
}
const bigImage = 'data:image/png;base64,' + Buffer.from('y'.repeat(60000)).toString('base64');

const A = newDevice('PC');
const B = newDevice('휴대폰');

A.snap.books = [makeBook('book-x', '처음 쓴 글', '2026-12-05T01:00:00.000Z', bigImage), ...A.snap.books];
A.snap.extras = { ...A.snap.extras, daily: [{ id: 'd1', date: '2026-12-05', kind: 'prompt', prompt: 'p', text: 'PC 10분', createdAt: '2026-12-05T01:00:00.000Z' }] };
let r = await runSync(A);
check('A 첫 맞추기: 샘플+새 책 올림, 그림 1장', r.pushed > 0 && r.imagesUploaded === 1, r);

r = await runSync(B);
const bx = B.snap.books.find((b: any) => b.id === 'book-x');
check('B: 새 책을 받아옴(그림까지)', r.pulled >= 1 && bx?.pages[0].text === '처음 쓴 글' && bx?.pages[0].imageUrl === bigImage, r);
check('B: 샘플은 같아서 부딪침 없음', r.conflicts === 0, r);
check('B: 쓰기 기록도 받아옴', B.snap.extras.daily.length === 1, B.snap.extras.daily);

r = await runSync(A);
check('A 다시 맞추기: 바뀐 것 없음', r.pushed === 0 && r.pulled === 0 && r.conflicts === 0, r);
r = await runSync(B);
check('B 다시 맞추기: 바뀐 것 없음', r.pushed === 0 && r.pulled === 0 && r.conflicts === 0, r);

// 한쪽만 고침
B.snap.books = B.snap.books.map((b: any) => (b.id === 'book-x' ? { ...b, updatedAt: '2026-12-05T02:00:00.000Z', pages: b.pages.map((p: any) => ({ ...p, text: '휴대폰에서 고친 글' })) } : b));
r = await runSync(B);
check('B 고친 것 올림', r.pushed === 1, r);
r = await runSync(A);
check('A: B가 고친 글 받아옴', A.snap.books.find((b: any) => b.id === 'book-x').pages[0].text === '휴대폰에서 고친 글', r);

// 두 기기에서 동시에 고침 → 부딪침
A.snap.books = A.snap.books.map((b: any) => (b.id === 'book-x' ? { ...b, updatedAt: '2026-12-05T03:00:00.000Z', pages: b.pages.map((p: any) => ({ ...p, text: 'PC 판 (먼저)' })) } : b));
B.snap.books = B.snap.books.map((b: any) => (b.id === 'book-x' ? { ...b, updatedAt: '2026-12-05T04:00:00.000Z', pages: b.pages.map((p: any) => ({ ...p, text: '휴대폰 판 (나중)' })) } : b));
A.snap.extras = { ...A.snap.extras, daily: [{ id: 'd2', date: '2026-12-05', kind: 'prompt', prompt: 'p', text: 'PC 두 번째', createdAt: '2026-12-05T03:00:00.000Z' }, ...A.snap.extras.daily] };
B.snap.extras = { ...B.snap.extras, daily: [{ id: 'd3', date: '2026-12-05', kind: 'copy', prompt: 'p', text: '휴대폰 필사', createdAt: '2026-12-05T04:00:00.000Z' }, ...B.snap.extras.daily] };
r = await runSync(A);
check('A 먼저 올림', r.pushed === 2 && r.conflicts === 0, r);
r = await runSync(B);
const bBook = B.snap.books.find((b: any) => b.id === 'book-x');
check('B: 부딪침 2개(책·쓰기 기록)', r.conflicts === 2, r);
check('B: 최근 것(휴대폰 판)을 씀', bBook.pages[0].text === '휴대폰 판 (나중)', bBook.pages[0]);
check('B: 밀린 PC 판은 판본에 보관', (bBook.versions ?? []).some((v: any) => v.label.includes('다른 기기') && v.pages[0].text === 'PC 판 (먼저)'), bBook.versions);
check('B: 쓰기 기록은 둘 다 남음', B.snap.extras.daily.length === 3, B.snap.extras.daily.map((d: any) => d.id));
check('B: 그림은 그대로', bBook.pages[0].imageUrl === bigImage);
r = await runSync(A);
const aBook = A.snap.books.find((b: any) => b.id === 'book-x');
check('A: 합친 결과 받아옴', aBook.pages[0].text === '휴대폰 판 (나중)' && (aBook.versions ?? []).length === 1 && A.snap.extras.daily.length === 3, r);
const histX = exec(['LRANGE', 'bs1:h:book:book-x', '0', '-1']);
check('서버 보관함에 직전 판들', histX.length >= 3, histX.length);
r = await runSync(A); const r2 = await runSync(B);
check('그다음은 조용함', r.pushed + r.pulled + r.conflicts + r2.pushed + r2.pulled + r2.conflicts === 0, { r, r2 });

// 반대: 이 기기 쪽이 밀리는 경우 → 서버 보관함에 stash
A.snap.books = A.snap.books.map((b: any) => (b.id === 'book-x' ? { ...b, updatedAt: '2026-12-05T06:00:00.000Z', pages: b.pages.map((p: any) => ({ ...p, text: 'PC 나중 판' })) } : b));
B.snap.books = B.snap.books.map((b: any) => (b.id === 'book-x' ? { ...b, updatedAt: '2026-12-05T05:00:00.000Z', pages: b.pages.map((p: any) => ({ ...p, text: '휴대폰 먼저 판' })) } : b));
await runSync(A);
const before = exec(['LRANGE', 'bs1:h:book:book-x', '0', '-1']).length;
r = await runSync(B);
const bBook2 = B.snap.books.find((b: any) => b.id === 'book-x');
check('B 가 밀림: 서버(PC) 판을 쓰고 B 판은 판본에', bBook2.pages[0].text === 'PC 나중 판' && bBook2.versions.some((v: any) => v.pages[0].text === '휴대폰 먼저 판'), bBook2);
const histAfter = exec(['LRANGE', 'bs1:h:book:book-x', '0', '-1']);
check('밀린 B 판이 서버 보관함에도 통째로(그림 이름표 포함)', histAfter.some((h: string) => JSON.parse(h).conflict === true && JSON.parse(h).data.includes('휴대폰 먼저 판') && JSON.parse(h).data.includes('bsimg:')), { before, after: histAfter.length });
await runSync(A); await runSync(B);

// 지우기
B.snap.books = B.snap.books.filter((b: any) => b.id !== 'book-x');
r = await runSync(B);
check('B 에서 지움 → 서버에 지움 표시', r.pushed === 1, r);
r = await runSync(A);
check('A: 그 책도 지워짐', !A.snap.books.some((b: any) => b.id === 'book-x') && r.removedHere === 1, r);

// 큰 지우기 막기
for (const id of ['k1', 'k2', 'k3']) A.snap.books = [makeBook(id, 't', '2026-12-05T07:00:00.000Z'), ...A.snap.books];
await runSync(A); await runSync(B);
B.snap.books = B.snap.books.filter((b: any) => !['k1', 'k2', 'k3'].includes(b.id));
r = await runSync(B); // 자동(확인 함수 없음)
check('자동 맞추기는 책 3권 지우기를 미룸', r.heldDeletes === 3 && r.pushed === 0, r);
r = await runSync(A);
check('그동안 A 의 책은 그대로', ['k1', 'k2', 'k3'].every((id) => A.snap.books.some((b: any) => b.id === id)), r);
r = await runSync(B, () => true);
check('직접 맞추기에서 확인하면 지움', r.pushed === 3, r);
r = await runSync(A, () => true);
check('A 도 지워짐', !A.snap.books.some((b: any) => ['k1', 'k2', 'k3'].includes(b.id)), r);

// 백업 불러오기 뒤(기록 잊기) → 서버 글을 지우지 않음
A.snap.books = [makeBook('keep', '남아야 함', '2026-12-05T08:00:00.000Z'), ...A.snap.books];
await runSync(A); await runSync(B);
g.window.localStorage = B.ls; sync.forgetSyncHistory();
B.snap.books = B.snap.books.filter((b: any) => b.id !== 'keep');
r = await runSync(B);
check('기록을 잊은 기기는 지우지 않고 다시 받아옴', B.snap.books.some((b: any) => b.id === 'keep'), r);

// 맞추는 사이 고친 글은 덮어쓰지 않음
A.snap.books = A.snap.books.map((b: any) => (b.id === 'keep' ? { ...b, updatedAt: '2026-12-05T09:00:00.000Z', pages: b.pages.map((p: any) => ({ ...p, text: 'A 가 고침' })) } : b));
await runSync(A);
const origGet = B.snap;
let editedDuring = false;
g.window.localStorage = B.ls;
const res = await sync.runCloudSync({
  settings: { familyPin: 'pin-1234-abcd', familyProxyBaseUrl: `http://127.0.0.1:${apiPort}` },
  getSnapshot: () => origGet,
  applyRemote: async (ops: any[]) => {
    // 받기 직전에 사용자가 고친 것처럼 값 바꿈 → 같은 객체가 아니므로 건너뛰어야 함
    B.snap = { ...B.snap, books: B.snap.books.map((b: any) => (b.id === 'keep' ? { ...b } : b)) };
    editedDuring = true;
    const applied = new Set<string>();
    for (const op of ops) if (op.kind === 'book' && B.snap.books.find((b: any) => b.id === op.id) === op.expected) applied.add(op.key);
    return applied;
  },
});
check('맞추는 사이 고친 책은 건너뛰고 다음으로 미룸', editedDuring && res.postponed >= 1 && res.pulled === 0, res);

console.log(`\n레디스 명령 ${redisCalls}번`);
console.log(failures === 0 ? '모두 통과' : `실패 ${failures}개`);
redisServer.close(); apiServer.close();
process.exit(failures === 0 ? 0 : 1);
