let state=null,minutes=25,custom=false,lastSignature='',toastTimer,dialogRevision=0;
let activeView='focus',sessionMode='onscreen',statsRange=7,setupTab='blocker',sidebarOpen=false;
let redeemTargetId=null,redeemMinutes=5;

const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=n=>String(n).replace('.',',');
const mmss=ms=>{const t=Math.max(0,Math.ceil(ms/1000));return `${String(Math.floor(t/60)).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`;};
const creditsFor=m=>num(Number((m/state.ratio).toFixed(2)));
const earned=s=>num(Number((Math.min(s.elapsedMs,s.durationMs)/60000/state.ratio).toFixed(2)));
const openGrants=()=>state.grants.filter(g=>g.until>state.now);
const grantFor=id=>openGrants().find(g=>g.targetId===id);
const locked=()=>!!state.lockUntil&&state.lockUntil>state.now;
const RING_CIRCUMFERENCE=2*Math.PI*88;

function effectiveTheme(){
  if(!state||state.theme==='system')
    return window.matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light';
  return state.theme;
}

function positionThumb(containerId,thumbId,activeSelector){
  const c=document.getElementById(containerId),t=document.getElementById(thumbId);
  if(!c||!t)return;
  const btn=c.querySelector(activeSelector);
  if(!btn||!btn.offsetWidth)return;
  t.style.width=`${btn.offsetWidth}px`;
  t.style.transform=`translateX(${btn.offsetLeft-3}px)`;
}

function positionAllThumbs(){
  positionThumb('theme-segmented','theme-thumb',`[data-theme="${effectiveTheme()}"]`);
  positionThumb('mode-segmented','mode-thumb',`[data-mode="${sessionMode}"]`);
}

function lastDays(n){
  const by=new Map(state.history.map(d=>[d.day,d]));
  const out=[];
  for(let i=n-1;i>=0;i--){
    const d=new Date(state.now);d.setDate(d.getDate()-i);
    const key=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    out.push({...(by.get(key)||{day:key,minutes:0,completed:0,interrupted:0,earned:0}),
      label:['CN','T2','T3','T4','T5','T6','T7'][d.getDay()],today:i===0});
  }
  return out;
}
const hhmm=ms=>{const m=Math.ceil(Math.max(0,ms)/60000);return m>=60?`${Math.floor(m/60)} giờ ${m%60} phút`:`${m} phút`;};

function toast(message){
  clearTimeout(toastTimer);
  $('#toast').textContent=message;
  $('#toast').classList.add('visible');
  toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),4200);
}
async function act(type,p={}){
  try{
    const r=await window.brain.action(type,p);
    if(!r.ok){toast(r.error);return false;}
    state=r.state;render();return true;
  }catch{toast('Không thể thực hiện thao tác. Hãy thử lại.');return false;}
}
const plainError=m=>String(m||'').replace(/^Error invoking remote method '[^']*':\s*/,'').replace(/^(Uncaught )?Error:\s*/,'')||'Không thực hiện được. Hãy thử lại.';
async function system(type,payload){
  try{const r=await window.brain.system(type,payload);if(r.message)toast(r.message);}
  catch(e){toast(plainError(e.message));}
}
function ask(title,text,callback){
  dialogRevision++;
  $('#confirm-yes').style.display='';
  $('#confirm-title').textContent=title;
  $('#confirm-text').textContent=text;
  $('#confirm').showModal();
  $('#confirm-no').onclick=()=>$('#confirm').close();
  $('#confirm-yes').onclick=()=>{$('#confirm').close();callback();};
}

function setSidebarOpen(open){
  sidebarOpen=open;
  const sb=$('#app-sidebar'),ov=$('#drawer-overlay');
  if(!sb||!ov)return;
  sb.classList.toggle('open',open);
  ov.classList.toggle('hidden',!open);
}

// ── Dải quy đổi credit ───────────────────────────────────────────────────────
function ruleStrip(m){
  return `<dl class="rule">
    <div class="rule-item"><dt>Tập trung</dt><dd id="rule-minutes" class="blue">${m} phút</dd></div>
    <div class="arrow" aria-hidden="true">→</div>
    <div class="rule-item"><dt>Nhận</dt><dd id="rule-credits" class="green">${creditsFor(m)} credit</dd></div>
    <div class="arrow" aria-hidden="true">→</div>
    <div class="rule-item"><dt>Đổi ra</dt><dd id="rule-payoff">${creditsFor(m)} phút</dd></div>
  </dl>`;
}

const BRAIN_SVG=`<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 4.44-2.54" />
  <path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-4.44-2.54" />
</svg>`;

function sidebarView(){
  const days=lastDays(7);
  const peak=Math.max(50,...days.map(d=>d.minutes));
  const weekTotal=days.reduce((n,d)=>n+d.minutes,0);
  const grants=openGrants();
  const soonest=grants.length?Math.min(...grants.map(g=>g.until)):0;

  return `<div class="sidebar-top">
    <div class="brand-header">
      <div class="brand-row">
        <div class="brand-squircle">${BRAIN_SVG}</div>
        <div>
          <h1 class="brand-title">The Brain Project</h1>
          <p class="brand-sub">Focus &amp; Screen Time</p>
        </div>
      </div>
    </div>

    <nav class="sidebar-nav" aria-label="Điều hướng chính">
      <button id="nav-focus" class="nav-item ${activeView==='focus'?'on':''}" data-nav="focus">
        <span class="nav-item-left">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 15"/>
          </svg>
          <span>Tập trung</span>
        </span>
      </button>
      <button id="nav-analytics" class="nav-item ${activeView==='analytics'?'on':''}" data-nav="analytics">
        <span class="nav-item-left">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>
          </svg>
          <span>Thống kê</span>
        </span>
        <span class="nav-badge">${state.historyDays>=365?'Tất cả':`${state.historyDays} ngày`}</span>
      </button>
    </nav>

    <div class="macos-card credit-card">
      <div class="card-kicker-row">
        <span class="card-kicker">Số dư Credit</span>
        <span class="bolt-badge" aria-hidden="true">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
            <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
          </svg>
        </span>
      </div>
      <div class="credit-balance">
        <span class="credit-figure">${num(state.credits)}</span>
        <span class="credit-unit">credit</span>
      </div>
      ${locked()?`<div class="sidebar-lock-pill"><b>Đang khóa cứng</b> · còn <span id="sidebar-lock-left">${hhmm(state.lockUntil-state.now)}</span></div>`:''}
      ${grants.length?`<div class="sidebar-unlock-pill">
        <div class="sidebar-unlock-top">
          <span>Đang mở ${grants.length} mục</span>
          <span id="sidebar-unlock-left" class="tabular-nums">${mmss(soonest-state.now)}</span>
        </div>
        <button class="link" data-action="endAll">Khoá lại tất cả ngay</button>
      </div>`:''}
      <button id="open-redeem-sheet" class="ghost full small" ${locked()||state.session||!state.targets.length?'disabled':''}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--accent-blue)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>
        </svg>
        <span>Đổi credit mở tạm</span>
      </button>
    </div>
  </div>

  <div class="macos-card weekly-card">
    <div class="weekly-head">
      <span class="card-kicker">Nhịp độ tuần này</span>
      <button id="open-stats" class="link" title="Thống kê (Ctrl+Shift+T)">Chi tiết</button>
    </div>
    <div class="week-bars" aria-label="Biểu đồ 7 ngày trong tuần">
      ${days.map(d=>`<div class="week-day ${d.minutes?'has':''} ${d.today?'now':''}" title="${d.day}: ${d.minutes} phút">
        <div class="week-track"><i style="height:${d.minutes?Math.max(16,Math.round(d.minutes/peak*100)):10}%"></i></div>
        <span>${d.label}</span>
      </div>`).join('')}
    </div>
    <div class="weekly-foot">
      <span>Hôm nay <strong>${state.todayMinutes} phút</strong></span>
      <span>7 ngày <strong>${weekTotal} phút</strong></span>
    </div>
  </div>`;
}

// ── Cảnh báo & Pro Note ─────────────────────────────────────────────────────
function proValue(key){
  const d=(state.plans.differences||[]).find(x=>x.key===key);
  return d?d.pro:null;
}
const proLimit=()=>proValue('maxTargets')||'nhiều hơn';

function uncoveredWarn(){
  const u=state.system.uncovered;
  if(!u)return '';
  const ten=esc(u.name);
  const loi=state.appBlocking
    ? `<button class="link" data-block-browser="${esc(u.exe)}" data-block-name="${ten}">Chặn ${ten} như một ứng dụng</button>`
    : (state.license.selling?`<button class="link" data-system="openBuy">Bản Pro chặn được cả trình duyệt này</button>`:'');
  return `<div class="warn"><b>${ten} đang mở, và bộ chặn không với tới được nó.</b>
    Tiện ích chỉ chạy được trong Chrome và Edge, nên mọi website trong danh sách bên dưới
    vẫn mở bình thường ở ${ten}.
    ${loi} <button class="link" data-system="dismissBrowserWarning">Bỏ qua</button></div>`;
}

function proNote(text){
  if(state.tier==='pro'||!state.license.selling)return '';
  return `<div class="pro-note"><p>${text}</p>
    <button class="ghost small" data-system="openBuy">Xem bản Pro</button></div>`;
}

