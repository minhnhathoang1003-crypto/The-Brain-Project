let state=null,minutes=25,custom=false,lastSignature='',toastTimer,dialogRevision=0;
let activeView='focus',sessionMode='onscreen',statsRange=7,setupTab='blocker';
let redeemTargetId=null,redeemMinutes=5;
let drawerOpen=false,drawerTab='websites',expandedUnlockId=null,unlockDurationChoice=5;
let holdFrameId=null,holdStartTime=0,activeHoldItemId=null;

const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=n=>String(n).replace('.',',');
const mmss=ms=>{const t=Math.max(0,Math.ceil(ms/1000));return `${String(Math.floor(t/60)).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`;};
const creditsFor=m=>num(Number((m/state.ratio).toFixed(2)));
const earned=s=>num(Number((Math.min(s.elapsedMs,s.durationMs)/60000/state.ratio).toFixed(2)));
const openGrants=()=>state.grants.filter(g=>g.until>state.now);
const grantFor=id=>openGrants().find(g=>g.targetId===id);
const locked=()=>!!state.lockUntil&&state.lockUntil>state.now;
const RING_CIRCUMFERENCE=2*Math.PI*126; // ~791.68
const HOLD_DURATION_MS=1500;

function effectiveTheme(){
  if(!state||state.theme==='system')
    return window.matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light';
  return state.theme;
}

function positionSegmentedThumb(containerEl,thumbEl){
  if(!containerEl||!thumbEl)return;
  const activeBtn=containerEl.querySelector('.segmented-btn.is-active, .segmented-btn.on');
  if(!activeBtn||!activeBtn.offsetWidth)return;
  const offsetLeft=activeBtn.offsetLeft-3;
  if(!thumbEl.style.width){
    thumbEl.style.transition='none';
    thumbEl.style.width=`${activeBtn.offsetWidth}px`;
    thumbEl.style.transform=`translateX(${offsetLeft}px)`;
    void thumbEl.offsetWidth;
    thumbEl.style.transition='';
  } else {
    thumbEl.style.width=`${activeBtn.offsetWidth}px`;
    thumbEl.style.transform=`translateX(${offsetLeft}px)`;
  }
}

