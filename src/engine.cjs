const crypto = require('node:crypto');
const {tier,limits,activation,DIFFERENCES,ALWAYS_FREE,plansFor} = require('./license.cjs');
const {LANGUAGES, normalizeLang, t} = require('./i18n.js');
const RATIO = 5;                    // 5 phút tập trung = 1 credit
const PACKS = [1, 5, 10, 15, 30];   // các gói phút có thể đổi
const VERSION = 8;
const IDLE_CHOICES = [120, 300, 600, 900];

// Chạm ngưỡng không hoạt động thì CẢNH BÁO trước, chờ ngần này giây rồi mới huỷ.
// Trước 0.8.0 phiên bị huỷ ngay và im lặng — đọc một bài dài trên màn hình năm phút
// không chạm chuột là mất cả phiên, mà chỉ biết sau khi đã mất.
// Chạm phím bất kỳ là ngưỡng của Windows tự về 0 và cảnh báo tự tắt; không cần nút nào.
const IDLE_GRACE_MS = 60000;

// Hai loại phiên. Khác nhau ở chỗ MÁY KIỂM CHỨNG BẰNG GÌ, không phải ở lời khai.
//   'onscreen' — bạn hứa ngồi ở máy. Kiểm bằng thao tác bàn phím/chuột.
//   'away'     — bạn rời máy làm việc khác. Kiểm bằng MÀN HÌNH BỊ KHOÁ.
//
// Vì sao không có nút "tôi đang làm việc ngoài máy" giữa phiên: lời khai không kiểm
// chứng được sẽ in ra credit, và nó xuất hiện đúng lúc người dùng đang bị cám dỗ —
// tức đúng bề mặt hợp lý hoá mà cả phần mềm này tồn tại để dẹp bỏ. Chọn loại phiên
// phải nằm ở LÚC BẮT ĐẦU, trước khi biết mình sẽ thèm gì.
const SESSION_MODES = ['onscreen', 'away'];

// Bấm X thì làm gì. CỐ Ý không có giá trị mặc định:
//   undefined — chưa hỏi bao giờ. Lần đóng đầu tiên sẽ hỏi.
//   'tray'    — thu nhỏ xuống khay, ứng dụng vẫn chạy.
//   'quit'    — thoát hẳn.
//
// Dùng chính sự VẮNG MẶT của giá trị làm trạng thái "chưa hỏi" nên không phải nâng
// VERSION của dữ liệu: người đang dùng bản cũ nâng cấp lên sẽ được hỏi ở lần đóng đầu,
// đúng như người mới cài.
const CLOSE_ACTIONS = ['tray', 'quit'];

// Bắt đầu phiên ngoài máy rồi có ngần này thời gian để khoá màn hình (Win+L).
// Không khoá thì phiên huỷ — nếu không, "ngoài máy" lại thành lời khai suông.
const AWAY_ARM_MS = 60000;
const THEMES = ['system', 'light', 'dark'];
const DEFAULT_PRESETS = [25, 50, 90];
// Quà cho lần chạy đầu tiên, để người dùng mới có sẵn ít thời gian dùng khi cần gấp.
// Cố tình KHÔNG nằm trong initial(): reset dữ liệu phải về 0, nếu không xóa-rồi-cài-lại
// trở thành cách kiếm credit vô hạn.
const WELCOME_CREDITS = 15;
const MAX_PRESETS = 4;
const LOCK_PACKS = [30, 60, 120, 240];   // số phút khóa có thể chọn
const MAX_LOCK_MINUTES = 720;            // trần 12 tiếng: khóa lỡ tay không được biến thành thảm họa
// Giữ toàn bộ lịch sử, không xoá theo thời gian. Con số này KHÔNG phải một hạn mức
// sản phẩm — nó là chốt chặn để một cái đồng hồ hệ thống hỏng không làm file phình
// vô hạn. Mỗi ngày tốn khoảng 60 byte, nên 10 năm chưa tới 250 KB.
//
// Trước 0.7.6 chỗ này là 180 và engine XOÁ VĨNH VIỄN ngày thứ 181 trở đi. Người dùng
// Pro tưởng mình mua được lịch sử dài hơn, nhưng dữ liệu đã bị huỷ mất rồi.
// license.cjs giữ một bản sao của con số này; tests/engine.test.cjs canh hai nơi khớp nhau.
const HISTORY_DAYS = 3700;
const DEFAULT_SITES = ['youtube.com', 'facebook.com', 'tiktok.com', 'instagram.com'];
const DAY = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const round = n => Math.round(n*100)/100;
const isSite = t => !!t.domain;