// ── Dòng Website / Ứng dụng bị chặn ─────────────────────────────────────────
function siteRow(t){
  const label=t.domain||t.name||t.exe;
  const g=grantFor(t.id);
  return `<div class="row" data-target-id="${esc(t.id)}">
    <span class="mark ${t.exe?'app':''}">${t.exe?'▣':esc(label[0].toUpperCase())}</span>
    <span class="domain" title="${esc(t.exe?t.exe+'.exe':label)}">${esc(label)}</span>
    ${g
      ? `<b class="open-left" data-left="${esc(t.id)}">${mmss(g.until-state.now)}</b>
         <button class="ghost small" data-action="endGrant" data-id="${esc(t.id)}">Kết thúc</button>`
      : `<select class="field mins" id="m-${esc(t.id)}" aria-label="Số phút mở ${esc(t.domain||t.name)}">${state.packs.map(n=>`<option value="${n}" ${n===5?'selected':''}>${n} phút</option>`).join('')}</select>
         <button class="ghost small" data-action="redeem" data-id="${esc(t.id)}" ${locked()||state.session?'disabled':''}>Mở</button>`}
    ${locked()?'<span class="locked-x" aria-hidden="true">·</span>':`<button class="x" data-action="targetDelete" data-id="${esc(t.id)}" aria-label="Bỏ chặn ${esc(t.domain||t.name)}">×</button>`}
  </div>`;
}

// ── Hero Focus Card (Cả Idle lẫn Đang chạy) ─────────────────────────────────
function focusHeroCard(){
  const s=state.session;
  const grants=openGrants();
  const modeDesc=sessionMode==='onscreen'
    ?'Chặn website và ứng dụng gây xao nhãng trong lúc làm việc trên máy.'
    :'Rời khỏi màn hình (nhấn Win+L) — chỉ tính giờ khi màn hình thật sự bị khoá.';

  let ringColor='var(--accent-blue)';
  let offset=0;
  let badgeClass='';
  let badgeText='Sẵn sàng';
  let displayId='timer-display';
  let displayVal=`${String(minutes).padStart(2,'0')}:00`;
  let subText={25:'Pomodoro tiêu chuẩn',50:'Phiên làm việc sâu',90:'Chu kỳ Ultradian',120:'Chuyên sâu cao độ'}[minutes]||`Tuỳ chỉnh ${minutes} phút`;
  let extraBody='';

  if(s){
    const away=s.mode==='away';
    const goal=creditsFor(s.durationMs/60000);
    if(away&&!s.lockedAt){
      const con=Math.max(0,Math.ceil((s.armedUntil-state.now)/1000));
      ringColor='var(--accent-orange)';
      badgeClass='warn';
      badgeText='Chờ bạn khoá máy';
      displayId='timer';
      displayVal=String(con);
      subText='giây nữa là huỷ';
      extraBody=`<div class="warn"><b>Nhấn Win+L để khoá màn hình.</b><br>Mở khoá trước khi hết giờ là mất toàn bộ credit của phiên.</div>
        <div class="hero-cta"><button class="ghost danger big" data-action="cancel">Dừng phiên</button></div>`;
    } else {
      const ratio=s.durationMs>0?Math.min(1,Math.max(0,1-s.elapsedMs/s.durationMs)):0;
      offset=RING_CIRCUMFERENCE*(1-ratio);
      ringColor=s.warnUntil?'var(--accent-orange)':'var(--accent-green)';
      badgeClass=s.warnUntil?'warn':'running';
      badgeText=s.warnUntil?'Cảnh báo vắng mặt':away?'Đang tập trung ngoài máy':'Đang tập trung';
      displayId='timer';
      displayVal=mmss(s.durationMs-s.elapsedMs);
      subText='còn lại';
      const canhBao=!away&&s.warnUntil
        ? `<div class="warn"><b>Bạn còn ở đó không?</b> Phiên sẽ huỷ sau <b id="idle-left">${Math.max(0,Math.ceil((s.warnUntil-state.now)/1000))}</b> giây nếu không có thao tác nào.<br>Chạm phím hoặc chuột là tiếp tục — không cần bấm gì ở đây.</div>`
        : '';
      extraBody=`${canhBao}
        <div class="progress"><i id="bar" style="width:${Math.min(100,s.elapsedMs/s.durationMs*100)}%"></i></div>
        <div class="macos-subcard earning">
          <div class="earning-top">
            <span class="earning-now" id="earning">${earned(s)}</span>
            <span class="earning-goal">/ ${goal} credit</span>
          </div>
          <span class="card-kicker">Đang tích lũy</span>
          <p class="earning-risk">Số này chỉ vào ví khi phiên kết thúc trọn vẹn. Dừng lúc này là mất cả <b id="earning-risk">${earned(s)}</b> credit.</p>
        </div>
        <div class="hero-cta"><button class="ghost danger big" data-action="cancel">Dừng phiên</button></div>`;
    }
  } else if(grants.length){
    const soonest=Math.min(...grants.map(g=>g.until));
    ringColor='var(--accent-orange)';
    badgeClass='warn';
    badgeText='Đang mở tạm';
    displayId='grant-timer-display';
    displayVal=mmss(soonest-state.now);
    subText=`${grants.length} mục đang được mở`;
    extraBody=`<div class="macos-subcard open-now">
      <div class="card-kicker">Đang mở bằng credit</div>
      ${grants.map(g=>`<div class="open-row">
        <span class="domain">${esc(g.name||g.domain||g.targetId)}</span>
        <b class="open-left" data-left="${esc(g.targetId)}">${mmss(g.until-state.now)}</b>
        <button class="ghost small" data-action="endGrant" data-id="${esc(g.targetId)}">Kết thúc</button>
      </div>`).join('')}
      <button class="ghost full" data-action="endAll">Kết thúc tất cả</button>
    </div>`;
  } else {
    extraBody=`<div class="chips">
        ${state.presets.map(m=>`<button class="chip-btn ${!custom&&minutes===m?'on':''}" data-preset="${m}">${m} phút</button>`).join('')}
        <button class="chip-btn ${custom?'on':''}" data-preset="custom">Khác</button>
      </div>
      ${custom?`<div class="macos-subcard custom-drawer">
        <span>Tuỳ chỉnh:</span>
        <input id="custom-slider" class="custom-slider" type="range" min="1" max="180" value="${minutes}" aria-label="Thanh kéo số phút tập trung">
        <input id="custom" class="field narrow" type="number" min="1" max="180" value="${minutes}" aria-label="Số phút tập trung">
      </div>`:''}
      ${ruleStrip(minutes)}
      <div class="hero-cta">
        <button class="primary big" data-action="start">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>
          <span>Bắt đầu tập trung · <span id="start-label">${minutes} phút</span></span>
        </button>
      </div>`;
  }

  return `<section class="macos-card hero-card">
    <div class="hero-head">
      <div>
        <h2 class="hero-title">Phiên tập trung</h2>
        <p id="mode-description" class="hero-desc">${modeDesc}</p>
      </div>
      <div class="macos-segmented" id="mode-segmented" role="group" aria-label="Chế độ tập trung">
        <div class="macos-segmented-thumb" id="mode-thumb"></div>
        <button type="button" class="macos-segmented-btn mode-btn ${sessionMode==='onscreen'?'on':''}" data-mode="onscreen" ${s?'disabled':''}
          title="Tính giờ khi bạn đang dùng máy. Rời máy quá lâu thì ứng dụng hỏi lại trước khi huỷ.">Trên máy</button>
        <button type="button" class="macos-segmented-btn mode-btn ${sessionMode==='away'?'on':''}" data-mode="away" ${s?'disabled':''}
          title="Cho việc không cần máy tính. Tính giờ bằng thời gian màn hình bị khoá — bắt đầu xong, nhấn Win+L.">Ngoài máy</button>
      </div>
    </div>

    <div class="hero-body">
      <div class="focus-ring-wrap">
        <svg class="focus-ring-svg" viewBox="0 0 220 220" aria-hidden="true">
          <circle cx="110" cy="110" r="102" fill="none" stroke="var(--hairline)" stroke-width="1" stroke-dasharray="2 8.69"/>
          <circle cx="110" cy="110" r="88" fill="none" stroke="var(--ring-track)" stroke-width="11"/>
          <circle id="focus-progress-arc" cx="110" cy="110" r="88" fill="none" stroke="${ringColor}" stroke-width="11" stroke-linecap="round"
            stroke-dasharray="${RING_CIRCUMFERENCE.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}"/>
        </svg>
        <div class="focus-ring-center">
          <span id="timer-status-badge" class="timer-badge ${badgeClass}">${badgeText}</span>
          <div id="${displayId}" class="figure">${displayVal}</div>
          <span id="timer-sub-label" class="timer-sub">${subText}</span>
        </div>
      </div>
      ${extraBody}
    </div>
  </section>`;
}