function updateSliderTrackFill(){
  const slider=$('#custom-slider');
  if(!slider)return;
  const min=Number(slider.min)||1;
  const max=Number(slider.max)||180;
  const val=Number(slider.value)||minutes;
  const pct=((val-min)/(max-min))*100;
  slider.style.background=`linear-gradient(to right, var(--accent-red) 0%, var(--accent-red) ${pct}%, var(--bg-badge-subtle) ${pct}%, var(--bg-badge-subtle) 100%)`;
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

// ── Dải quy đổi 5:1 (Apple Subtle Pill Caption) ─────────────────────────────
function ruleStrip(m){
  return `<dl class="rule">
    <div class="rule-item"><dt>Tập trung</dt><dd id="rule-minutes">${m} phút</dd></div>
    <div class="arrow" aria-hidden="true">→</div>
    <div class="rule-item"><dt>Nhận</dt><dd id="rule-credits" class="accent">${creditsFor(m)} credit</dd></div>
    <div class="arrow" aria-hidden="true">→</div>
    <div class="rule-item"><dt>Đổi ra</dt><dd id="rule-payoff">${creditsFor(m)} phút</dd></div>
  </dl>`;
}

const APPLE_BRAIN_SVG=`<svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M10 4.2v11.6" />
  <path d="M10 5.5C8.9 4.3 6.7 4.4 5.9 6c-1.4.4-2.1 2-1.4 3.4-.8 1.2-.4 3 .9 3.6.5 1.5 2.4 2.2 3.8 1.3.4-.2.6-.5.8-.8" />
  <path d="M10 5.5c1.1-1.2 3.3-1.1 4.1.5 1.4.4 2.1 2 1.4 3.4.8 1.2.4 3-.9 3.6-.5 1.5-2.4 2.2-3.8 1.3-.4-.2-.6-.5-.8-.8" />
</svg>`;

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

// ── Dòng Website / Ứng dụng bị chặn trong Slide-over Drawer ──────────────────
function siteRow(t){
  const label=t.domain||t.name||t.exe;
  const g=grantFor(t.id);
  const isExpanded=expandedUnlockId===t.id&&!g;
  const disabledUnlock=locked()||!!state.session;
  const cost=unlockDurationChoice;
  const canAfford=state.credits>=cost;
  const remainingAfter=num(Number((state.credits-cost).toFixed(2)));

  let unlockPanel='';
  if(isExpanded){
    unlockPanel=`<div class="hold-unlock-panel">
      <div class="row-main">
        <span class="sheet-sub">Thời lượng mở khóa</span>
        <div class="row-controls">
          ${state.packs.map(m=>`<button type="button" data-action="set-unlock-dur" data-mins="${m}"
            class="preset-pill ${unlockDurationChoice===m?'is-active':''}" style="padding:3px 10px;font-size:12px">
            ${m} phút
          </button>`).join('')}
        </div>
      </div>
      <div class="sheet-sub tabular-nums" style="color:${canAfford?'var(--text-secondary)':'var(--accent-red)'}">
        ${canAfford
          ? `Trừ <strong style="color:var(--text-primary)">${cost} phút thưởng</strong> (còn ${remainingAfter} phút)`
          : `Không đủ phút thưởng (hiện còn ${num(state.credits)} phút)`}
      </div>
      <button type="button" data-action="hold-unlock" data-id="${esc(t.id)}" ${canAfford&&!disabledUnlock?'':'disabled'}
        class="hold-unlock-btn">
        <div class="hold-unlock-fill" data-fill-for="${esc(t.id)}"></div>
        <span class="hold-unlock-content">
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
            <path d="M5.5 7V5a2.5 2.5 0 0 1 4.8-1" />
          </svg>
          <span data-hold-label="${esc(t.id)}">Giữ 1.5 giây để mở khóa</span>
        </span>
      </button>
    </div>`;
  }

  return `<div class="inset-row row" data-target-id="${esc(t.id)}">
    <div class="row-main">
      <div class="row-left">
        <span class="mark ${g?'unlocked':''}">${t.exe?esc((t.name||t.exe)[0].toUpperCase()):esc(label[0].toUpperCase())}</span>
        <div class="row-meta">
          <span class="domain" title="${esc(t.exe?t.exe+'.exe':label)}">${esc(label)}</span>
          <div class="row-sub">
            ${g
              ? `<span class="status-dot-red status-dot-pulsing"></span><b class="open-left" data-left="${esc(t.id)}">${mmss(g.until-state.now)}</b>`
              : `<span>Đang chặn</span>`}
          </div>
        </div>
      </div>
      <div class="row-controls">
        ${g
          ? `<button class="ghost small" data-action="endGrant" data-id="${esc(t.id)}">Kết thúc</button>`
          : `<select class="field mins" id="m-${esc(t.id)}" aria-label="Số phút mở ${esc(t.domain||t.name)}">${state.packs.map(n=>`<option value="${n}" ${n===5?'selected':''}>${n} phút</option>`).join('')}</select>
             <button class="ghost small" data-action="redeem" data-id="${esc(t.id)}" ${disabledUnlock?'disabled':''}>Mở</button>
             <button class="ghost small" data-action="toggle-unlock" data-id="${esc(t.id)}" ${disabledUnlock?'disabled':''} title="Nhấn giữ 1.5s để mở tạm">${isExpanded?'Đóng':'1.5s'}</button>`}
        ${locked()?'<span class="locked-x" aria-hidden="true">·</span>':`<button class="x" data-action="targetDelete" data-id="${esc(t.id)}" aria-label="Bỏ chặn ${esc(t.domain||t.name)}">×</button>`}
      </div>
    </div>
    ${unlockPanel}
  </div>`;
}

// ── 2.1 – 2.4 Apple Focus Hero Ring & Controls ──────────────────────────────
function focusHeroCard(){
  const s=state.session;
  const grants=openGrants();

  let offset=RING_CIRCUMFERENCE;
  let arcClass='timer-progress-arc opacity-0';
  let microClass='';
  let microText=sessionMode==='away'?'Ngoài máy':'Sẵn sàng';
  let displayId='timer-display';
  let displayVal=`${String(minutes).padStart(2,'0')}:00`;
  let rewardHintText=`+${creditsFor(minutes)} phút thưởng`;
  let extraBody='';

  if(s){
    const away=s.mode==='away';
    const goal=creditsFor(s.durationMs/60000);
    if(away&&!s.lockedAt){
      const con=Math.max(0,Math.ceil((s.armedUntil-state.now)/1000));
      microClass='warn';
      microText='Chờ bạn khoá máy';
      displayId='timer';
      displayVal=String(con);
      rewardHintText=`Mục tiêu +${goal} phút thưởng`;
      extraBody=`<div class="warn"><b>Nhấn Win+L để khoá màn hình.</b><br>Mở khoá trước khi hết giờ là mất toàn bộ credit của phiên.</div>
        <div class="hero-cta"><button class="ghost danger big" data-action="cancel">Dừng phiên</button></div>`;
    } else {
      const ratio=s.durationMs>0?Math.min(1,Math.max(0.015,s.elapsedMs/s.durationMs)):0.015;
      offset=RING_CIRCUMFERENCE*(1-ratio);
      arcClass='timer-progress-arc timer-progress-running';
      microClass=s.warnUntil?'warn':'running';
      microText=s.warnUntil?'Cảnh báo vắng mặt':away?'Ngoài máy':'Đang tập trung';
      displayId='timer';
      displayVal=mmss(s.durationMs-s.elapsedMs);
      rewardHintText=`+${goal} phút thưởng khi hoàn tất`;
      const canhBao=!away&&s.warnUntil
        ? `<div class="warn"><b>Bạn còn ở đó không?</b> Phiên sẽ huỷ sau <b id="idle-left">${Math.max(0,Math.ceil((s.warnUntil-state.now)/1000))}</b> giây nếu không có thao tác nào.<br>Chạm phím hoặc chuột là tiếp tục — không cần bấm gì ở đây.</div>`
        : '';
      extraBody=`${canhBao}
        <div class="progress"><i id="bar" style="width:${Math.min(100,s.elapsedMs/s.durationMs*100)}%"></i></div>
        <div class="apple-card earning">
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
    offset=0;
    arcClass='timer-progress-arc timer-progress-running';
    microClass='warn';
    microText='Đang mở tạm';
    displayId='grant-timer-display';
    displayVal=mmss(soonest-state.now);
    rewardHintText=`Còn ${num(state.credits)} phút thưởng`;
    extraBody=`<div class="apple-card open-now">
      <div class="card-kicker">Đang mở bằng phút thưởng</div>
      ${grants.map(g=>`<div class="open-row">
        <span class="domain">${esc(g.name||g.domain||g.targetId)}</span>
        <b class="open-left" data-left="${esc(g.targetId)}">${mmss(g.until-state.now)}</b>
        <button class="ghost small" data-action="endGrant" data-id="${esc(g.targetId)}">Kết thúc</button>
      </div>`).join('')}
      <button class="ghost full" data-action="endAll">Kết thúc tất cả</button>
    </div>`;
  } else {
    extraBody=`<div id="durationControls" class="duration-controls">
        <div class="chips">
          ${state.presets.map(m=>`<button type="button" class="chip-btn preset-pill ${!custom&&minutes===m?'on is-active':''}" data-preset="${m}">${m} phút</button>`).join('')}
          <button type="button" class="chip-btn preset-pill ${custom?'on is-active':''}" data-preset="custom">Khác</button>
        </div>
        <div id="customSliderWrap" class="slider-collapse ${custom?'is-open':''}">
          <div class="custom-drawer">
            <span class="custom-drawer-label">Thời lượng</span>
            <input id="custom-slider" class="custom-slider apple-slider" type="range" min="1" max="180" value="${minutes}" aria-label="Thanh kéo số phút tập trung">
            <div class="custom-num-box">
              <input id="custom" type="number" min="1" max="180" value="${minutes}" aria-label="Số phút tập trung">
              <span class="custom-num-unit">p</span>
            </div>
          </div>
        </div>
      </div>
      <div class="hero-cta">
        <button id="startFocusBtn" type="button" class="primary big apple-cta-primary" data-action="start">
          <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path d="M4 2.6C3.3 2.2 2.5 2.7 2.5 3.5v9c0 .8.8 1.3 1.5.9l8-4.5c.7-.4.7-1.4 0-1.8L4 2.6z" />
          </svg>
          <span>Bắt đầu tập trung · <span id="start-label">${minutes} phút</span></span>
        </button>
        ${ruleStrip(minutes)}
      </div>`;
  }

  return `<section class="hero-card">
    <div class="mode-wrap">
      <div id="modeSegment" class="segmented-control mode-tabs" role="tablist" aria-label="Chế độ tập trung">
        <div id="modeThumb" class="segmented-thumb"></div>
        <button type="button" role="tab" aria-selected="${sessionMode==='onscreen'}" class="segmented-btn mode-tab ${sessionMode==='onscreen'?'on is-active':''}" data-mode="onscreen" ${s?'disabled':''}
          title="Tính giờ khi bạn đang dùng máy. Rời máy quá lâu thì ứng dụng hỏi lại trước khi huỷ.">Trên máy</button>
        <button type="button" role="tab" aria-selected="${sessionMode==='away'}" class="segmented-btn mode-tab ${sessionMode==='away'?'on is-active':''}" data-mode="away" ${s?'disabled':''}
          title="Cho việc không cần máy tính. Tính giờ bằng thời gian màn hình bị khoá — bắt đầu xong, nhấn Win+L.">Ngoài máy</button>
      </div>
      <p id="offlineHint" class="offline-hint ${sessionMode==='away'?'is-open':''}">
        Tập trung rời khỏi màn hình · Tự động ghi nhận thời gian khi khóa máy (Win+L)
      </p>
    </div>

    <div class="hero-body">
      <div class="focus-ring-wrap">
        <svg class="focus-ring-svg" viewBox="0 0 276 276" aria-hidden="true">
          <circle cx="138" cy="138" r="126" fill="none" stroke="var(--ring-track)" stroke-width="4.5"/>
          <circle id="focus-progress-arc" cx="138" cy="138" r="126" fill="none" stroke="var(--accent-red)" stroke-width="4.5" stroke-linecap="round"
            stroke-dasharray="${RING_CIRCUMFERENCE.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}"
            class="${arcClass}" style="${!s&&!grants.length?'opacity:0':'opacity:1'}"/>
        </svg>
        <div class="focus-ring-center">
          <div id="${displayId}" class="figure">${displayVal}</div>
          <div id="timer-status-badge" class="timer-micro ${microClass}">
            <span class="timer-micro-dot"></span>
            <span id="timer-sub-label">${microText}</span>
          </div>
          <div id="timerRewardHint" class="timer-reward-hint">${rewardHintText}</div>
        </div>
      </div>
      ${extraBody}
    </div>
  </section>`;
}

// ── 2.5 Bottom 7-Day Dock Card (Unified Elevated Apple Card) ─────────────────
function weeklyFooterStrip(){
  const days=lastDays(7);
  const peak=Math.max(50,...days.map(d=>d.minutes));
  const weekTotal=days.reduce((n,d)=>n+d.minutes,0);

  return `<section class="apple-card weekly-strip" aria-label="Tóm tắt 7 ngày gần nhất">
    <div id="dockMiniChart" class="week-bars" aria-label="Biểu đồ 7 ngày trong tuần">
      ${days.map(d=>{
        const h=d.minutes?Math.max(8,Math.round(d.minutes/peak*26)):5;
        return `<div class="week-day mini-day-col ${d.minutes?'has':''} ${d.today?'now':''}" tabindex="0" data-nav="analytics" title="${d.day}: ${d.minutes} phút">
          <div class="mini-day-tip tabular-nums">${d.day}: ${d.minutes} phút</div>
          <div class="week-track"><i style="height:${h}px"></i></div>
          <span>${d.label}</span>
        </div>`;
      }).join('')}
    </div>
    <div class="weekly-strip-right">
      <span class="weekly-foot">Hôm nay <strong>${state.todayMinutes} phút</strong> · 7 ngày <strong>${weekTotal} phút</strong></span>
      <button id="open-stats" type="button" class="detail-chevron-btn" title="Thống kê (Ctrl+Shift+T)">
        <span>Chi tiết</span>
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M6 3.5L10.5 8L6 12.5" />
        </svg>
      </button>
    </div>
  </section>`;
}

// ── 4. Slide-over Drawer: "Kiểm soát xao nhãng" ──────────────────────────────
function renderDistractionDrawer(){
  if(!state||!state.paired){
    $('#distractionDrawer').innerHTML='';
    return;
  }
  const sites=state.targets.filter(t=>t.domain);
  const apps=state.targets.filter(t=>t.exe);

  $('#distractionDrawer').innerHTML=`
    <div class="drawer-header">
      <div class="sites-head">
        <div>
          <h2 id="drawerTitle" class="drawer-title">Kiểm soát xao nhãng</h2>
          <div class="drawer-sub">
            <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="var(--accent-red)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M8.8 1.8L3.8 9h4.1l-.7 5.2L12.2 7H8.1l.7-5.2z" />
            </svg>
            <span>Còn <strong id="drawerRewardVal" style="color:var(--text-primary)">${num(state.credits)} phút</strong> thưởng</span>
            ${locked()?`<span class="section-kicker" style="color:var(--accent-red);margin-left:6px">· ĐANG KHÓA</span>`:''}
          </div>
        </div>
      </div>
      <button id="closeDrawerBtn" type="button" class="drawer-close-btn" aria-label="Đóng ngăn kéo">
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
          <path d="M4 4l8 8M12 4l-8 8" />
        </svg>
      </button>
    </div>

    <div class="drawer-seg-wrap">
      <div id="drawerSegment" class="segmented-control" role="tablist">
        <div id="drawerThumb" class="segmented-thumb"></div>
        <button type="button" data-drawer-tab="websites" role="tab" aria-selected="${drawerTab==='websites'}"
          class="segmented-btn ${drawerTab==='websites'?'is-active on':''} tabular-nums">
          Website (<span id="drawerWebCount">${sites.length}</span>)
        </button>
        <button type="button" data-drawer-tab="apps" role="tab" aria-selected="${drawerTab==='apps'}"
          class="segmented-btn ${drawerTab==='apps'?'is-active on':''} tabular-nums">
          Ứng dụng &amp; Game (<span id="drawerAppCount">${state.appBlocking?apps.length:0}</span>)
        </button>
      </div>
    </div>

    ${state.session?`<div id="drawerRunningBanner" class="drawer-running-banner">
      <span class="status-dot-red status-dot-pulsing"></span>
      <span>Đang trong phiên tập trung · Đã khóa tính năng gỡ chặn.</span>
    </div>`:''}

    <div class="drawer-body">
      <div class="blocker-grid">
        <!-- TAB A: WEBSITES -->
        <div id="drawerWebPane" class="group ${drawerTab==='websites'?'':'hidden'}">
          <div class="group-head">
            <h3 class="group-title">Website</h3>
            <span class="group-count">${state.targets.length}/${state.maxTargets}</span>
          </div>

          ${state.targets.length<state.maxTargets
            ? `<form class="add" data-form="targetAdd">
                <input class="field" name="domain" maxlength="2048" placeholder="Nhập tên miền (vd: reddit.com)..." aria-label="Website cần chặn" autocomplete="off" spellcheck="false" required>
                <button type="submit" class="apple-cta-primary">Thêm</button>
              </form>`
            : proNote(`Bạn đã dùng hết <b>${state.maxTargets} mục</b> của bản Free. Bản Pro chặn được ${proLimit()}.`)
              || `<p class="small-note">Đã dùng hết ${state.maxTargets} mục. Bỏ chặn một mục để thêm mục mới.</p>`}

          <div id="websiteListCard" class="apple-card target-list">
            ${sites.length
              ? sites.map(siteRow).join('')
              : `<div class="empty">
                  <span>Chưa có website nào trong danh sách chặn.</span>
                  <div class="quick-pills">
                    <button type="button" class="quick-pill" data-quick-site="youtube.com">+ youtube.com</button>
                    <button type="button" class="quick-pill" data-quick-site="facebook.com">+ facebook.com</button>
                    <button type="button" class="quick-pill" data-quick-site="tiktok.com">+ tiktok.com</button>
                  </div>
                </div>`}
          </div>

          <p class="small-note" style="padding:0 4px">
            Mở khóa tạm yêu cầu nhấn giữ 1.5 giây hoặc xác nhận đổi phút thưởng để tạo khoảng dừng trước khi phá vỡ tập trung.
          </p>
        </div>

        <!-- TAB B: APPS & GAMES -->
        <div id="drawerAppsPane" class="group ${drawerTab==='apps'?'':'hidden'}">
          <div class="group-head">
            <h3 class="group-title">Ứng dụng và game</h3>
            <span class="group-count">${state.appBlocking?apps.length:'—'}</span>
          </div>

          ${state.appBlocking
            ? (apps.length
                ? `<div id="blockedAppsCard" class="apple-card target-list">${apps.map(siteRow).join('')}</div>`
                : `<div id="appsEmptyState" class="apple-card empty">
                    <div class="empty-icon-tile">
                      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <rect x="3" y="3" width="6" height="6" rx="1.5" />
                        <rect x="11" y="3" width="6" height="6" rx="1.5" />
                        <rect x="3" y="11" width="6" height="6" rx="1.5" />
                        <rect x="11" y="11" width="6" height="6" rx="1.5" />
                      </svg>
                    </div>
                    <strong style="color:var(--text-primary);font-size:14px">Chưa có ứng dụng nào bị chặn</strong>
                    <span class="sheet-sub" style="max-width:260px">Thêm ứng dụng hoặc trò chơi đang mở để tự động ngăn gián đoạn trong lúc tập trung.</span>
                  </div>`)
            : proNote('Chặn ứng dụng và game Windows — Steam, Liên Minh, Discord — là tính năng của <b>bản Pro</b>. Khác với chặn website, phần này cần ứng dụng đang mở để hoạt động.')}

          ${state.appBlocking&&!locked()
            ? `<button type="button" class="apple-pill-btn full add-app" id="add-app" ${state.session?'disabled':''} style="height:40px">
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
                  <path d="M8 3.25v9.5M3.25 8h9.5" />
                </svg>
                <span>Chọn từ ứng dụng đang chạy</span>
              </button>`
            : ''}
        </div>
      </div>
    </div>`;

  requestAnimationFrame(()=>positionSegmentedThumb($('#drawerSegment'),$('#drawerThumb')));
}

function openDrawer(tab){
  if(tab)drawerTab=tab;
  drawerOpen=true;
  $('#drawerBackdrop')?.classList.add('open');
  $('#distractionDrawer')?.classList.add('open');
  renderDistractionDrawer();
}

function closeDrawer(){
  drawerOpen=false;
  expandedUnlockId=null;
  cancelHoldUnlock();
  $('#drawerBackdrop')?.classList.remove('open');
  $('#distractionDrawer')?.classList.remove('open');
}

// ── Hold 1.5s to Unlock Friction Logic ──────────────────────────────────────
function cancelHoldUnlock(){
  if(holdFrameId){
    cancelAnimationFrame(holdFrameId);
    holdFrameId=null;
  }
  if(activeHoldItemId){
    const drawer=$('#distractionDrawer');
    const fillEl=drawer?.querySelector(`[data-fill-for="${CSS.escape(activeHoldItemId)}"]`);
    const labelEl=drawer?.querySelector(`[data-hold-label="${CSS.escape(activeHoldItemId)}"]`);
    if(fillEl)fillEl.style.width='0%';
    if(labelEl)labelEl.textContent='Giữ 1.5 giây để mở khóa';
  }
  activeHoldItemId=null;
}

function beginHoldUnlock(itemId){
  if(!state||state.credits<unlockDurationChoice||locked()||state.session)return;
  cancelHoldUnlock();
  activeHoldItemId=itemId;
  holdStartTime=performance.now();

  const drawer=$('#distractionDrawer');
  const fillEl=drawer?.querySelector(`[data-fill-for="${CSS.escape(itemId)}"]`);
  const labelEl=drawer?.querySelector(`[data-hold-label="${CSS.escape(itemId)}"]`);
  if(labelEl)labelEl.textContent='Đang xác nhận...';

  const step=now=>{
    const elapsed=now-holdStartTime;
    const pct=Math.min(100,(elapsed/HOLD_DURATION_MS)*100);
    if(fillEl)fillEl.style.width=`${pct}%`;
    if(elapsed>=HOLD_DURATION_MS){
      holdFrameId=null;
      const targetId=activeHoldItemId;
      activeHoldItemId=null;
      expandedUnlockId=null;
      act('redeem',{id:targetId,minutes:unlockDurationChoice}).then(ok=>{
        if(ok)toast(`Đã mở tạm ${targetId} trong ${unlockDurationChoice} phút.`);
      });
    } else {
      holdFrameId=requestAnimationFrame(step);
    }
  };
  holdFrameId=requestAnimationFrame(step);
}

// ── View 1: Tập trung (Calm Apple Focus Workspace) ───────────────────────────
function readyView(){
  return `<div id="focusView" class="stage-container">
    <div style="display:flex;flex-direction:column;gap:12px">
      ${uncoveredWarn()}
      ${state.system.extensionConnected?'':`<div class="warn"><b>Chưa chặn được website nào.</b> Tiện ích trình duyệt chưa kết nối, nên danh sách bên dưới chưa có hiệu lực.<br>Nếu bạn vừa mở lại ứng dụng thì chỉ cần đợi vài giây — tiện ích tự kết nối lại, <b>không phải ghép nối lại</b>. Mã ghép nối không đổi. <button class="link" id="warn-setup">Kiểm tra kết nối</button></div>`}
      ${locked()?`<div class="warn locked-note"><b>Chế độ khóa · còn <span id="lock-left">${hhmm(state.lockUntil-state.now)}</span></b><br>Không đổi được credit và không bỏ chặn được website nào cho tới khi hết giờ. Tắt ứng dụng cũng không mở khóa — tiện ích tự giữ hạn khóa. Credit bạn kiếm trong lúc này vẫn được cộng.</div>`:''}
    </div>

    ${focusHeroCard()}
    ${weeklyFooterStrip()}
  </div>`;
}

// ── Gate View (Ghép nối lần đầu) ─────────────────────────────────────────────
function gateView(){
  return `<div class="apple-card surface-card gate-wrap gate">
    <div class="gate-head">
      <div class="brand-mark">${APPLE_BRAIN_SVG}</div>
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

// ── Hộp thoại Đổi phút thưởng mở tạm ─────────────────────────────────────────
function renderRedeemDialog(){
  const eligible=state.targets.filter(t=>!grantFor(t.id));
  if(!eligible.some(t=>t.id===redeemTargetId)) redeemTargetId=eligible[0]?.id||null;
  if(!state.packs.includes(redeemMinutes)) redeemMinutes=state.packs.includes(5)?5:state.packs[0];

  const hasTargets=eligible.length>0;
  $('#redeem-body').innerHTML=`<div class="redeem-section">
    <div class="subcard redeem-balance-box">
      <span>Phút thưởng hiện có</span>
      <b>${num(state.credits)} phút</b>
    </div>
    ${hasTargets?`
      <div>
        <div class="card-kicker" style="margin-bottom:8px">Chọn mục đang chặn</div>
        <div class="redeem-targets">
          ${eligible.map(t=>`<button type="button" class="redeem-target-btn ${t.id===redeemTargetId?'on':''}" data-redeem-target="${esc(t.id)}">
            <span>${esc(t.domain||t.name||t.exe)}</span>
            <span class="sheet-sub">${t.exe?'Ứng dụng':'Website'}</span>
          </button>`).join('')}
        </div>
      </div>
      <div>
        <div class="card-kicker" style="margin-bottom:8px">Thời lượng mở tạm (Quy tắc 5:1)</div>
        <div class="redeem-packs">
          ${state.packs.map(p=>`<button type="button" class="redeem-pack-btn ${p===redeemMinutes?'on':''}" data-redeem-mins="${p}" ${state.credits<p?'disabled':''}>${p}p</button>`).join('')}
        </div>
      </div>
    `:`<p class="sheet-sub">Mọi mục trong danh sách đều đang mở hoặc bạn chưa thêm mục nào để chặn.</p>`}
  </div>`;
  $('#redeem-submit').disabled=!hasTargets||state.credits<redeemMinutes||locked()||!!state.session;
}

function openRedeemDialog(){
  if(locked()){toast('Đang trong chế độ khóa.');return;}
  if(state.session){toast('Không thể đổi phút thưởng trong phiên tập trung.');return;}
  if(state.credits<=0){toast('Bạn chưa đủ phút thưởng. Hoàn thành một phiên tập trung để tích lũy.');return;}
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
  if(u&&u.store)
    return `<div class="set-row"><div><b>Cập nhật</b><p>Bản cài từ Microsoft Store được Windows tự động cập nhật trong nền.</p></div>
      <span class="chip on">Microsoft Store</span></div>`;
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
  return `<div class="set-row col"><div><b>Giao diện</b><p>Tối giản 3 màu Đen · Trắng · Đỏ theo ngôn ngữ thiết kế Apple Minimalism.</p></div>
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
  <div class="set-row col"><div><b>Bảng quy đổi</b><p>Tỉ lệ cố định, không đổi được: 5 phút tập trung bằng 1 credit (1 phút thưởng).</p></div>
    <div class="ratio"><div><span>Tập trung</span><span>Nhận được</span></div>${[25,50,90].map(m=>`<div><span>${m} phút</span><span>${creditsFor(m)} credit</span></div>`).join('')}</div></div>`;
}

function tabLock(){
  return `<div class="set-row col"><div><b>Chế độ khóa</b><p>${locked()
    ? `Đang khóa, còn <b>${hhmm(state.lockUntil-state.now)}</b>. Không có cách nào rút ngắn — kể cả xóa dữ liệu.`
    : 'Khóa cứng trong một khoảng thời gian: không đổi được credit, không bỏ chặn được website, không xóa được dữ liệu, và không ngắt được tiện ích. Không hủy được sau khi bật.'}</p></div>
    ${locked()?'':`<div class="preset-edit">${state.lockPacks.map(m=>`<button class="ghost small" data-lock="${m}">${hhmm(m*60000)}</button>`).join('')}</div>`}</div>`;
}

function tabLicense(){return licenseView()+plansView();}

// ── View 2: Thống kê (Apple Bento Grid) ──────────────────────────────────────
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
  const avgPerCalendarDay=rows.length?Math.round(t.phut/rows.length):0;
  const ks=chuoi(rows);
  const nhat=rows.reduce((a,d)=>d.minutes>(a?.minutes||0)?d:a,null);
  const todayRow=rows.find(d=>d.today);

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
    return `<button class="range-pill ${statsRange===r.n?'on':''}" data-stats-range="${r.n}" ${khoa?'disabled title="Bản Pro xem lại được toàn bộ lịch sử"':''}>${r.ten}</button>`;
  }).join('');

  const coDuLieu=rows.some(d=>d.minutes||d.interrupted);
  const dinh=Math.max(60,...rows.map(d=>d.minutes));
  const avgBottomPct=Math.min(92,Math.max(8,(avgPerCalendarDay/dinh)*100));
  const avgPxFromBottom=Math.round((avgBottomPct/100)*144)+28;

  return `<div id="view-analytics" class="stage-container">
    <div class="stats-header-bar">
      <div>
        <h1 class="stats-title">Thống kê tập trung</h1>
        <p class="stat-range">${range.n===0?`Toàn bộ lịch sử · ${rows.length} ngày`:`${soNgay} ngày gần nhất`}${soSanh?' · '+soSanh:''}</p>
        <div class="stats-range-pills">${chips}</div>
      </div>
      <button id="backToFocusBtn" type="button" class="apple-pill-btn" data-nav="focus">
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M10 3.5L5.5 8L10 12.5" />
        </svg>
        <span>Quay lại tập trung</span>
      </button>
    </div>

    <!-- Row 1: 3 Horizontal Bento KPI Cards -->
    <section class="stats-top-grid" aria-label="Chỉ số tổng quan">
      <article class="apple-card metric-card">
        <span class="metric-label">Hôm nay</span>
        <div class="metric-val"><b>${state.todayMinutes}</b><span>phút</span></div>
        <p class="metric-sub">${todayRow?.completed||0} phiên hoàn thành</p>
      </article>
      <article class="apple-card metric-card">
        <span class="metric-label">${range.n===7?'7 ngày qua':'Tổng thời gian'}</span>
        <div class="metric-val"><b>${range.n===7?t.phut:gioPhut(t.phut)}</b>${range.n===7?'<span>phút</span>':''}</div>
        <p class="metric-sub">Trung bình ${tb} phút / ngày</p>
      </article>
      <article class="apple-card metric-card">
        <span class="metric-label">Phút thưởng khả dụng</span>
        <div class="metric-val"><b class="accent">${num(state.credits)}</b><span>phút</span></div>
        <p class="metric-sub">Quy đổi 5:1 cho mở khóa tạm</p>
      </article>
    </section>

    <!-- Row 2: Full-Width 7-Day Capsule Bar Chart with Dashed Average Line (or Heatmap) -->
    ${!coDuLieu?`<div class="apple-card empty">Chưa có ngày nào trong khoảng này. Hoàn tất một phiên tập trung để bắt đầu.</div>`:
      soNgay&&soNgay<=7
      ? `<section class="apple-card chart-card" aria-label="Biểu đồ tập trung 7 ngày">
          <div class="chart-head">
            <h2>Nhịp tập trung 7 ngày</h2>
            <div class="chart-legend">
              <span class="legend-item"><span class="legend-dot" style="background-color:var(--bar-today)"></span>Hôm nay</span>
              <span class="legend-item"><span class="legend-dot" style="background-color:var(--bar-active)"></span>Ngày trước</span>
            </div>
          </div>
          <div class="apple-chart-stage">
            <div class="stats-avg-line" style="bottom:${avgPxFromBottom}px">
              <div class="stats-avg-dash"></div>
              <span class="stats-avg-badge">TB ${avgPerCalendarDay}p</span>
            </div>
            <div class="analytics-bars">
              ${rows.map(d=>{
                const pct=d.minutes?Math.max(10,Math.round(d.minutes/dinh*100)):0;
                const cls=d.minutes?(d.today?'today':'active'):'empty';
                return `<div class="analytics-bar-col mini-day-col" tabindex="0" title="${d.day}: ${d.minutes} phút">
                  <div class="mini-day-tip tabular-nums">${d.day} · ${d.minutes} phút</div>
                  <div class="analytics-bar-fill ${cls}" style="${d.minutes?`height:${pct}%`:''}"></div>
                </div>`;
              }).join('')}
            </div>
            <div class="analytics-labels-row">
              ${rows.map(d=>`<div class="${d.today?'today':''}">${['CN','T2','T3','T4','T5','T6','T7'][d.dow]}</div>`).join('')}
            </div>
          </div>
        </section>`
      : `<section class="apple-card chart-card">
          <div class="chart-head"><div><h2>Nhịp tập trung</h2><p>Mỗi ô là một ngày. Ô càng đậm càng nhiều phút.</p></div></div>
          ${luoiNhiet(rows)}
        </section>`}

    <!-- Row 2b: 8-Cell Apple Bento Summary Grid -->
    <section class="apple-card stat-grid" aria-label="Chi tiết chỉ số">
      <div class="stat-mini"><span class="label">Tổng thời gian</span><b>${gioPhut(t.phut)}</b></div>
      <div class="stat-mini"><span class="label">Trung bình mỗi ngày</span><b>${tb} phút</b></div>
      <div class="stat-mini"><span class="label">Chuỗi hiện tại</span><b>${ks.nay} ngày</b></div>
      <div class="stat-mini"><span class="label">Chuỗi dài nhất</span><b>${ks.dai} ngày</b></div>
      <div class="stat-mini"><span class="label">Phiên hoàn tất</span><b>${t.xong}</b></div>
      <div class="stat-mini"><span class="label">Phiên bỏ dở</span><b>${t.do_}</b></div>
      <div class="stat-mini"><span class="label">Credit đã kiếm</span><b>${num(Number(t.credit.toFixed(2)))}</b></div>
      <div class="stat-mini"><span class="label">Ngày nhiều nhất</span><b>${nhat&&nhat.minutes?`${nhat.minutes} phút`:'—'}</b>${nhat&&nhat.minutes?`<span class="sub">${ngayVn(nhat.day)}</span>`:''}</div>
    </section>

    <!-- Row 3: Inset Grouped Recent Sessions / Daily List -->
    <section class="apple-card chart-card" aria-label="Phiên tập trung gần đây">
      <div class="chart-head">
        <div>
          <h2>Phiên tập trung gần đây</h2>
          <p>Chỉ đếm phiên hoàn tất trọn vẹn theo từng ngày.</p>
        </div>
        <span class="sheet-sub tabular-nums">${rows.filter(d=>d.minutes||d.interrupted).length} ngày ghi nhận</span>
      </div>
      ${proNote(`Bản Free xem lại được <b>${toiDa} ngày</b> gần nhất. Bản Pro xem lại được toàn bộ, từ ngày cài — dữ liệu những ngày trước đó vẫn nằm trên máy bạn và không bị xóa.`)||''}
      <div class="ratio">
        <div><span>Ngày</span><span>Tập trung · nhận được</span></div>
        ${(()=>{
          const co=rows.filter(d=>d.minutes||d.interrupted).reverse();
          return co.length
            ? co.map(d=>`<div><span>${ngayVn(d.day)}${d.today?' · hôm nay':''}</span><span>${d.minutes} phút · +${num(d.earned)} phút thưởng${d.interrupted?` · ${d.interrupted} phiên dở`:''}</span></div>`).join('')
            : '<div><span>Chưa có ngày nào</span><span>Hoàn tất một phiên để bắt đầu</span></div>';
        })()}
      </div>
    </section>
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
const signature=s=>JSON.stringify({
  ...s,
  now:0,
  session:s.session?{...s.session,elapsedMs:0}:null,
  grants:s.grants.map(g=>({...g,until:0})),
  history:[s.history.length,s.history[0]||null],
  lastSession:0,
});

function render(precomputedSig){
  if(!state)return;
  if(state.theme==='system')delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme=state.theme;

  const isDark=effectiveTheme()==='dark';
  document.documentElement.classList.toggle('dark',isDark);

  if(!custom&&!state.presets.includes(minutes))minutes=state.presets[0];

  const connected=state.system.extensionConnected;
  const trangThai=connected?`Đang chặn ${state.targets.length} website`:'Chưa chặn được website nào';
  const statusEl=$('#status');
  if(statusEl){
    statusEl.textContent=trangThai;
    statusEl.title=trangThai;
    statusEl.classList.toggle('on',connected);
    statusEl.classList.toggle('unlocked',openGrants().length>0);
  }

  const activeBlockedCount=state.targets.filter(t=>!grantFor(t.id)).length;
  const countEl=$('#toolbarBlockCount');
  if(countEl)countEl.textContent=String(activeBlockedCount);
  const dotEl=$('#toolbarBlockDot');
  if(dotEl){
    dotEl.style.backgroundColor=connected&&activeBlockedCount>0?'var(--accent-red)':'var(--text-tertiary)';
    dotEl.classList.toggle('status-dot-pulsing',!!state.session);
  }

  const creditCount=$('#top-credit-count');
  if(creditCount)creditCount.textContent=num(state.credits);

  const gate=!state.paired;
  $('#top-nav')?.classList.toggle('hidden',gate);
  $('#reward-tooltip-wrap')?.classList.toggle('hidden',gate);
  $('#open-drawer-btn')?.classList.toggle('hidden',gate);

  if(gate){
    closeDrawer();
    $('#main').innerHTML=gateView();
  } else {
    $('#nav-focus')?.classList.toggle('on',activeView==='focus');
    $('#nav-focus')?.classList.toggle('is-active',activeView==='focus');
    $('#nav-analytics')?.classList.toggle('on',activeView==='analytics');
    $('#nav-analytics')?.classList.toggle('is-active',activeView==='analytics');
    if(activeView==='analytics'){
      $('#main').innerHTML=analyticsView();
    } else {
      $('#main').innerHTML=readyView();
    }
    renderDistractionDrawer();
  }

  if($('#setup').open)$('#setup-body').innerHTML=setupView();
  if($('#redeem-dialog').open)renderRedeemDialog();

  updateSliderTrackFill();
  positionSegmentedThumb($('#top-nav'),$('#mainNavThumb'));
  positionSegmentedThumb($('#modeSegment'),$('#modeThumb'));
  if(drawerOpen)positionSegmentedThumb($('#drawerSegment'),$('#drawerThumb'));
  requestAnimationFrame(()=>{
    positionSegmentedThumb($('#top-nav'),$('#mainNavThumb'));
    positionSegmentedThumb($('#modeSegment'),$('#modeThumb'));
    if(drawerOpen)positionSegmentedThumb($('#drawerSegment'),$('#drawerThumb'));
  });

  lastSignature=precomputedSig||signature(state);
  live();
}

function live(){
  if(!state)return;
  const ss=state.session, grants=openGrants(), isLocked=locked();
  if(!ss&&!grants.length&&!isLocked)return;
  const timer=$('#timer');
  const arc=$('#focus-progress-arc');
  if(ss&&ss.mode==='away'&&!ss.lockedAt){
    if(timer)timer.textContent=Math.max(0,Math.ceil((ss.armedUntil-state.now)/1000));
  } else if(ss&&timer){
    timer.textContent=mmss(ss.durationMs-ss.elapsedMs);
    const pct=Math.min(100,ss.elapsedMs/ss.durationMs*100);
    const bar=$('#bar');if(bar)bar.style.width=pct+'%';
    if(arc){
      const ratio=ss.durationMs>0?Math.min(1,Math.max(0.015,ss.elapsedMs/ss.durationMs)):0.015;
      arc.style.strokeDashoffset=(RING_CIRCUMFERENCE*(1-ratio)).toFixed(2);
    }
    const now=earned(ss);
    const e1=$('#earning'),e2=$('#earning-risk');
    if(e1)e1.textContent=now;if(e2)e2.textContent=now;
  }
  const il=$('#idle-left');
  if(il&&ss&&ss.warnUntil)il.textContent=Math.max(0,Math.ceil((ss.warnUntil-state.now)/1000));

  if(grants.length&&!ss){
    const soonest=Math.min(...grants.map(g=>g.until));
    const gDisp=$('#grant-timer-display');if(gDisp)gDisp.textContent=mmss(soonest-state.now);
  }
  if(grants.length){
    for(const el of document.querySelectorAll('[data-left]')){
      const g=grantFor(el.dataset.left);
      if(g)el.textContent=mmss(g.until-state.now);
    }
  }
  if(isLocked){const left=$('#lock-left');if(left)left.textContent=hhmm(state.lockUntil-state.now);}
}

// ── Sự kiện người dùng ───────────────────────────────────────────────────────
document.addEventListener('click',async e=>{
  if(e.target.id==='drawerBackdrop'){closeDrawer();return;}

  const navEl=e.target.closest('[data-nav]');
  const b=e.target.closest('button');
  if(!b&&navEl){
    activeView=navEl.dataset.nav;
    if(activeView==='analytics')statsRange=7;
    render();
    return;
  }
  if(!b)return;

  if(b.id==='open-drawer-btn'){
    if(drawerOpen)closeDrawer();else openDrawer();
    return;
  }
  if(b.id==='closeDrawerBtn'){closeDrawer();return;}
  if(b.dataset.drawerTab){
    drawerTab=b.dataset.drawerTab;
    expandedUnlockId=null;
    cancelHoldUnlock();
    renderDistractionDrawer();
    return;
  }

  if(b.id==='open-setup'||b.id==='warn-setup'){$('#setup-body').innerHTML=setupView();$('#setup').showModal();return;}
  if(b.id==='setup-close'||b.id==='setup-done'){$('#setup').close();return;}
  if(b.id==='open-stats'){statsRange=7;activeView='analytics';render();return;}
  if(b.id==='top-credit-btn'||b.id==='open-redeem-sheet'||b.id==='header-redeem-btn'){openRedeemDialog();return;}
  if(b.id==='theme-toggle-btn'){
    const next=effectiveTheme()==='dark'?'light':'dark';
    await act('settings',{theme:next});
    toast(next==='dark'?'Chế độ Tối (Đen · Trắng · Đỏ)':'Chế độ Sáng (Trắng · Đen · Đỏ)');
    return;
  }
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
    if(custom)$('#custom')?.focus();
    return;
  }
  const a=b.dataset.action,id=b.dataset.id;if(!a)return;
  if(a==='toggle-unlock'){
    expandedUnlockId=expandedUnlockId===id?null:id;
    cancelHoldUnlock();
    renderDistractionDrawer();
    return;
  }
  if(a==='set-unlock-dur'){
    unlockDurationChoice=Number(b.dataset.mins);
    renderDistractionDrawer();
    return;
  }
  if(a==='hold-unlock')return;
  if(a==='start')await act('start',{minutes,mode:sessionMode});
  else if(a==='cancel')ask('Dừng phiên tập trung?',`Bạn sẽ mất ${earned(state.session)} credit đã tích lũy trong phiên này.`,()=>act('cancel'));
  else if(a==='redeem'){
    const sel=document.getElementById('m-'+id);
    const m=sel?Number(sel.value):unlockDurationChoice;
    ask(`Mở ${id} trong ${m} phút?`,`${m} credit bị trừ ngay khi xác nhận và thời gian bắt đầu tính từ lúc đó, kể cả khi bạn chưa mở website. Kết thúc sớm không hoàn credit.`,
      async()=>{if(await act('redeem',{id,minutes:m}))toast('Đã mở. Bạn có thể truy cập ngay.');});
  }
  else if(a==='endGrant')ask('Kết thúc sớm mục này?','Mục này bị chặn lại ngay. Credit đã đổi không được hoàn lại.',()=>act('endGrant',{id}));
  else if(a==='endAll')ask('Kết thúc tất cả?','Mọi mục đang mở sẽ bị chặn lại ngay. Credit đã đổi không được hoàn lại.',()=>act('endGrant'));
  else if(a==='targetDelete')ask(`Bỏ chặn ${id}?`,'Website này sẽ không còn bị chặn và biến mất khỏi danh sách đổi credit.',()=>act('targetDelete',{id}));
});

// Hold-to-unlock mouse/touch listeners inside Drawer
document.addEventListener('mousedown',e=>{
  const holdBtn=e.target.closest('[data-action="hold-unlock"]');
  if(holdBtn&&!holdBtn.disabled)beginHoldUnlock(holdBtn.dataset.id);
});
document.addEventListener('touchstart',e=>{
  const holdBtn=e.target.closest('[data-action="hold-unlock"]');
  if(holdBtn&&!holdBtn.disabled){
    e.preventDefault();
    beginHoldUnlock(holdBtn.dataset.id);
  }
},{passive:false});
['mouseup','mouseleave','touchend','touchcancel'].forEach(evt=>{
  window.addEventListener(evt,()=>{if(activeHoldItemId)cancelHoldUnlock();});
});

window.addEventListener('resize',()=>{
  positionSegmentedThumb($('#top-nav'),$('#mainNavThumb'));
  positionSegmentedThumb($('#modeSegment'),$('#modeThumb'));
  if(drawerOpen)positionSegmentedThumb($('#drawerSegment'),$('#drawerThumb'));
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
  updateSliderTrackFill();
  if($('#start-label'))$('#start-label').textContent=minutes+' phút';
  if($('#timer-display'))$('#timer-display').textContent=`${String(minutes).padStart(2,'0')}:00`;
  if($('#timerRewardHint'))$('#timerRewardHint').textContent=`+${creditsFor(minutes)} phút thưởng`;
  if($('#rule-minutes'))$('#rule-minutes').textContent=minutes+' phút';
  if($('#rule-credits'))$('#rule-credits').textContent=creditsFor(minutes)+' credit';
  if($('#rule-payoff'))$('#rule-payoff').textContent=creditsFor(minutes)+' phút';
});

document.addEventListener('change',e=>{if(e.target.id==='idle')act('settings',{idleSeconds:Number(e.target.value)});});

window.matchMedia('(prefers-color-scheme:dark)').addEventListener('change',()=>{
  if(state&&state.theme==='system')render();
});

window.brain.onState(s=>{
  const previous=state;state=s;
  const sig=signature(s);
  if(sig!==lastSignature)render(sig);else live();
  if(previous?.session&&!s.session){
    const last=s.lastSession;
    toast(last?.status==='completed'?`Hoàn tất phiên! +${num(last.credits)} credit.`:`Phiên đã dừng: ${last?.reason||'Gián đoạn'}. Không cộng credit.`);
  }
});

// Phím tắt: Escape đóng Drawer; Ctrl+, mở Cài đặt; Ctrl+Shift+T chuyển sang Thống kê
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&drawerOpen&&!document.querySelector('dialog[open]')){
    closeDrawer();
    return;
  }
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