// Lấy tên miền từ bất cứ thứ gì người dùng dán vào: link đầy đủ, có đường dẫn,
// có tham số, có cổng, có cả tên đăng nhập. Trước đây chỉ bóc "https://", "www."
// và dấu gạch cuối, nên dán một link thật là báo lỗi "không nhập đường dẫn" —
// trong khi dán link thật mới là điều người ta làm nhiều nhất.
function hostOf(raw) {
  let v = String(raw == null ? '' : raw).trim().toLowerCase();
  if (!v) return '';
  v = v.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');  // bỏ https:// , ftp:// ...
  v = v.split(/[/?#\\]/)[0];                      // bỏ đường dẫn, query, neo
  v = v.split('@').pop();                         // bỏ user:pass@
  v = v.split(':')[0];                            // bỏ cổng
  v = v.replace(/\.+$/, '');                      // bỏ dấu chấm cuối của FQDN
  v = v.replace(/^www\./, '');
  return v;
}
const isApp = t => !!t.exe;
const clean = (v,max=253) => String(v??'').trim().slice(0,max);
function requireThat(ok,msg) { if(!ok) throw new Error(msg); }

const blankDay = (day=DAY()) => ({day, minutes:0, completed:0, interrupted:0, earned:0});
const validPresets = v => Array.isArray(v) && v.length>=1 && v.length<=MAX_PRESETS
  && v.every(n=>Number.isInteger(n)&&n>=1&&n<=180) && new Set(v).size===v.length;

function initial() {
  return { version:VERSION, token:crypto.randomBytes(32).toString('hex'), idleSeconds:300, theme:'system', language:'vi',
    presets:[...DEFAULT_PRESETS], credits:0, paired:false, lockUntil:null,
    targets: DEFAULT_SITES.map(domain=>({id:domain,domain})),
    session:null, grants:[], lastSession:null, history:[blankDay()] };
}

function migrate(state, now=Date.now()) {
  if(state.version===VERSION) {
    state.language = normalizeLang(state.language) || 'vi';
    return state;
  }
  let next;
  // Từ v3 trở đi mọi bản đều cùng một hình dạng, chỉ khác ở việc thiếu vài trường mới —
  // nên nhận cả dải chứ không liệt kê từng số. Liệt kê từng số chính là lý do người dùng
  // có dữ liệu v5 và v6 bị chặn ngoài cửa khi VERSION nhảy lên 7.
  if(state.version===1||state.version===2) next=fromLegacy(state,now);
  else if(Number.isInteger(state.version)&&state.version>=3&&state.version<VERSION) next=structuredClone(state);
  else throw new Error('Phiên bản dữ liệu không tương thích');
  if(!THEMES.includes(next.theme)) next.theme='system';
  if(!LANGUAGES.includes(next.language)) next.language='vi';
  if(!CLOSE_ACTIONS.includes(next.closeAction)) delete next.closeAction;
  if(!validPresets(next.presets)) next.presets=[...DEFAULT_PRESETS];
  if(typeof next.lockUntil!=='number'||next.lockUntil<=now) next.lockUntil=null;
  if(!Array.isArray(next.grants)) {
    // Trước v8 chỉ có một lượt mở tại một thời điểm; giữ lại nó thành phần tử duy nhất.
    next.grants = next.grant && next.grant.until>now ? [next.grant] : [];
  }
  delete next.grant;
  if(!Array.isArray(next.history)) {
    // v6 trở về trước chỉ đếm số phút của hôm nay; giữ lại nó thành dòng đầu tiên của lịch sử.
    const t=next.today;
    next.history=[t&&typeof t.minutes==='number'?{...blankDay(t.day||DAY()),minutes:t.minutes}:blankDay()];
  }
  delete next.today;
  // Người dùng trước v4 đã ghép nối xong từ trước; đừng bắt họ đi qua màn hình mở đầu.
  next.paired=state.version<4?true:!!next.paired;
  next.version=VERSION;
  return next;
}

// v1 và v2 mang theo task, habit, sổ credit và nhiều grant. Bản này chỉ giữ những gì
// còn ý nghĩa: mã ghép nối, số dư, danh sách website đang bật và lượt mở còn hiệu lực.
function fromLegacy(state, now) {
  const next=initial();
  if(typeof state.token==='string'&&state.token) next.token=state.token;
  if(IDLE_CHOICES.includes(Number(state.settings?.idleSeconds))) next.idleSeconds=Number(state.settings.idleSeconds);
  next.targets=(state.targets||[]).filter(t=>t.type==='site'&&t.enabled&&t.domain)
    .map(t=>({id:t.domain,domain:t.domain}));
  const domainOf=id=>(state.targets||[]).find(t=>t.id===id)?.domain;
  const live=(state.grants||[]).filter(g=>g.until>now&&!g.ended);
  const kept=live.find(g=>next.targets.some(t=>t.id===domainOf(g.targetId)));
  let credits=(state.ledger||[]).reduce((n,x)=>n+(Number(x.amount)||0),0);
  for(const g of live) if(g!==kept) credits+=Math.min(Number(g.minutes)||0,(g.until-now)/60000);
  if(kept) next.grants=[{targetId:domainOf(kept.targetId),domain:domainOf(kept.targetId),until:kept.until,minutes:kept.minutes}];
  next.credits=Math.max(0,round(credits));
  return next;
}

class Engine {
  constructor(state=initial(), clock=()=>Date.now(), save=()=>{}) {
    if(state && !LANGUAGES.includes(state.language)) state.language='vi';
    this.s=state; this.clock=clock; this.save=save; this.lastTick=clock();
  }
  lang() { return this.s.language==='en' ? 'en' : 'vi'; }
  tr(key, vars) { return t(this.lang(), key, vars); }
  commit() { this.save(this.s); return this.s; }
  recover() { if(this.s.session) this.stop(this.tr('eng.recovered')); this.lastTick=this.clock(); }
  stop(reason) {
    if(!this.s.session) return;
    this.s.session=null; this.day().interrupted+=1;
    this.s.lastSession={status:'interrupted',reason,credits:0,at:this.clock()}; this.commit();
  }
  // Mỗi ngày một dòng, mới nhất đứng đầu. Đây là nguồn duy nhất cho cả bộ đếm hôm nay
  // lẫn biểu đồ tiến bộ, nên không có chuyện hai con số lệch nhau.
  day() {
    const day=DAY();
    if(this.s.history[0]?.day!==day) this.s.history.unshift(blankDay(day));
    if(this.s.history.length>HISTORY_DAYS) this.s.history.length=HISTORY_DAYS;
    return this.s.history[0];
  }
  award(minutes) {
    const today=this.day(), earned=round(minutes/RATIO);
    today.minutes+=minutes; today.completed+=1; today.earned=round(today.earned+earned);
    this.s.credits=round(this.s.credits+earned);
    return earned;
  }
  // Hoàn tất phiên và cộng credit. Gọi từ tick() và từ lúc mở khoá máy.
  finish() {
    const s=this.s, now=this.clock();
    const credits=this.award(s.session.durationMs/60000);
    s.session=null; s.lastSession={status:'completed',reason:null,credits,at:now}; this.commit();
    return credits;
  }
  tick(idle=0) {
    const s=this.s, now=this.clock(), delta=now-this.lastTick; this.lastTick=now;
    if(s.session&&s.session.mode==='away') {
      // ── Phiên ngoài máy ────────────────────────────────────────────────────
      // KHÔNG đo bằng delta của tick, mà bằng đồng hồ tường từ lúc khoá màn hình.
      // Lý do: máy ngủ trong lúc khoá là chuyện bình thường, và ngủ lại còn là bằng
      // chứng MẠNH HƠN cho việc không ai đụng vào máy. Đo bằng tick thì mỗi lần ngủ
      // là mất thời gian đã tích, hoặc tệ hơn, bị coi là gian lận.
      if(!s.session.lockedAt) {
        if(now>=s.session.armedUntil)
          this.stop(this.tr('eng.awayNoLock',{sec:Math.round(AWAY_ARM_MS/1000)}));
      } else if(now-s.session.lockedAt>=s.session.durationMs) {
        s.session.elapsedMs=now-s.session.lockedAt;
        this.finish();
      } else {
        s.session.elapsedMs=now-s.session.lockedAt;
      }
    } else if(s.session) {
      // ── Phiên trên máy ─────────────────────────────────────────────────────
      if(delta<0||delta>10000) this.stop(this.tr('eng.sleepOrClock'));
      else if(idle>=s.idleSeconds) {
        // Chạm ngưỡng: đặt hạn chót rồi cảnh báo, đừng huỷ ngay. Người đang đọc một
        // bài dài trên màn hình vẫn đang tập trung thật.
        if(!s.session.warnUntil) { s.session.warnUntil=now+IDLE_GRACE_MS; this.commit(); }
        else if(now>=s.session.warnUntil) this.stop(this.tr('eng.idleExceeded'));
      } else {
        // Có thao tác trở lại: gỡ cảnh báo. Không cần người dùng bấm gì.
        if(s.session.warnUntil) { s.session.warnUntil=null; this.commit(); }
        s.session.elapsedMs+=delta;
        if(s.session.elapsedMs>=s.session.durationMs) this.finish();
      }
    }
    if(s.grants.some(g=>g.until<=now)) { s.grants=s.grants.filter(g=>g.until>now); this.commit(); }
    if(s.lockUntil&&s.lockUntil<=now) { s.lockUntil=null; this.commit(); }
  }
  action(type,p={}) {
    const s=this.s, now=this.clock(), locked=()=>!!s.lockUntil&&s.lockUntil>now;
    const open=()=>s.grants.filter(g=>g.until>now);
    const openFor=id=>open().find(g=>g.targetId===id);
    switch(type) {
      case 'start': {
        requireThat(!s.session,this.tr('eng.alreadySession'));
        requireThat(!open().length,this.tr('eng.endGrantFirst'));
        const minutes=Number(p.minutes);
        requireThat(Number.isInteger(minutes)&&minutes>=1&&minutes<=180,this.tr('eng.badDuration'));
        const mode=p.mode===undefined?'onscreen':String(p.mode);
        requireThat(SESSION_MODES.includes(mode),this.tr('eng.badMode'));
        s.session={startedAt:now,durationMs:minutes*60000,elapsedMs:0,mode,warnUntil:null};
        // Phiên ngoài máy chưa tính giờ cho tới khi màn hình bị khoá.
        if(mode==='away'){ s.session.lockedAt=null; s.session.armedUntil=now+AWAY_ARM_MS; }
        this.lastTick=now; break;
      }
      case 'cancel': requireThat(s.session,this.tr('eng.noSession')); this.stop(this.tr('eng.userStopped')); break;
      // Hai lệnh dưới đây do main.cjs gọi khi Windows báo khoá/mở khoá màn hình.
      // KHÔNG lộ ra giao diện: người dùng không tự khai được trạng thái khoá.
      case 'screenLock': {
        if(!s.session||s.session.mode!=='away'||s.session.lockedAt) break;
        s.session.lockedAt=now; s.session.armedUntil=null; break;
      }
      case 'screenUnlock': {
        if(!s.session||s.session.mode!=='away') break;
        if(!s.session.lockedAt) break;                       // chưa từng khoá, chưa tính gì
        s.session.elapsedMs=now-s.session.lockedAt;
        if(s.session.elapsedMs>=s.session.durationMs) this.finish();
        else this.stop(this.tr('eng.earlyUnlock'));
        break;
      }
      case 'redeem': {
        requireThat(!locked(),this.tr('eng.redeemLocked'));
        requireThat(!s.session,this.tr('eng.redeemInSession'));
        requireThat(!openFor(p.id),this.tr('eng.alreadyOpen'));
        const target=s.targets.find(t=>t.id===p.id); requireThat(target,this.tr('eng.targetNotFound'));
        const minutes=Number(p.minutes); requireThat(PACKS.includes(minutes),this.tr('eng.badPack'));
        requireThat(s.credits>=minutes,this.tr('eng.notEnoughCredits'));
        s.credits=round(s.credits-minutes);
        s.grants.push({targetId:target.id,domain:target.domain||null,name:target.name||target.domain,until:now+minutes*60000,minutes}); break;
      }
      case 'endGrant': {
        const live=open();
        requireThat(live.length,this.tr('eng.noOpenGrant'));
        if(p.id!==undefined){
          requireThat(openFor(p.id),this.tr('eng.grantNotOpen'));
          s.grants=s.grants.filter(g=>g.targetId!==p.id);
        } else s.grants=[];
        break;
      }
      case 'appAdd': {
        requireThat(limits().appBlocking,this.tr('eng.appProOnly'));
        requireThat(!s.session,this.tr('eng.noChangeInSession'));
        const exe=clean(p.exe,200).toLowerCase().replace(/\.exe$/,'');
        requireThat(/^[a-z0-9][a-z0-9 ._-]{0,79}$/.test(exe),this.tr('eng.badApp'));
        requireThat(!s.targets.some(t=>t.exe===exe),this.tr('eng.dupApp'));
        requireThat(s.targets.length<limits().maxTargets,this.tr('eng.maxItems',{tier:tier()==='free'?'Free':(this.lang()==='en'?'current':'hiện tại'),max:limits().maxTargets}));
        s.targets.push({id:'app:'+exe,exe,name:clean(p.name,80)||exe}); break;
      }
      case 'targetAdd': {
        requireThat(!s.session,this.tr('eng.noChangeInSession'));
        const domain=hostOf(clean(p.domain,2048));
        requireThat(/^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain),this.tr('eng.badDomain'));
        requireThat(!s.targets.some(t=>t.domain===domain),this.tr('eng.dupSite'));
        requireThat(s.targets.length<limits().maxTargets,this.tr('eng.maxSites',{tier:tier()==='free'?'Free':(this.lang()==='en'?'current':'hiện tại'),max:limits().maxTargets}));
        s.targets.push({id:domain,domain}); break;
      }
      case 'targetDelete':
        requireThat(!locked(),this.tr('eng.deleteLocked'));
        requireThat(!s.session,this.tr('eng.noChangeInSession'));
        requireThat(!openFor(p.id),this.tr('eng.deleteOpen'));
        s.targets=s.targets.filter(t=>t.id!==p.id); break;
      case 'settings': {
        let changed=false;
        if(p.theme!==undefined) { requireThat(THEMES.includes(p.theme),this.tr('eng.badTheme')); s.theme=p.theme; changed=true; }
        if(p.language!==undefined) { requireThat(LANGUAGES.includes(p.language),this.tr('eng.badLang')); s.language=p.language; changed=true; }
        if(p.presets!==undefined) {
          const presets=Array.isArray(p.presets)?p.presets.map(Number):null;
          requireThat(Array.isArray(presets)&&presets.length>=1,this.tr('eng.minPreset'));
          requireThat(presets.length<=MAX_PRESETS,this.tr('eng.maxPreset',{max:MAX_PRESETS}));
          requireThat(presets.every(n=>Number.isInteger(n)&&n>=1&&n<=180),this.tr('eng.badPresetRange'));
          requireThat(new Set(presets).size===presets.length,this.tr('eng.dupPreset'));
          s.presets=[...presets].sort((a,b)=>a-b); changed=true;
        }
        if(p.closeAction!==undefined) {
          requireThat(CLOSE_ACTIONS.includes(p.closeAction),this.tr('eng.badChoice'));
          s.closeAction=p.closeAction; changed=true;
        }
        if(p.idleSeconds!==undefined) {
          requireThat(!s.session,this.tr('eng.idleInSession'));
          requireThat(IDLE_CHOICES.includes(Number(p.idleSeconds)),this.tr('eng.badIdle'));
          s.idleSeconds=Number(p.idleSeconds); changed=true;
        }
        requireThat(changed,this.tr('eng.noSettingsChange')); break;
      }
      case 'lock': {
        requireThat(limits().lockedMode,this.tr('eng.lockProOnly'));
        requireThat(!locked(),this.tr('eng.alreadyLocked'));
        requireThat(!open().length,this.tr('eng.lockWhileOpen'));
        const minutes=Number(p.minutes);
        requireThat(Number.isInteger(minutes)&&minutes>=1&&minutes<=MAX_LOCK_MINUTES,this.tr('eng.badLockDuration',{max:MAX_LOCK_MINUTES}));
        s.lockUntil=now+minutes*60000; break;
      }
      default: throw new Error(this.tr('eng.unsupported'));
    }
    return this.commit();
  }
  snapshot() {
    const s=this.s, lang=this.lang();
    return { credits:s.credits, idleSeconds:s.idleSeconds, theme:s.theme, language:lang, closeAction:s.closeAction||null, presets:[...s.presets], paired:!!s.paired, targets:structuredClone(s.targets),
      session:s.session?{...s.session}:null, grants:s.grants.filter(g=>g.until>this.clock()).map(g=>({...g})), lastSession:s.lastSession?{...s.lastSession}:null,
      todayMinutes:s.history[0]?.day===DAY()?s.history[0].minutes:0,
      history:s.history.slice(0,limits().historyDays).map(d=>({...d})), historyDays:limits().historyDays,
      packs:PACKS, ratio:RATIO, maxPresets:MAX_PRESETS,
      tier:tier(), maxTargets:limits().maxTargets, lockedMode:limits().lockedMode, appBlocking:limits().appBlocking,
      license:activation(this.clock()), plans:plansFor(lang),
      lockUntil:s.lockUntil&&s.lockUntil>this.clock()?s.lockUntil:null, lockPacks:LOCK_PACKS, now:this.clock() };
  }
  // main.cjs hỏi câu này mỗi khi cửa sổ tiền cảnh đổi.
  blockedApp(exe) {
    const now=this.clock();
    if(!limits().appBlocking||!exe) return null;
    const target=this.s.targets.find(t=>isApp(t)&&t.exe===exe);
    if(!target) return null;
    const locked=!!this.s.lockUntil&&this.s.lockUntil>now;
    const open=!locked&&this.s.grants.some(g=>g.targetId===target.id&&g.until>now);
    return open?null:target;
  }
  rules() {
    const now=this.clock();
    const lockUntil=this.s.lockUntil&&this.s.lockUntil>now?this.s.lockUntil:null;
    // credits và packs chỉ để màn hình chặn của tiện ích hiện được số dư và các gói
    // phút. Chúng đi qua đúng một kết nối tới 127.0.0.1 — không rời khỏi máy.
    // session: đang trong phiên tập trung thì không đổi được credit, và màn hình chặn
    // cần biết điều đó để nói lý do thay vì báo lỗi cụt ngủn.
    return { targets:this.s.targets.filter(isSite).map(t=>({id:t.id,domain:t.domain})),
      grants:lockUntil?[]:this.s.grants.filter(g=>g.until>now).map(g=>({targetId:g.targetId,until:g.until})),
      lockUntil, now, credits:this.s.credits, packs:PACKS, session:!!this.s.session, language:this.lang() };
  }
}
module.exports={Engine,initial,migrate,hostOf,DAY,RATIO,PACKS,THEMES,LANGUAGES,VERSION,MAX_PRESETS,WELCOME_CREDITS,LOCK_PACKS,MAX_LOCK_MINUTES,HISTORY_DAYS,IDLE_GRACE_MS,AWAY_ARM_MS,SESSION_MODES,CLOSE_ACTIONS};