// ── View 1: Tập trung & Giới hạn ─────────────────────────────────────────────
function readyView(){
  const sites=state.targets.filter(t=>t.domain), apps=state.targets.filter(t=>t.exe);
  return `<div class="stage-container">
    ${uncoveredWarn()}
    ${state.system.extensionConnected?'':`<div class="warn"><b>Chưa chặn được website nào.</b> Tiện ích trình duyệt chưa kết nối, nên danh sách bên dưới chưa có hiệu lực.<br>Nếu bạn vừa mở lại ứng dụng thì chỉ cần đợi vài giây — tiện ích tự kết nối lại, <b>không phải ghép nối lại</b>. Mã ghép nối không đổi. <button class="link" id="warn-setup">Kiểm tra kết nối</button></div>`}
    ${locked()?`<div class="warn locked-note"><b>Chế độ khóa · còn <span id="lock-left">${hhmm(state.lockUntil-state.now)}</span></b><br>Không đổi được credit và không bỏ chặn được website nào cho tới khi hết giờ. Tắt ứng dụng cũng không mở khóa — tiện ích tự giữ hạn khóa. Credit bạn kiếm trong lúc này vẫn được cộng.</div>`:''}

    ${focusHeroCard()}

    <section class="section-block">
      <div class="sites-head">
        <span class="section-kicker">Kiểm soát xao nhãng</span>
        ${locked()
          ? '<span class="section-kicker">Đang khóa</span>'
          : `<button class="link" id="header-redeem-btn" ${state.session||!state.targets.length?'disabled':''}>Đổi credit để mở tạm ›</button>`}
      </div>

      <div class="blocker-grid">
        <div class="macos-card group">
          <div class="group-top">
            <div class="group-head">
              <div class="group-title-wrap">
                <span class="group-ico blue" aria-hidden="true">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                    <circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
                  </svg>
                </span>
                <div>
                  <h3 class="group-title">Website</h3>
                  <p class="group-sub">Chặn trên Chrome &amp; Edge</p>
                </div>
              </div>
              <span class="group-count">${state.targets.length}/${state.maxTargets}</span>
            </div>

            ${sites.length
              ? `<div class="target-list">${sites.map(siteRow).join('')}</div>`
              : `<div class="empty">
                  <span>Chưa chặn website nào.</span>
                  <div class="quick-pills">
                    <button type="button" class="quick-pill" data-quick-site="youtube.com">+ youtube.com</button>
                    <button type="button" class="quick-pill" data-quick-site="facebook.com">+ facebook.com</button>
                    <button type="button" class="quick-pill" data-quick-site="tiktok.com">+ tiktok.com</button>
                  </div>
                </div>`}
          </div>

          ${state.targets.length<state.maxTargets
            ? `<form class="add" data-form="targetAdd">
                <div class="input-icon-wrap">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
                  </svg>
                  <input class="field" name="domain" maxlength="2048" placeholder="Dán link hoặc gõ tên miền..." aria-label="Website cần chặn" required>
                </div>
                <button class="ghost small">Thêm</button>
              </form>`
            : proNote(`Bạn đã dùng hết <b>${state.maxTargets} mục</b> của bản Free. Bản Pro chặn được ${proLimit()}.`)
              || `<p class="small-note">Đã dùng hết ${state.maxTargets} mục. Bỏ chặn một mục để thêm mục mới.</p>`}
        </div>

        <div class="macos-card group">
          <div class="group-top">
            <div class="group-head">
              <div class="group-title-wrap">
                <span class="group-ico indigo" aria-hidden="true">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                    <rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/>
                    <rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>
                  </svg>
                </span>
                <div>
                  <h3 class="group-title">Ứng dụng và game</h3>
                  <p class="group-sub">Phủ màn hình khi mở trong nền</p>
                </div>
              </div>
              <span class="group-count">${state.appBlocking?apps.length:'—'}</span>
            </div>

            ${state.appBlocking
              ? (apps.length
                  ? `<div class="target-list">${apps.map(siteRow).join('')}</div>`
                  : '<div class="empty"><span>Chưa chặn ứng dụng nào.</span><span class="sheet-sub">Chọn từ danh sách ứng dụng đang chạy bên dưới.</span></div>')
              : proNote('Chặn ứng dụng và game Windows — Steam, Liên Minh, Discord — là tính năng của <b>bản Pro</b>. Khác với chặn website, phần này cần ứng dụng đang mở để hoạt động.')}
          </div>

          ${state.appBlocking&&!locked()
            ? `<div class="group-foot">
                <button class="ghost add-app" id="add-app" ${state.session?'disabled':''}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--accent-blue)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>
                  </svg>
                  <span>Chọn từ ứng dụng đang mở</span>
                </button>
              </div>`
            : ''}
        </div>
      </div>
    </section>
  </div>`;
}

// ── Gate View (Ghép nối lần đầu) ─────────────────────────────────────────────
function gateView(){
  return `<div class="macos-card gate-wrap gate">
    <div class="gate-head">
      <div class="brand-squircle">${BRAIN_SVG}</div>
      <div>
        <h1>Còn một bước nữa: bật bộ chặn</h1>
      </div>
    </div>
    <p class="lead">The Brain Project chặn website bằng một tiện ích trình duyệt. Chưa gắn tiện ích thì credit không có tác dụng gì, nên hãy làm ${state.system.extensionUrl?'hai':'bốn'} bước này một lần duy nhất.</p>
    ${state.credits>0?`<div class="warn"><b>Bạn được tặng ${num(state.credits)} credit để bắt đầu.</b> Dùng được ngay sau khi ghép nối xong — để lúc cần gấp bạn vẫn có thời gian, chưa phải tập trung đủ một phiên.</div>`:''}
    ${state.system.extensionUrl?`
    <ol>
      <li><span class="k">1</span><p>Nhấn <b>Cài tiện ích</b> bên dưới. Trang Chrome Web Store mở ra — bấm <b>Add to Chrome</b> rồi xác nhận.</p></li>
      <li><span class="k">2</span><p>Nhấn <b>Sao chép mã ghép nối</b>, mở biểu tượng tiện ích trên thanh Chrome, dán mã vào rồi nhấn kết nối.</p></li>
    </ol>
    <div class="actions start"><button class="ghost" data-system="openExtensionStore">Cài tiện ích</button><button class="primary" data-system="copyPairing">Sao chép mã ghép nối</button></div>
    <details class="thu-cong"><summary>Chạy từ mã nguồn? Nạp tiện ích thủ công</summary>
      <ol class="steps"><li>Nhấn <b>Mở thư mục tiện ích</b>.</li><li>Vào <code>chrome://extensions</code> (Edge: <code>edge://extensions</code>).</li><li>Bật <b>Developer mode</b>, chọn <b>Load unpacked</b> và chọn thư mục vừa mở.</li><li>Dán mã ghép nối vào popup rồi kết nối.</li></ol>
      <div class="actions start"><button class="ghost" data-system="extensionFolder">Mở thư mục tiện ích</button></div>
    </details>`:`
    <ol>
      <li><span class="k">1</span><p>Nhấn <b>Mở thư mục tiện ích</b> bên dưới. Một cửa sổ Explorer sẽ hiện ra — cứ để nguyên đó.</p></li>
      <li><span class="k">2</span><p>Mở Chrome, gõ <code>chrome://extensions</code> vào thanh địa chỉ rồi Enter. Dùng Edge thì gõ <code>edge://extensions</code>.</p></li>
      <li><span class="k">3</span><p>Bật <b>Developer mode</b> ở góc phải trên, rồi nhấn <b>Load unpacked</b> và chọn đúng thư mục vừa mở ở bước 1.</p></li>
      <li><span class="k">4</span><p>Nhấn <b>Sao chép mã ghép nối</b>, mở biểu tượng tiện ích trên thanh Chrome, dán mã vào rồi nhấn kết nối.</p></li>
    </ol>
    <div class="actions start"><button class="ghost" data-system="extensionFolder">Mở thư mục tiện ích</button><button class="primary" data-system="copyPairing">Sao chép mã ghép nối</button></div>`}
    <div class="waiting"><i></i> Đang chờ tiện ích kết nối… Màn hình này tự chuyển tiếp khi xong.</div>
  </div>`;
}

// ── Chọn ứng dụng đang mở ────────────────────────────────────────────────────
async function pickApp(){
  const revision=++dialogRevision;
  $('#confirm-title').textContent='Chọn ứng dụng để chặn';
  $('#confirm-text').innerHTML='<span class="sheet-sub">Đang đọc danh sách ứng dụng đang mở…</span>';
  $('#confirm').showModal();
  $('#confirm-no').onclick=()=>$('#confirm').close();
  $('#confirm-yes').style.display='none';
  let running;
  try{running=await window.brain.listApps();}
  catch{
    if(revision===dialogRevision&&$('#confirm').open)$('#confirm-text').textContent='Không đọc được danh sách ứng dụng. Hãy đóng bảng này rồi thử lại.';
    return;
  }
  if(revision!==dialogRevision||!$('#confirm').open)return;
  const already=new Set(state.targets.filter(t=>t.exe).map(t=>t.exe));
  const open=running.filter(a=>!already.has(a.exe));
  $('#confirm-text').innerHTML=open.length
    ? `<div class="app-pick">${open.map(a=>`<button class="ghost app-option" data-exe="${esc(a.exe)}" data-name="${esc(a.name)}"><b>${esc(a.name)}</b><small>${esc(a.exe)}.exe</small></button>`).join('')}</div>`
    : '<span class="sheet-sub">Không thấy ứng dụng nào đang mở, hoặc mọi ứng dụng đang mở đều đã bị chặn. Mở ứng dụng bạn muốn chặn rồi thử lại.</span>';
}

// ── Hộp thoại Đổi credit mở tạm (từ Sidebar / Link tiêu đề) ──────────────────
function renderRedeemDialog(){
  const eligible=state.targets.filter(t=>!grantFor(t.id));
  if(!eligible.some(t=>t.id===redeemTargetId)) redeemTargetId=eligible[0]?.id||null;
  if(!state.packs.includes(redeemMinutes)) redeemMinutes=state.packs.includes(5)?5:state.packs[0];

  const hasTargets=eligible.length>0;
  $('#redeem-body').innerHTML=`<div class="redeem-section">
    <div class="macos-subcard redeem-balance-box">
      <span>Số dư hiện tại</span>
      <b>${num(state.credits)} credit</b>
    </div>
    ${hasTargets?`
      <div>
        <div class="card-kicker" style="margin-bottom:8px">Chọn mục muốn mở tạm</div>
        <div class="redeem-targets">
          ${eligible.map(t=>`<button type="button" class="redeem-target-btn ${t.id===redeemTargetId?'on':''}" data-redeem-target="${esc(t.id)}">
            <span>${esc(t.domain||t.name||t.exe)}</span>
            <span class="sheet-sub">${t.exe?'Ứng dụng':'Website'}</span>
          </button>`).join('')}
        </div>
      </div>
      <div>
        <div class="card-kicker" style="margin-bottom:8px">Chọn thời gian mở (1 credit = 1 phút)</div>
        <div class="redeem-packs">
          ${state.packs.map(p=>`<button type="button" class="redeem-pack-btn ${p===redeemMinutes?'on':''}" data-redeem-mins="${p}" ${state.credits<p?'disabled':''}>${p} phút</button>`).join('')}
        </div>
      </div>
    `:`<p class="sheet-sub">Mọi mục trong danh sách đều đang mở hoặc bạn chưa thêm mục nào để chặn.</p>`}
  </div>`;
  $('#redeem-submit').disabled=!hasTargets||state.credits<redeemMinutes||locked()||!!state.session;
}

function openRedeemDialog(){
  if(locked()){toast('Đang trong chế độ khóa.');return;}
  if(state.session){toast('Không thể đổi credit trong phiên tập trung.');return;}
  if(state.credits<=0){toast('Bạn chưa đủ credit. Hoàn thành một phiên tập trung để tích lũy.');return;}
  renderRedeemDialog();
  $('#redeem-dialog').showModal();
}

// ── Cài đặt (7 Tab) ──────────────────────────────────────────────────────────
function plansView(){
  const l=state.license,pro=state.tier==='pro';
  const cell=v=>v===true?'<span class="yes" aria-label="Có">✓</span>'
              :v===false?'<span class="no" aria-label="Không">—</span>':esc(String(v));
  return `<div class="set-row col"><div><b>Free và Pro khác nhau ở đâu</b>
    <p>${l.selling
      ? `Bạn đang dùng bản <b>${pro?'Pro':'Free'}</b>.`
      : 'Hôm nay <b>mọi tính năng đều đang mở cho tất cả mọi người</b> — chưa bán, chưa ai bị giới hạn gì. Bảng dưới là ranh giới sẽ áp dụng khi bắt đầu bán.'}</p></div>
    <table class="plans"><thead><tr><th></th><th>Free</th><th class="${pro&&l.selling?'on':''}">Pro</th></tr></thead>
      <tbody>${state.plans.differences.map(d=>`<tr><th>${esc(d.label)}</th><td>${cell(d.free)}</td><td>${cell(d.pro)}</td></tr>`).join('')}</tbody></table>
    <p class="small-note"><b>Vòng lặp cốt lõi miễn phí vĩnh viễn:</b> ${state.plans.alwaysFree.map(esc).join(' · ')}.</p>
    <p class="small-note">Tụt xuống Free <b>không bao giờ làm mất credit</b> bạn đã kiếm, và <b>không xóa mục nào</b> khỏi danh sách chặn — bạn chỉ không thêm được mục mới quá hạn mức. Riêng phần chặn ứng dụng và game Windows thì ngừng hoạt động, vì đó là tính năng của bản Pro; chặn website vẫn chạy như thường.</p></div>`;
}

function updateView(){
  const u=state.system.update;
  const ban=v=>v?`bản ${esc(v)}`:'bản mới';
  if(!u||!u.supported)
    return `<div class="set-row"><div><b>Cập nhật</b><p>Bản đang chạy từ mã nguồn nên không tự cập nhật. Bản đã cài đặt sẽ tự kiểm tra bản mới.</p></div>
      <span class="chip">Không áp dụng</span></div>`;

  const body={
    idle:      ()=>[`Đang dùng bản mới nhất.`,`<button class="ghost small" data-system="updateCheck">Kiểm tra lại</button>`],
    checking:  ()=>[`Đang kiểm tra…`,''],
    available: ()=>[`Có ${ban(u.version)}. Tải về rồi cài khi bạn sẵn sàng — không tự tải để khỏi tốn dung lượng mạng của bạn.`,
                    `<button class="primary small" data-system="updateDownload">Tải bản mới</button>`],
    downloading:()=>[`Đang tải ${ban(u.version)}… ${u.percent}%`,''],
    ready:     ()=>[`${ban(u.version)} đã tải xong. Cài đặt sẽ đóng ứng dụng rồi mở lại.`,
                    `<button class="primary small" data-system="updateInstall">Cài và khởi động lại</button>`],
    error:     ()=>[`Không kiểm tra được bản mới: ${esc(u.error||'lỗi không rõ')}`,
                    `<button class="ghost small" data-system="updateCheck">Thử lại</button>`],
  }[u.status]||(()=>['','']);

  const [text,button]=body();
  const chan=state.session
    ? 'Đang chạy phiên tập trung nên chưa cài được — đóng ứng dụng giữa phiên là mất credit đang tích lũy.'
    : locked()
      ? 'Đang trong chế độ khóa nên chưa cài được: lúc ứng dụng tắt để cài, phần chặn ứng dụng Windows sẽ ngừng hoạt động.'
      : '';
  const nen=u.status==='ready'&&chan;

  return `<div class="set-row"><div><b>Cập nhật</b><p>${text}${nen?`<br><b>${chan}</b>`:''}</p></div>
    ${nen?'':button}</div>`;
}

const CANH_BAO_AN_HAN=7;
function licenseView(){
  const l=state.license;
  let than,canh='';
  if(!l.hasKey)
    than=l.selling
      ? 'Chưa có mã trên máy này. Dán mã bạn nhận qua email để mở khóa bản Pro.'
      : 'Chưa có mã nào trên máy này. Khi mở bán, bạn dán mã nhận qua email vào đây.';
  else if(l.status==='active'){
    than=`<b>Bản Pro đang hoạt động</b> trên máy này.`;
    if(typeof l.graceDaysLeft==='number'&&l.graceDaysLeft<=CANH_BAO_AN_HAN)
      canh=`<div class="warn">Đã ${l.graceDays-l.graceDaysLeft} ngày không kết nối được tới máy chủ bản quyền.
        Máy này giữ bản Pro thêm <b>${l.graceDaysLeft} ngày</b> nữa. Nối mạng và mở lại ứng dụng là xong —
        credit và danh sách chặn của bạn không bị ảnh hưởng dù có chuyện gì.</div>`;
  }
  else if(l.status==='revoked')
    than=`<b>Mã này đã bị thu hồi</b> — thường là do đơn hàng được hoàn tiền hoặc bị hủy.
      Nếu bạn cho rằng đây là nhầm lẫn, gửi góp ý trong mục Ứng dụng kèm email bạn đã dùng để mua.`;
  else
    than=`<b>Chưa xác minh được mã này.</b> Gỡ mã rồi dán lại để thử kích hoạt một lần nữa.`;

  return `<div class="set-row col"><div><b>Bản quyền</b>
    <p>${than}</p></div>
    ${canh}
    ${l.hasKey?`<p class="small-note key-line"><code>${esc(l.maskedKey)}</code></p>`:
      `<form class="preset-add" data-form="licenseActivate"><input class="field" name="key" type="text" spellcheck="false" autocomplete="off" placeholder="XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX" aria-label="Mã bản quyền" required><button class="primary small">Kích hoạt</button></form>`}
    ${l.hasKey?`<p class="small-note quiet-row">Đổi sang máy khác?
      <button class="link" data-system="licenseRemove"
        data-ask="Gỡ mã bản quyền khỏi máy này?"
        data-ask-text="Máy này sẽ trở lại bản Free. Một lượt kích hoạt được trả lại để bạn dùng mã đó cho máy khác, và bạn dán lại mã ở đây bất cứ lúc nào. Credit và danh sách chặn không bị ảnh hưởng.">Gỡ mã khỏi máy này</button></p>`:''}</div>`;
}

const ICON={
  blocker:'<path d="M9 7V3M15 7V3M7 7h10v5a5 5 0 0 1-10 0z"/><path d="M12 17v4"/>',
  look:'<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor" stroke="none"/>',
  session:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  lock:'<rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  about:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="7.8" r="0.9" fill="currentColor" stroke="none"/>',
  license:'<circle cx="8" cy="12" r="4"/><path d="M12 12h9M18 12v4M15 12v3"/>',
  app:'<path d="M12 3 3 7.5v9L12 21l9-4.5v-9z"/><path d="M3 7.5 12 12l9-4.5M12 12v9"/>',
};
const svgIcon=id=>`<svg class="tab-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[id]}</svg>`;

function cacBuocThuCong(kemMaGhepNoi=true){
  return `<ol class="steps"><li>Nhấn <b>Mở thư mục tiện ích</b>.</li><li>Vào <code>chrome://extensions</code> (Edge: <code>edge://extensions</code>).</li><li>Bật <b>Developer mode</b>, chọn <b>Load unpacked</b> và chọn thư mục vừa mở.</li><li>${kemMaGhepNoi?'Sao chép mã ghép nối, dán vào popup tiện ích rồi kết nối.':'Dán mã ghép nối ở trên vào popup tiện ích rồi kết nối.'}</li></ol>
  <div class="actions start"><button class="ghost small" data-system="extensionFolder">Mở thư mục tiện ích</button>${kemMaGhepNoi?'<button class="primary small" data-system="copyPairing">Sao chép mã ghép nối</button>':''}</div>`;
}

function tienIchCu(){
  const e=state.system.extension;
  if(!e||!e.outdated)return '';
  const ten=e.version?`bản ${esc(e.version)}`:'một bản cũ';
  return `<div class="warn"><b>Tiện ích đang là ${ten}, cũ hơn ứng dụng.</b>
    Nó vẫn chặn đúng và vẫn giữ hạn chế độ khóa — chỉ là màn hình chặn chưa đổi credit
    được tại chỗ, bạn phải quay lại ứng dụng. Cài từ cửa hàng thì Chrome tự cập nhật;
    nạp thủ công thì nạp lại thư mục tiện ích. Cần bản ${esc(e.wanted)} trở lên.</div>`;
}

function cacBuocGhepNoi(){
  if(!state.system.extensionUrl)return cacBuocThuCong();
  return `<ol class="steps"><li>Nhấn <b>Cài tiện ích</b> — trang cửa hàng mở ra, bấm <b>Add to Chrome</b>.</li><li>Sao chép mã ghép nối, dán vào popup tiện ích rồi kết nối.</li></ol>
  <div class="actions start"><button class="ghost small" data-system="openExtensionStore">Cài tiện ích</button><button class="primary small" data-system="copyPairing">Sao chép mã ghép nối</button></div>`;
}

function tabBlocker(){
  const connected=state.system.extensionConnected;
  const store=state.system.extensionUrl;
  if(connected){
    return `<div class="set-row"><div><b>Bộ chặn website</b><p>Đang chặn ${state.targets.length} website${state.system.extension?.version?` · tiện ích bản ${esc(state.system.extension.version)}`:''}.${state.system.bridgeError?'<br>'+esc(state.system.bridgeError):''}</p></div><span class="chip on">Đang chạy</span></div>
    ${tienIchCu()}
    <details class="thu-cong"><summary>Cài tiện ích trên trình duyệt khác, hoặc ghép nối lại</summary>
      ${cacBuocGhepNoi()}
      ${store?`<p class="small-note">Chạy từ mã nguồn thì nạp thủ công: mở thư mục tiện ích, vào <code>chrome://extensions</code>, bật Developer mode rồi Load unpacked.</p>
      <div class="actions start"><button class="ghost small" data-system="extensionFolder">Mở thư mục tiện ích</button></div>`:''}
    </details>`;
  }
  return `<div class="set-row"><div><b>Bộ chặn website</b><p>Chưa chặn được website nào — tiện ích không kết nối.${state.system.bridgeError?'<br>'+esc(state.system.bridgeError):''}</p></div><span class="chip">Chưa chạy</span></div>
  <p class="small-note">Chỉ phải làm một lần. Mã ghép nối được giữ lại, nên các lần mở ứng dụng sau tiện ích tự kết nối lại trong vài giây.</p>
  ${cacBuocGhepNoi()}
  ${store?`<details class="thu-cong"><summary>Chạy từ mã nguồn? Nạp tiện ích thủ công</summary>${cacBuocThuCong(false)}</details>`:''}`;
}

function tabLook(){
  const themes=[['system','Theo hệ thống'],['light','Sáng'],['dark','Tối']];
  return `<div class="set-row col"><div><b>Giao diện</b><p>Mặc định đi theo cài đặt sáng/tối của Windows.</p></div>
    <span class="seg" role="group" aria-label="Chủ đề giao diện">${themes.map(([id,name])=>`<button class="${state.theme===id?'on':''}" data-theme="${id}">${name}</button>`).join('')}</span></div>`;
}

function tabSession(){
  return `<div class="set-row col"><div><b>Khung thời gian</b><p>Các mốc hiện sẵn trên màn hình chính. Giữ từ 1 đến ${state.maxPresets} mốc; ngoài các mốc này vẫn luôn có ô “Khác”.</p></div>
    <div class="preset-edit">
      ${state.presets.map(m=>`<span class="preset-chip">${m} phút${state.presets.length>1?`<button class="x" data-preset-remove="${m}" aria-label="Bỏ khung ${m} phút">×</button>`:''}</span>`).join('')}
      ${state.presets.length<state.maxPresets?`<form class="preset-add" data-form="presetAdd"><input class="field narrow" name="minutes" type="number" min="1" max="180" placeholder="phút" aria-label="Số phút cho khung mới" required><button class="ghost small">Thêm mốc</button></form>`:'<span class="preset-note">Đã đủ mốc. Bỏ bớt một mốc để thêm mốc khác.</span>'}
    </div></div>
  <div class="set-row"><div><b>Ngưỡng không hoạt động</b><p>Không chạm chuột hay bàn phím quá lâu sẽ hủy phiên. Cơ chế này chỉ giảm việc treo máy, không xác minh được bạn đang học.</p></div>
    <select id="idle" class="field mins" aria-label="Ngưỡng không hoạt động" ${state.session?'disabled':''}>${[120,300,600,900].map(n=>`<option value="${n}" ${state.idleSeconds===n?'selected':''}>${n/60} phút</option>`).join('')}</select></div>
  <div class="set-row col"><div><b>Bảng quy đổi</b><p>Tỉ lệ cố định, không đổi được: 5 phút tập trung bằng 1 credit.</p></div>
    <div class="ratio"><div><span>Tập trung</span><span>Nhận được</span></div>${[25,50,90].map(m=>`<div><span>${m} phút</span><span>${creditsFor(m)} credit</span></div>`).join('')}</div></div>`;
}

function tabLock(){
  return `<div class="set-row col"><div><b>Chế độ khóa</b><p>${locked()
    ? `Đang khóa, còn <b>${hhmm(state.lockUntil-state.now)}</b>. Không có cách nào rút ngắn — kể cả xóa dữ liệu.`
    : 'Khóa cứng trong một khoảng thời gian: không đổi được credit, không bỏ chặn được website, không xóa được dữ liệu, và không ngắt được tiện ích. Không hủy được sau khi bật.'}</p></div>
    ${locked()?'':`<div class="preset-edit">${state.lockPacks.map(m=>`<button class="ghost small" data-lock="${m}">${hhmm(m*60000)}</button>`).join('')}</div>`}</div>`;
}

function tabLicense(){return licenseView()+plansView();}

// ── View 2: Thống kê (Apple Screen Time Analytics) ───────────────────────────
const STATS_RANGES=[{n:7,ten:'7 ngày'},{n:30,ten:'30 ngày'},{n:90,ten:'90 ngày'},{n:0,ten:'Tất cả'}];

function daysBack(n){
  const by=new Map(state.history.map(d=>[d.day,d]));
  const co=state.history.length?state.history[state.history.length-1].day:null;
  const out=[];
  const dem=n||Math.max(1,ngayTu(co));
  for(let i=dem-1;i>=0;i--){
    const d=new Date(state.now);d.setDate(d.getDate()-i);
    const key=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    out.push({...(by.get(key)||{day:key,minutes:0,completed:0,interrupted:0,earned:0}),dow:d.getDay(),today:i===0});
  }
  return out;
}
function ngayTu(day){
  if(!day)return 1;
  const a=new Date(day+'T00:00:00'),b=new Date(state.now);
  return Math.floor((b-a)/86400000)+1;
}
const congDon=rows=>rows.reduce((a,d)=>({
  phut:a.phut+(d.minutes||0),xong:a.xong+(d.completed||0),
  do_:a.do_+(d.interrupted||0),credit:a.credit+(d.earned||0),
  ngay:a.ngay+(d.minutes?1:0),
}),{phut:0,xong:0,do_:0,credit:0,ngay:0});

function chuoi(rows){
  let dai=0,tam=0;
  for(const d of rows){if(d.minutes){tam++;dai=Math.max(dai,tam);}else tam=0;}
  let nay=0;
  for(let i=rows.length-1;i>=0;i--){
    const d=rows[i];
    if(d.minutes){nay++;continue;}
    if(d.today&&nay===0)continue;
    break;
  }
  return {nay,dai};
}

function luoiNhiet(rows){
  const dinh=Math.max(25,...rows.map(d=>d.minutes));
  const tuan=[];let cot=[];
  for(let i=0;i<rows[0].dow;i++)cot.push(null);
  for(const d of rows){cot.push(d);if(cot.length===7){tuan.push(cot);cot=[];}}
  if(cot.length)tuan.push(cot);
  const muc=m=>!m?0:m>=dinh*.75?4:m>=dinh*.5?3:m>=dinh*.25?2:1;
  const thang=[];
  for(const c of tuan){
    const dau=c.find(Boolean);
    const t=dau?dau.day.slice(5,7):'';
    thang.push(t!==thang.at(-1)?.t?{t,nhan:['','Th1','Th2','Th3','Th4','Th5','Th6','Th7','Th8','Th9','Th10','Th11','Th12'][Number(t)]}:{t,nhan:''});
  }
  return `<div class="heat-wrap"><div class="heat">
    <div class="heat-dow"><span></span><span>T2</span><span></span><span>T4</span><span></span><span>T6</span><span></span></div>
    <div class="heat-grid">${tuan.map((c,i)=>`<div class="heat-col">
      <span class="heat-month">${thang[i].nhan}</span>
      ${Array.from({length:7},(_,j)=>{const d=c[j];
        return d?`<i class="heat-cell lv${muc(d.minutes)} ${d.today?'now':''}" title="${d.day}: ${d.minutes} phút"></i>`
                :'<i class="heat-cell empty"></i>';}).join('')}
    </div>`).join('')}</div>
  </div></div>
  <div class="heat-key"><span>Ít</span>${[0,1,2,3,4].map(l=>`<i class="heat-cell lv${l}"></i>`).join('')}<span>Nhiều</span></div>`;
}

function gioPhut(m){
  if(m<60)return `${m} phút`;
  const g=Math.floor(m/60),p=m%60;
  return p?`${g} giờ ${p} phút`:`${g} giờ`;
}
const ngayVn=day=>`${day.slice(8)}/${day.slice(5,7)}`;

function analyticsView(){
  const toiDa=state.historyDays;
  const range=STATS_RANGES.find(r=>r.n===statsRange)||STATS_RANGES[0];
  const soNgay=range.n===0?0:Math.min(range.n,toiDa);
  const rows=daysBack(soNgay);
  const t=congDon(rows);
  const tb=t.ngay?Math.round(t.phut/t.ngay):0;
  const ks=chuoi(rows);
  const nhat=rows.reduce((a,d)=>d.minutes>(a?.minutes||0)?d:a,null);

  let soSanh='';
  if(range.n&&state.history.length>range.n){
    const truoc=congDon(daysBack(range.n*2).slice(0,range.n));
    if(truoc.phut>0){
      const chenh=Math.round((t.phut-truoc.phut)/truoc.phut*100);
      const huong=chenh>0?'len':chenh<0?'xuong':'ngang';
      soSanh=`<span class="delta ${huong}">${chenh>0?'+':''}${chenh}%</span> so với ${range.n} ngày trước đó`;
    }
  }

  const chips=STATS_RANGES.map(r=>{
    const khoa=r.n===0?toiDa<365:r.n>toiDa;
    return `<button class="chip-btn small ${statsRange===r.n?'on':''}" data-stats-range="${r.n}" ${khoa?'disabled title="Bản Pro xem lại được toàn bộ lịch sử"':''}>${r.ten}</button>`;
  }).join('');

  const coDuLieu=rows.some(d=>d.minutes||d.interrupted);
  const dinh=Math.max(50,...rows.map(d=>d.minutes));

  return `<div id="view-analytics" class="stage-container">
    <div class="stats-header-bar">
      <div>
        <div class="chips" style="margin:0;justify-content:flex-start">${chips}</div>
        <p class="stat-range" style="margin-top:8px">${range.n===0?`Toàn bộ lịch sử · ${rows.length} ngày`:`${soNgay} ngày gần nhất`}${soSanh?' · '+soSanh:''}</p>
      </div>
      <button class="primary small" data-nav="focus">+ Phiên tập trung mới</button>
    </div>

    <div class="stats-top-grid">
      <div class="macos-card metric-card">
        <span class="card-kicker">Trung bình mỗi ngày</span>
        <div class="metric-val"><b>${tb}</b><span>phút</span></div>
        <p class="metric-sub green">${t.ngay?`Trên ${t.ngay} ngày có tập trung`:'Bắt đầu một phiên hôm nay'}</p>
      </div>
      <div class="macos-card metric-card">
        <span class="card-kicker">Tổng thời gian</span>
        <div class="metric-val"><b>${gioPhut(t.phut)}</b></div>
        <p class="metric-sub">${t.xong} phiên hoàn tất · ${t.do_} phiên bỏ dở</p>
      </div>
      <div class="macos-card metric-card">
        <span class="card-kicker">Credit hiện có</span>
        <div class="metric-val"><b class="blue">${num(state.credits)}</b><span>credit</span></div>
        <p class="metric-sub">Đổi được <b>${num(state.credits)} phút</b> mở tạm</p>
      </div>
    </div>

    <div class="stat-grid">
      <div class="macos-card stat-mini"><span class="label">Tổng thời gian</span><b>${gioPhut(t.phut)}</b></div>
      <div class="macos-card stat-mini"><span class="label">Trung bình mỗi ngày</span><b>${tb} phút</b></div>
      <div class="macos-card stat-mini"><span class="label">Chuỗi hiện tại</span><b>${ks.nay} ngày</b></div>
      <div class="macos-card stat-mini"><span class="label">Chuỗi dài nhất</span><b>${ks.dai} ngày</b></div>
      <div class="macos-card stat-mini"><span class="label">Phiên hoàn tất</span><b>${t.xong}</b></div>
      <div class="macos-card stat-mini"><span class="label">Phiên bỏ dở</span><b>${t.do_}</b></div>
      <div class="macos-card stat-mini"><span class="label">Credit đã kiếm</span><b>${num(Number(t.credit.toFixed(2)))}</b></div>
      <div class="macos-card stat-mini"><span class="label">Ngày nhiều nhất</span><b>${nhat&&nhat.minutes?`${nhat.minutes} phút`:'—'}</b>${nhat&&nhat.minutes?`<span class="sub">${ngayVn(nhat.day)}</span>`:''}</div>
    </div>

    ${!coDuLieu?`<div class="empty big">Chưa có ngày nào trong khoảng này. Hoàn tất một phiên tập trung để bắt đầu.</div>`:
      soNgay&&soNgay<=7
      ? `<div class="macos-card chart-card">
          <div class="chart-head">
            <div>
              <h2>Thời gian tập trung trong tuần</h2>
              <p>Phân bổ thời gian tập trung sâu 7 ngày gần nhất</p>
            </div>
          </div>
          <div class="chart-goal-line">Mục tiêu gợi ý: 50 phút/ngày</div>
          <div class="analytics-bars">
            ${rows.map(d=>{
              const pct=d.minutes?Math.max(8,Math.round(d.minutes/dinh*100)):4;
              const cls=d.minutes?(d.today?'today':'active'):'';
              return `<div class="analytics-bar-col" title="${d.day}: ${d.minutes} phút">
                <span class="analytics-bar-val">${d.minutes}p</span>
                <div class="analytics-bar-track"><div class="analytics-bar-fill ${cls}" style="height:${pct}%"></div></div>
                <span class="analytics-bar-lbl ${d.today?'today':''}">${['CN','T2','T3','T4','T5','T6','T7'][d.dow]}</span>
              </div>`;
            }).join('')}
          </div>
        </div>`
      : `<div class="macos-card chart-card">
          <div class="chart-head"><div><h2>Nhịp tập trung</h2><p>Mỗi ô là một ngày. Ô càng đậm càng nhiều phút.</p></div></div>
          ${luoiNhiet(rows)}
        </div>`}

    <div class="macos-card chart-card">
      <div class="chart-head"><div><h2>Theo ngày</h2><p>Chỉ đếm phiên hoàn tất trọn vẹn.</p></div></div>
      ${proNote(`Bản Free xem lại được <b>${toiDa} ngày</b> gần nhất. Bản Pro xem lại được toàn bộ, từ ngày cài — dữ liệu những ngày trước đó vẫn nằm trên máy bạn và không bị xóa.`)||''}
      <div class="ratio">
        <div><span>Ngày</span><span>Tập trung · nhận được</span></div>
        ${(()=>{
          const co=rows.filter(d=>d.minutes||d.interrupted).reverse();
          return co.length
            ? co.map(d=>`<div><span>${ngayVn(d.day)}${d.today?' · hôm nay':''}</span><span>${d.minutes} phút · ${num(d.earned)} credit${d.interrupted?` · ${d.interrupted} phiên dở`:''}</span></div>`).join('')
            : '<div><span>Chưa có ngày nào</span><span>Hoàn tất một phiên để bắt đầu</span></div>';
        })()}
      </div>
    </div>
  </div>`;
}

function tabAbout(){
  const moi=CHANGELOG.slice(0,4);
  return `<div class="set-row col"><div><b>The Brain Project ${esc(state.system.version)}</b>
    <p>Một vòng lặp duy nhất: tập trung để kiếm credit, đổi credit để mở thứ gây nghiện.
    Dự án cá nhân, không phải công ty. Mã nguồn công khai.</p></div>
    <div class="actions start"><button class="ghost small" data-system="openSite">Trang giới thiệu</button><button class="ghost small" data-system="openRepo">Mã nguồn</button></div></div>

  <div class="set-row col"><div><b>Quyền riêng tư</b>
    <p>Không có tài khoản, không có bộ theo dõi, không có máy chủ nào giữ dữ liệu của bạn. Dữ liệu nằm trên
    máy bạn và được mã hóa theo tài khoản Windows. Tiện ích đọc địa chỉ tab để đối chiếu danh sách chặn, nhưng
    <b>không lưu và không gửi đi đâu</b> — kể cả về ứng dụng này.</p>
    <p>Ứng dụng nối ra Internet đúng hai việc: hỏi GitHub xem có bản mới không, và kiểm mã bản quyền nếu bạn đã
    mua. Cả hai đều không kèm dữ liệu tập trung, danh sách chặn hay số credit của bạn.</p></div>
    <div class="actions start"><button class="ghost small" data-system="openPrivacy">Đọc chính sách đầy đủ</button></div></div>

  <div class="set-row col"><div><b>Có gì mới</b><p>Bốn bản gần nhất.</p></div>
    <div class="changelog">${moi.map(v=>`<div class="cl-ver"><b>${esc(v.v)}</b><ul>${v.items.map(i=>`<li>${i}</li>`).join('')}</ul></div>`).join('')}</div></div>`;
}

function tabApp(){
  return `${updateView()}
  <div class="set-row"><div><b>Góp ý</b><p>Kẹt ở đâu, thấy chỗ nào khó hiểu, hay muốn xin thêm tính năng — nói thẳng với tác giả. Ứng dụng không thu thập gì về bạn, nên đây là cách duy nhất tôi biết được điều gì đang không ổn.</p></div>
    <div class="actions start"><button class="ghost small" data-system="feedbackIssues">Mở GitHub</button><button class="primary small" data-system="feedbackEmail">Gửi email</button></div></div>
  <div class="set-row"><div><b>Khi bấm dấu X</b><p>Chặn ứng dụng và game chỉ hoạt động khi ứng dụng còn chạy. Thu nhỏ xuống khay thì nó vẫn chặn; thoát hẳn thì không. <b>Chặn website không bị ảnh hưởng</b> — tiện ích tự giữ danh sách.</p></div>
    ${state.system.packaged||state.closeAction?`<div class="seg">
      <button data-close-action="tray" class="${state.closeAction==='tray'?'on':''}">Thu nhỏ xuống khay</button>
      <button data-close-action="quit" class="${state.closeAction==='quit'?'on':''}">Thoát hẳn</button>
    </div>`:`<span class="chip">Sẽ hỏi lần đầu bạn đóng</span>`}</div>
  <div class="set-row"><div><b>Chạy cùng Windows</b><p>Lớp chặn ứng dụng và lớp phủ chỉ hoạt động khi ứng dụng đang chạy. Không bật mục này thì sau mỗi lần khởi động lại máy, chúng đơn giản là không bật cho tới khi bạn tự mở ứng dụng. <b>Chặn website thì không ảnh hưởng</b> — tiện ích tự giữ danh sách.${state.system.startup?' Khi Windows tự chạy, cửa sổ mở ra ở dạng thu nhỏ.':''}</p></div>
    ${state.system.packaged
      ? `<button class="ghost small" data-startup="${state.system.startup?'off':'on'}">${state.system.startup?'Đang bật · Tắt đi':'Bật'}</button>`
      : `<span class="chip">Chỉ ở bản đã cài</span>`}</div>
  <div class="set-row"><div><b>Dữ liệu</b><p>Chỉ lưu trên máy này và mã hóa theo tài khoản Windows. Phiên bản ${esc(state.system.version)}.${state.license.hasKey?' Bản quyền nằm ở file riêng, nên xóa dữ liệu <b>không</b> làm mất mã bạn đã mua.':''}</p></div><button class="ghost danger" data-system="reset" ${locked()?'disabled':''}>Xóa toàn bộ</button></div>`;
}

function setupTabs(){
  const t=[
    {id:'blocker', ten:'Bộ chặn',     view:tabBlocker},
    {id:'session', ten:'Phiên',       view:tabSession},
    {id:'lock',    ten:'Chế độ khóa', view:tabLock, an:!state.lockedMode},
    {id:'look',    ten:'Giao diện',   view:tabLook},
    {id:'license', ten:'Bản quyền',   view:tabLicense},
    {id:'app',     ten:'Ứng dụng',    view:tabApp},
    {id:'about',   ten:'Giới thiệu',  view:tabAbout},
  ];
  return t.filter(x=>!x.an);
}

function setupView(){
  const tabs=setupTabs();
  if(!tabs.some(t=>t.id===setupTab))setupTab=tabs[0].id;
  const hien=tabs.find(t=>t.id===setupTab);
  return `<nav class="setup-rail" role="tablist" aria-label="Mục cài đặt">
    ${tabs.map(t=>`<button role="tab" aria-selected="${t.id===setupTab}" data-setup-tab="${t.id}" class="${t.id===setupTab?'on':''}">${svgIcon(t.id)}<span>${t.ten}</span></button>`).join('')}
  </nav>
  <div class="setup-panel" role="tabpanel">${hien.view()}</div>`;
}

// ── Render chính & Live Tick ─────────────────────────────────────────────────
const signature=s=>JSON.stringify({...s,now:0,session:s.session?{...s.session,elapsedMs:0}:null,grants:s.grants.map(g=>({...g,until:0})),lastSession:0});

function render(){
  if(!state)return;
  if(state.theme==='system')delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme=state.theme;

  const themeNow=effectiveTheme();
  document.querySelectorAll('#theme-segmented .macos-segmented-btn').forEach(btn=>{
    btn.classList.toggle('active',btn.dataset.theme===themeNow);
  });

  if(!custom&&!state.presets.includes(minutes))minutes=state.presets[0];

  const connected=state.system.extensionConnected;
  const trangThai=connected?`Đang chặn ${state.targets.length} website`:'Chưa chặn được website nào';
  const statusEl=$('#status');
  statusEl.textContent=trangThai;
  statusEl.title=trangThai;
  statusEl.classList.toggle('on',connected);
  statusEl.classList.toggle('unlocked',openGrants().length>0);

  const gate=!state.paired;
  const sb=$('#app-sidebar');
  if(gate){
    sb.classList.add('hidden');
    $('#sidebar-toggle').classList.add('hidden');
    $('#toolbar-breadcrumb').textContent='Thiết lập ban đầu';
    $('#main').innerHTML=gateView();
  } else {
    sb.classList.remove('hidden');
    $('#sidebar-toggle').classList.remove('hidden');
    sb.innerHTML=sidebarView();
    if(activeView==='analytics'){
      $('#toolbar-breadcrumb').textContent='Thống kê & Thời gian sử dụng';
      $('#main').innerHTML=analyticsView();
    } else {
      $('#toolbar-breadcrumb').textContent='Tập trung & Giới hạn';
      $('#main').innerHTML=readyView();
    }
  }

  if($('#setup').open)$('#setup-body').innerHTML=setupView();
  if($('#redeem-dialog').open)renderRedeemDialog();
  lastSignature=signature(state);
  live();
  requestAnimationFrame(positionAllThumbs);
}

function live(){
  if(!state)return;
  const timer=$('#timer'),ss=state.session;
  const arc=$('#focus-progress-arc');
  if(ss&&ss.mode==='away'&&!ss.lockedAt){
    if(timer)timer.textContent=Math.max(0,Math.ceil((ss.armedUntil-state.now)/1000));
  } else if(ss&&timer){
    timer.textContent=mmss(ss.durationMs-ss.elapsedMs);
    const pct=Math.min(100,ss.elapsedMs/ss.durationMs*100);
    const bar=$('#bar');if(bar)bar.style.width=pct+'%';
    if(arc){
      const ratio=ss.durationMs>0?Math.min(1,Math.max(0,1-ss.elapsedMs/ss.durationMs)):0;
      arc.style.strokeDashoffset=(RING_CIRCUMFERENCE*(1-ratio)).toFixed(2);
    }
    const now=earned(ss);
    const e1=$('#earning'),e2=$('#earning-risk');
    if(e1)e1.textContent=now;if(e2)e2.textContent=now;
  }
  const il=$('#idle-left');
  if(il&&ss&&ss.warnUntil)il.textContent=Math.max(0,Math.ceil((ss.warnUntil-state.now)/1000));

  const grants=openGrants();
  if(grants.length&&!ss){
    const soonest=Math.min(...grants.map(g=>g.until));
    const gDisp=$('#grant-timer-display');if(gDisp)gDisp.textContent=mmss(soonest-state.now);
    const sUnlock=$('#sidebar-unlock-left');if(sUnlock)sUnlock.textContent=mmss(soonest-state.now);
  }
  for(const el of document.querySelectorAll('[data-left]')){
    const g=grantFor(el.dataset.left);
    if(g)el.textContent=mmss(g.until-state.now);
  }
  const left=$('#lock-left');if(left&&locked())left.textContent=hhmm(state.lockUntil-state.now);
  const sLeft=$('#sidebar-lock-left');if(sLeft&&locked())sLeft.textContent=hhmm(state.lockUntil-state.now);
}

// ── Sự kiện người dùng ───────────────────────────────────────────────────────
document.addEventListener('click',async e=>{
  if(e.target.id==='drawer-overlay'){setSidebarOpen(false);return;}
  const b=e.target.closest('button');if(!b)return;

  if(b.id==='sidebar-toggle'){setSidebarOpen(!sidebarOpen);return;}
  if(b.id==='open-setup'||b.id==='warn-setup'){$('#setup-body').innerHTML=setupView();$('#setup').showModal();return;}
  if(b.id==='setup-close'||b.id==='setup-done'){$('#setup').close();return;}
  if(b.id==='open-stats'){statsRange=7;activeView='analytics';setSidebarOpen(false);render();return;}
  if(b.id==='open-redeem-sheet'||b.id==='header-redeem-btn'){openRedeemDialog();return;}
  if(b.id==='redeem-close'||b.id==='redeem-cancel'){$('#redeem-dialog').close();return;}
  if(b.dataset.redeemTarget){redeemTargetId=b.dataset.redeemTarget;renderRedeemDialog();return;}
  if(b.dataset.redeemMins){redeemMinutes=Number(b.dataset.redeemMins);renderRedeemDialog();return;}
  if(b.id==='redeem-submit'){
    if(!redeemTargetId)return;
    $('#redeem-dialog').close();
    if(await act('redeem',{id:redeemTargetId,minutes:redeemMinutes}))toast('Đã mở tạm. Bạn có thể truy cập ngay.');
    return;
  }
  if(b.dataset.nav){
    activeView=b.dataset.nav;
    if(activeView==='analytics')statsRange=7;
    setSidebarOpen(false);
    render();
    return;
  }
  if(b.dataset.setupTab){setupTab=b.dataset.setupTab;$('#setup-body').innerHTML=setupView();$('.setup-panel').scrollTop=0;return;}
  if(b.dataset.statsRange!==undefined){statsRange=Number(b.dataset.statsRange);$('#main').innerHTML=analyticsView();return;}
  if(b.dataset.mode){sessionMode=b.dataset.mode;render();return;}
  if(b.id==='add-app'){pickApp();return;}
  if(b.dataset.exe){
    $('#confirm').close();$('#confirm-yes').style.display='';
    if(await act('appAdd',{exe:b.dataset.exe,name:b.dataset.name}))toast(`Đã chặn ${b.dataset.name}.`);
    return;
  }
  if(b.dataset.quickSite){
    if(await act('targetAdd',{domain:b.dataset.quickSite}))toast(`Đã thêm ${b.dataset.quickSite} vào danh sách chặn.`);
    return;
  }
  if(b.dataset.theme){act('settings',{theme:b.dataset.theme});return;}
  if(b.dataset.lock){
    const m=Number(b.dataset.lock);
    ask(`Khóa cứng trong ${hhmm(m*60000)}?`,
      `Không có cách nào hủy hay rút ngắn. Trong ${hhmm(m*60000)} tới bạn sẽ không đổi được credit, không bỏ chặn được website nào, không xóa được dữ liệu và không ngắt được tiện ích. Tắt ứng dụng cũng không mở khóa. Credit bạn kiếm trong lúc khóa vẫn được cộng bình thường.`,
      async()=>{if(await act('lock',{minutes:m}))toast(`Đã khóa trong ${hhmm(m*60000)}.`);});
    return;
  }
  if(b.dataset.presetRemove){const gone=Number(b.dataset.presetRemove);act('settings',{presets:state.presets.filter(m=>m!==gone)});return;}
  if(b.dataset.startup){system('startup',{on:b.dataset.startup==='on'});return;}
  if(b.dataset.closeAction){act('settings',{closeAction:b.dataset.closeAction});return;}
  if(b.dataset.blockBrowser){
    const exe=b.dataset.blockBrowser,ten=b.dataset.blockName||exe;
    ask(`Chặn ${ten}?`,
      `${ten} sẽ vào danh sách chặn như một ứng dụng: mỗi lần nó lên tiền cảnh, một lớp phủ che nó lại cho tới khi bạn đổi credit. Không tiến trình nào bị giết. Bỏ chặn bất cứ lúc nào ở danh sách ứng dụng.`,
      async()=>{if(await act('appAdd',{exe,name:ten}))toast(`Đã chặn ${ten}.`);});
    return;
  }
  if(b.dataset.system){
    const hoi=b.dataset.ask;
    if(hoi)ask(hoi,b.dataset.askText||'',()=>system(b.dataset.system));
    else system(b.dataset.system);
    return;
  }
  if(b.dataset.preset){
    custom=b.dataset.preset==='custom';
    if(!custom)minutes=Number(b.dataset.preset);
    render();
    $('#custom')?.focus();
    return;
  }
  const a=b.dataset.action,id=b.dataset.id;if(!a)return;
  if(a==='start')await act('start',{minutes,mode:sessionMode});
  else if(a==='cancel')ask('Dừng phiên tập trung?',`Bạn sẽ mất ${earned(state.session)} credit đã tích lũy trong phiên này.`,()=>act('cancel'));
  else if(a==='redeem'){
    const m=Number(document.getElementById('m-'+id).value);
    ask(`Mở ${id} trong ${m} phút?`,`${m} credit bị trừ ngay khi xác nhận và thời gian bắt đầu tính từ lúc đó, kể cả khi bạn chưa mở website. Kết thúc sớm không hoàn credit.`,
      async()=>{if(await act('redeem',{id,minutes:m}))toast('Đã mở. Bạn có thể truy cập ngay.');});
  }
  else if(a==='endGrant')ask('Kết thúc sớm mục này?','Mục này bị chặn lại ngay. Credit đã đổi không được hoàn lại.',()=>act('endGrant',{id}));
  else if(a==='endAll')ask('Kết thúc tất cả?','Mọi mục đang mở sẽ bị chặn lại ngay. Credit đã đổi không được hoàn lại.',()=>act('endGrant'));
  else if(a==='targetDelete')ask(`Bỏ chặn ${id}?`,'Website này sẽ không còn bị chặn và biến mất khỏi danh sách đổi credit.',()=>act('targetDelete',{id}));
});

document.addEventListener('submit',async e=>{
  const form=e.target.closest('form[data-form]');if(!form)return;e.preventDefault();
  const data=Object.fromEntries(new FormData(form));
  if(form.dataset.form==='presetAdd'){
    const added=Math.round(Number(data.minutes));
    if(state.presets.includes(added)){toast('Khung thời gian này đã có.');return;}
    if(await act('settings',{presets:[...state.presets,added]}))toast(`Đã thêm mốc ${added} phút.`);
    return;
  }
  if(form.dataset.form==='licenseActivate'){await system('licenseActivate',{key:data.key});return;}
  if(await act(form.dataset.form,data))toast('Đã thêm vào danh sách chặn.');
});

document.addEventListener('input',e=>{
  if(e.target.id!=='custom'&&e.target.id!=='custom-slider')return;
  minutes=Math.max(1,Math.min(180,Math.round(Number(e.target.value)||1)));
  if(e.target.id==='custom'&&$('#custom-slider'))$('#custom-slider').value=String(minutes);
  if(e.target.id==='custom-slider'&&$('#custom'))$('#custom').value=String(minutes);
  if($('#start-label'))$('#start-label').textContent=minutes+' phút';
  if($('#timer-display'))$('#timer-display').textContent=`${String(minutes).padStart(2,'0')}:00`;
  if($('#timer-sub-label'))$('#timer-sub-label').textContent=`Tuỳ chỉnh ${minutes} phút`;
  if($('#rule-minutes'))$('#rule-minutes').textContent=minutes+' phút';
  if($('#rule-credits'))$('#rule-credits').textContent=creditsFor(minutes)+' credit';
  if($('#rule-payoff'))$('#rule-payoff').textContent=creditsFor(minutes)+' phút';
});

document.addEventListener('change',e=>{if(e.target.id==='idle')act('settings',{idleSeconds:Number(e.target.value)});});

window.addEventListener('resize',positionAllThumbs);
window.matchMedia('(prefers-color-scheme:dark)').addEventListener('change',()=>{
  if(state&&state.theme==='system')render();
});

window.brain.onState(s=>{
  const previous=state;state=s;
  if(signature(s)!==lastSignature)render();else live();
  if(previous?.session&&!s.session){
    const last=s.lastSession;
    toast(last?.status==='completed'?`Hoàn tất phiên! +${num(last.credits)} credit.`:`Phiên đã dừng: ${last?.reason||'Gián đoạn'}. Không cộng credit.`);
  }
});

// Phím tắt: Ctrl+, mở Cài đặt; Ctrl+Shift+T chuyển sang Thống kê
document.addEventListener('keydown',e=>{
  if(!e.ctrlKey||e.altKey)return;
  const dang=document.querySelector('dialog[open]');
  if(e.key===','&&!e.shiftKey){
    e.preventDefault();
    if(dang&&dang.id==='setup')return;
    dang?.close();
    $('#setup-body').innerHTML=setupView();$('#setup').showModal();
    return;
  }
  if(e.shiftKey&&(e.key==='T'||e.key==='t')){
    e.preventDefault();
    dang?.close();
    if(state&&state.paired){
      activeView=activeView==='analytics'?'focus':'analytics';
      if(activeView==='analytics')statsRange=7;
      setSidebarOpen(false);
      render();
    }
  }
});

// Menu chuột phải trên từng mục bị chặn
document.addEventListener('contextmenu',e=>{
  const row=e.target.closest('.row[data-target-id]');
  if(!row)return;
  e.preventDefault();
  window.brain.contextMenu('target',{id:row.dataset.targetId});
});

window.brain.onActivation(r=>{
  toast(r.message);
  if(!r.ok)return;
  setupTab='license';
  $('#setup-body').innerHTML=setupView();
  if(!$('#setup').open)$('#setup').showModal();
});

window.brain.get().then(s=>{state=s;render();}).catch(()=>{
  $('#main').innerHTML='<div class="stage-container"><div class="warn">Không kết nối được ứng dụng. Hãy đóng và mở lại.</div></div>';
});
