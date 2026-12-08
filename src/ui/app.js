let state=null,minutes=25,custom=false,lastSignature='',toastTimer,dialogRevision=0;
let activeView='focus',sessionMode='onscreen',statsRange=7,setupTab='blocker';
let redeemTargetId=null,redeemMinutes=5;
let openPopover=null; // null | 'blocked' | 'credit'
let drawerTab='websites',dockExpanded=false;
let lastPresetsKey='',lastAlertsHtml='',lastActiveHtmlKey='',lastDockKey='';

const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=n=>String(n).replace('.',',');
const mmss=ms=>{const t=Math.max(0,Math.ceil(ms/1000));return `${String(Math.floor(t/60)).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`;};
const creditsFor=m=>num(Number((m/state.ratio).toFixed(2)));
const earned=s=>num(Number((Math.min(s.elapsedMs,s.durationMs)/60000/state.ratio).toFixed(2)));
const openGrants=()=>state.grants.filter(g=>g.until>state.now);
const grantFor=id=>openGrants().find(g=>g.targetId===id);
const locked=()=>!!state.lockUntil&&state.lockUntil>state.now;
const RING_CIRCUMFERENCE=2*Math.PI*118; // ~741.42
const prefersReducedMotion=()=>window.matchMedia('(prefers-reduced-motion:reduce)').matches;

function effectiveTheme(){
  if(!state||state.theme==='system')
    return window.matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light';
  return state.theme;
}

/* ==========================================================================
   1. REAL SPRING PHYSICS ENGINE (INTERRUPTIBLE, ZERO IDLE CPU)
   ========================================================================== */
class SpringSegmentedController{
  constructor(containerEl,thumbEl){
    this.container=containerEl;
    this.thumb=thumbEl;
    this.x=0;this.vx=0;this.w=0;this.vw=0;
    this.targetX=0;this.targetW=0;
    this.initialized=false;this.rafId=null;this.lastTime=0;
    this.stiffness=440;this.damping=34;
  }
  setActive(activeBtn,immediate=false){
    if(!this.container||!this.thumb||!activeBtn)return;
    const w=activeBtn.offsetWidth;
    if(!w)return;
    this.targetX=activeBtn.offsetLeft;
    this.targetW=w;
    if(!this.initialized||immediate||document.hidden||prefersReducedMotion()){
      if(this.rafId){cancelAnimationFrame(this.rafId);this.rafId=null;}
      this.x=this.targetX;this.w=this.targetW;
      this.vx=0;this.vw=0;this.initialized=true;
      this.apply();
      return;
    }
    if(!this.rafId){
      this.lastTime=performance.now();
      this.rafId=requestAnimationFrame(t=>this.step(t));
    }
  }
  step(now){
    const dt=Math.min((now-this.lastTime)/1000,0.04);
    this.lastTime=now;
    const ax=(this.targetX-this.x)*this.stiffness-this.vx*this.damping;
    this.vx+=ax*dt;this.x+=this.vx*dt;
    const aw=(this.targetW-this.w)*this.stiffness-this.vw*this.damping;
    this.vw+=aw*dt;this.w+=this.vw*dt;
    this.apply();
    if(Math.abs(this.targetX-this.x)<0.08&&Math.abs(this.vx)<0.4&&Math.abs(this.targetW-this.w)<0.08&&Math.abs(this.vw)<0.4){
      this.x=this.targetX;this.w=this.targetW;this.vx=0;this.vw=0;
      this.apply();this.rafId=null;
    } else {
      this.rafId=requestAnimationFrame(t=>this.step(t));
    }
  }
  apply(){
    this.thumb.style.transform=`translate3d(${this.x.toFixed(2)}px,0,0)`;
    this.thumb.style.width=`${Math.max(0,this.w).toFixed(2)}px`;
  }
}

/* ==========================================================================
   2. SWIFTUI .numericText() ROLLING DIGIT ENGINE (GPU TRANSFORM + OPACITY)
   ========================================================================== */
class NumericRoller{
  constructor(containerEl){
    this.container=containerEl;
    this.slots=[];
    this.currentChars=['','2','5',':','0','0'];
    this.lastSec=25*60;
    this.plainMode=false;
    this.buildSlots();
  }
  buildSlots(){
    if(!this.container)return;
    this.container.innerHTML='';
    this.slots=[];
    this.plainMode=false;
    for(let i=0;i<6;i++){
      const slot=document.createElement('span');
      slot.className='digit-slot';
      if(i===3)slot.classList.add('is-colon');
      if(i===0&&!this.currentChars[0])slot.classList.add('is-collapsed');
      const ch=document.createElement('span');
      ch.className=i===3?'digit-char colon-char':'digit-char';
      ch.textContent=this.currentChars[i];
      slot.appendChild(ch);
      this.container.appendChild(slot);
      this.slots.push(slot);
    }
  }
  setPlain(str){
    if(!this.container)return;
    this.plainMode=true;
    if(this.container.textContent!==str)this.container.textContent=str;
  }
  formatSlots(totalSeconds){
    const clamped=Math.max(0,Math.ceil(totalSeconds));
    const mins=Math.floor(clamped/60),secs=clamped%60;
    const mStr=String(mins).padStart(2,'0'),sStr=String(secs).padStart(2,'0');
    const m0=mStr.length===3?mStr[0]:'';
    const m1=mStr.length===3?mStr[1]:mStr[0];
    const m2=mStr.length===3?mStr[2]:mStr[1];
    return [m0,m1,m2,':',sStr[0],sStr[1]];
  }
  update(totalSeconds,forceDir=null,immediate=false){
    if(!this.container)return;
    if(this.plainMode)this.buildSlots();
    const clamped=Math.max(0,Math.ceil(totalSeconds));
    const next=this.formatSlots(clamped);
    const noAnim=immediate||document.hidden||prefersReducedMotion();
    const dir=forceDir||(clamped>=this.lastSec?'up':'down');
    this.lastSec=clamped;

    for(let i=0;i<6;i++){
      const prevChar=this.currentChars[i],nextChar=next[i];
      const slot=this.slots[i];
      if(i===0)slot.classList.toggle('is-collapsed',nextChar==='');
      if(prevChar===nextChar||i===3)continue;

      if(noAnim){
        slot.innerHTML=`<span class="digit-char">${nextChar}</span>`;
      } else {
        const oldChars=slot.querySelectorAll('.digit-char');
        oldChars.forEach(el=>{
          el.classList.remove('digit-enter-up','digit-enter-down');
          el.classList.add(dir==='up'?'digit-exit-up':'digit-exit-down');
          setTimeout(()=>{if(el.parentNode===slot)slot.removeChild(el);},340);
        });
        const inc=document.createElement('span');
        inc.className=`digit-char ${dir==='up'?'digit-enter-up':'digit-enter-down'}`;
        inc.textContent=nextChar;
        slot.appendChild(inc);
      }
    }
    this.currentChars=next;
  }
}

const navSpring=new SpringSegmentedController($('#top-nav'),$('#navThumb'));
let modeSpring=null,presetSpring=null,drawerSpring=null;
let timerElement=null,timerRoller=null,focusMounted=false;

function ensureFocusMounted(){
  if(focusMounted)return;
  const host=$('#focusView');
  host.innerHTML=`
    <div id="focusAlerts" class="focus-alerts"></div>
    <div class="hero-card">
      <div id="modeRecedeBlock" class="recede-block mode-wrap">
        <div id="modeSegmented" class="seg-control mode-tabs" role="tablist" aria-label="Chế độ tập trung">
          <div id="modeThumb" class="seg-thumb"></div>
          <button type="button" role="tab" aria-selected="true" class="seg-btn mode-tab is-active on" data-mode="onscreen"
            title="Tính giờ khi bạn đang dùng máy. Rời máy quá lâu thì ứng dụng hỏi lại trước khi huỷ.">Trên máy</button>
          <button type="button" role="tab" aria-selected="false" class="seg-btn mode-tab" data-mode="away"
            title="Cho việc không cần máy tính. Tính giờ bằng thời gian màn hình bị khoá — bắt đầu xong, nhấn Win+L.">Ngoài máy</button>
        </div>
        <div class="subtitle-stage">
          <p id="modeSubtitle" class="subtitle-text">Tập trung sâu trên máy tính · Tự động kích hoạt chặn website gây xao nhãng</p>
        </div>
      </div>

      <div class="timer-ring-shell">
        <div class="ring-ambient-glow"></div>
        <svg class="focus-ring-svg" viewBox="0 0 260 260" aria-hidden="true">
          <circle class="ring-track-svg" cx="130" cy="130" r="118" fill="none" stroke-width="4.2" />
          <circle id="focus-progress-arc" class="ring-progress-svg" cx="130" cy="130" r="118" fill="none" stroke-width="4.6" stroke-linecap="round"
            stroke-dasharray="741.42" stroke-dashoffset="741.42" />
        </svg>
        <div class="focus-ring-center">
          <div id="timer-display" class="numeric-timer tabular-nums" aria-live="off"></div>
          <div id="timer-status-badge" class="ring-status-row">
            <span id="ringStatusDot" class="ring-status-dot"></span>
            <span id="ringModeLabel">Trên máy</span>
          </div>
          <div id="ringRewardLabel" class="ring-reward-label tabular-nums">+5 phút thưởng</div>
        </div>
      </div>

      <div id="presetRecedeBlock" class="recede-block duration-controls">
        <div id="presetSegmented" class="seg-control seg-surface chips" role="radiogroup" aria-label="Thời lượng tập trung">
          <div id="presetThumb" class="seg-thumb"></div>
          <div id="presetButtonsHost" class="preset-buttons-host"></div>
        </div>
        <div id="customStepperWrap" class="custom-stepper-wrap">
          <div class="custom-stepper-inner">
            <div class="custom-stepper-pill">
              <button type="button" id="customMinusBtn" class="apple-press stepper-btn" aria-label="Giảm 5 phút">−</button>
              <div class="custom-stepper-input-wrap">
                <input id="custom" type="number" min="1" max="180" value="25" aria-label="Số phút tập trung">
                <span>phút</span>
              </div>
              <button type="button" id="customPlusBtn" class="apple-press stepper-btn" aria-label="Tăng 5 phút">+</button>
            </div>
          </div>
        </div>
      </div>

      <div class="cta-stage">
        <div id="ctaIdleWrap" class="cta-stage-panel">
          <button id="startFocusBtn" type="button" class="cta-primary primary big" data-action="start">
            <svg width="11" height="12" viewBox="0 0 12 14" fill="currentColor" aria-hidden="true">
              <path d="M1.2 1.1C1.2.4 2 0 2.6.35l8.8 5.9a.9.9 0 0 1 0 1.5l-8.8 5.9c-.6.35-1.4-.05-1.4-.75V1.1z"/>
            </svg>
            <span class="tabular-nums">Bắt đầu tập trung · <span id="start-label">25 phút</span></span>
          </button>
        </div>
        <div id="ctaActiveWrap" class="cta-stage-panel is-hidden-state"></div>
      </div>

      <div id="ruleRecedeBlock" class="recede-block rule-wrap">
        <dl class="rule">
          <div class="rule-item"><dt>Tập trung</dt><dd id="rule-minutes">25 phút</dd></div>
          <div class="arrow" aria-hidden="true">→</div>
          <div class="rule-item"><dt>Nhận</dt><dd id="rule-credits" class="accent">5 credit</dd></div>
          <div class="arrow" aria-hidden="true">→</div>
          <div class="rule-item"><dt>Đổi ra</dt><dd id="rule-payoff">5 phút</dd></div>
        </dl>
      </div>
    </div>

    <div id="floatingDockAnchor" class="floating-dock-anchor">
      <div id="floatingDock" class="floating-dock">
        <div class="dock-drawer-grid">
          <div class="dock-drawer-inner">
            <div class="dock-drawer-pad">
              <div class="dock-drawer-head">
                <div>
                  <div class="dock-drawer-title">Thống kê 7 ngày qua</div>
                  <div id="dockTooltipText" class="dock-drawer-sub tabular-nums">Di chuột vào từng cột để xem chi tiết</div>
                </div>
                <button id="collapseDockBtn" type="button" class="apple-press dock-collapse-btn">Thu gọn</button>
              </div>
              <div id="dockExpandedChart" class="dock-expanded-chart"></div>
            </div>
          </div>
        </div>
        <div class="dock-compact-bar">
          <div id="miniDockBars" class="week-bars" role="button" tabindex="0" title="Bấm để mở rộng nhanh biểu đồ 7 ngày" aria-label="Biểu đồ 7 ngày"></div>
          <div class="weekly-strip-right">
            <span id="weeklyFoot" class="weekly-foot tabular-nums">Hôm nay <strong>0 phút</strong> · 7 ngày <strong>0 phút</strong></span>
            <button id="open-stats" type="button" class="apple-press dock-detail-btn" title="Thống kê (Ctrl+Shift+T)">
              <span>Chi tiết</span>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M9 18l6-6-6-6"/>
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>`;

  modeSpring=new SpringSegmentedController($('#modeSegmented'),$('#modeThumb'));
  presetSpring=new SpringSegmentedController($('#presetSegmented'),$('#presetThumb'));
  timerElement=$('#timer-display');
  timerRoller=new NumericRoller(timerElement);
  lastPresetsKey='';lastAlertsHtml='';lastActiveHtmlKey='';lastDockKey='';
  focusMounted=true;
}

function unmountFocus(){
  if(!focusMounted)return;
  $('#focusView').innerHTML='';
  modeSpring=null;presetSpring=null;timerElement=null;timerRoller=null;
  focusMounted=false;
}

function reSyncAllThumbs(immediate=false){
  navSpring.setActive($('#top-nav .seg-btn.is-active'),immediate);
  if(modeSpring)modeSpring.setActive($('#modeSegmented .seg-btn.is-active'),immediate);
  if(presetSpring)presetSpring.setActive($('#presetSegmented .seg-btn.is-active'),immediate);
  if(drawerSpring&&openPopover==='blocked'){
    drawerSpring.setActive($('#drawerSegment .seg-btn.is-active'),immediate);
  }
}

function lastDays(n){
  const by=new Map(state.history.map(d=>[d.day,d]));
  const out=[];
  for(let i=n-1;i>=0;i--){
    const d=new Date(state.now);d.setDate(d.getDate()-i);
    const key=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    out.push({...(by.get(key)||{day:key,minutes:0,completed:0,interrupted:0,earned:0}),
      label:['CN','T2','T3','T4','T5','T6','T7'][d.getDay()],
      full:['Chủ Nhật','Thứ Hai','Thứ Ba','Thứ Tư','Thứ Năm','Thứ Sáu','Thứ Bảy'][d.getDay()],
      today:i===0});
  }
  return out;
}
const hhmm=ms=>{const m=Math.ceil(Math.max(0,ms)/60000);return m>=60?`${Math.floor(m/60)} giờ ${m%60} phút`:`${m} phút`;};

function toast(message,color='var(--accent-green)'){
  clearTimeout(toastTimer);
  const dot=$('#toastDot'),txt=$('#toastText'),box=$('#toast');
  if(dot)dot.style.backgroundColor=color;
  if(txt)txt.textContent=message;
  box.classList.add('visible');
  toastTimer=setTimeout(()=>box.classList.remove('visible'),3600);
}
async function act(type,p={}){
  try{
    const r=await window.brain.action(type,p);
    if(!r.ok){toast(r.error,'var(--accent-red)');return false;}
    state=r.state;render();return true;
  }catch{toast('Không thể thực hiện thao tác. Hãy thử lại.','var(--accent-red)');return false;}
}
const plainError=m=>String(m||'').replace(/^Error invoking remote method '[^']*':\s*/,'').replace(/^(Uncaught )?Error:\s*/,'')||'Không thực hiện được. Hãy thử lại.';
async function system(type,payload){
  try{const r=await window.brain.system(type,payload);if(r.message)toast(r.message);}
  catch(e){toast(plainError(e.message),'var(--accent-red)');}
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

const BRAIN_MARK_SVG=`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M12 4.4v15.2" />
  <path d="M12 5.2C11.2 3.6 8.8 3.2 7.5 4.8 5.4 5.1 4.2 7.2 5 9.3c-1.9.8-2.2 3.8-.2 5.3-.7 2.2.7 4.6 3 4.9 1.4 1.1 3.4.6 4.2-.7" />
  <path d="M12 5.2c.8-1.6 3.2-2 4.5-.4 2.1.3 3.3 2.4 2.5 4.5 1.9.8 2.2 3.8.2 5.3.7 2.2-.7 4.6-3 4.9-1.4 1.1-3.4.6-4.2-.7" />
  <path d="M5 9.3c1.6-.3 3 .4 3.6 1.5" />
  <path d="M4.8 14.6c1.4.2 2.7 0 3.6-.6" />
  <path d="M19 9.3c-1.6-.3-3 .4-3.6 1.5" />
  <path d="M19.2 14.6c-1.4.2-2.7 0-3.6-.6" />
</svg>`;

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

/* ==========================================================================
   3. POPOVER MANAGEMENT ("Khiên tập trung" & "Ngân hàng thời gian")
   ========================================================================== */
function setPopover(name){
  openPopover=openPopover===name?null:name;
  syncPopoversUI();
}
function closeAllPopovers(){
  if(openPopover!==null){
    openPopover=null;
    syncPopoversUI();
  }
}
function syncPopoversUI(){
  const isBlocked=openPopover==='blocked';
  const isCredit=openPopover==='credit';
  const drawer=$('#distractionDrawer');
  const creditPop=$('#creditPopover');
  drawer?.classList.toggle('is-open',isBlocked);
  drawer?.classList.toggle('open',isBlocked);
  creditPop?.classList.toggle('is-open',isCredit);
  $('#open-drawer-btn')?.setAttribute('aria-expanded',String(isBlocked));
  $('#top-credit-btn')?.setAttribute('aria-expanded',String(isCredit));
  if(isBlocked&&drawerSpring){
    requestAnimationFrame(()=>drawerSpring.setActive($('#drawerSegment .seg-btn.is-active'),true));
  }
}

function siteRow(t){
  const label=t.domain||t.name||t.exe;
  const g=grantFor(t.id);
  const disabledUnlock=locked()||!!state.session;
  return `<div class="row" data-target-id="${esc(t.id)}">
    <div class="row-left">
      <span class="mark ${g?'unlocked':''}">${t.exe?esc((t.name||t.exe)[0]):esc(label[0])}</span>
      <div class="row-meta">
        <span class="domain" title="${esc(t.exe?t.exe+'.exe':label)}">${esc(label)}</span>
        <div class="row-sub">
          ${g
            ? `<span class="pulse-red-dot is-pulsing"></span><b class="open-left" data-left="${esc(t.id)}">${mmss(g.until-state.now)}</b>`
            : `<span>${t.exe?'Ứng dụng':'Đang chặn'}</span>`}
        </div>
      </div>
    </div>
    <div class="row-controls">
      ${g
        ? `<button class="ghost small" data-action="endGrant" data-id="${esc(t.id)}">Kết thúc</button>`
        : `<select class="field mins" id="m-${esc(t.id)}" aria-label="Số phút mở ${esc(t.domain||t.name)}">${state.packs.map(n=>`<option value="${n}" ${n===5?'selected':''}>${n} phút</option>`).join('')}</select>
           <button class="ghost small" data-action="redeem" data-id="${esc(t.id)}" ${disabledUnlock?'disabled':''}>Mở</button>`}
      ${locked()?'<span class="locked-x" aria-hidden="true">·</span>':`<button class="x" data-action="targetDelete" data-id="${esc(t.id)}" aria-label="Bỏ chặn ${esc(t.domain||t.name)}">×</button>`}
    </div>
  </div>`;
}

function renderDistractionPopover(){
  const drawer=$('#distractionDrawer');
  if(!drawer)return;
  if(!state||!state.paired){drawer.innerHTML='';return;}

  const sites=state.targets.filter(t=>t.domain);
  const apps=state.targets.filter(t=>t.exe);
  const activeCount=state.targets.filter(t=>!grantFor(t.id)).length;

  drawer.innerHTML=`
    <div class="island-stagger pop-head sites-head">
      <div>
        <div class="pop-title">Khiên tập trung</div>
        <div class="pop-sub">${locked()?'ĐANG KHÓA · Không thể mở tạm hoặc gỡ chặn':'Tự động kích hoạt khi tập trung'}</div>
      </div>
      <div style="display:flex;align-items:center;gap:6px">
        <span class="pop-badge-red tabular-nums">${locked()?'ĐANG KHÓA':`${activeCount} đang bật`}</span>
        <button id="closeDrawerBtn" type="button" class="pop-close-x" aria-label="Đóng">×</button>
      </div>
    </div>

    <div class="island-stagger" style="display:flex;justify-content:center">
      <div id="drawerSegment" class="seg-control" style="width:100%" role="tablist">
        <div id="drawerThumb" class="seg-thumb"></div>
        <button type="button" data-drawer-tab="websites" role="tab" aria-selected="${drawerTab==='websites'}"
          class="seg-btn ${drawerTab==='websites'?'is-active on':''}" style="flex:1;text-align:center">
          Website (${sites.length})
        </button>
        <button type="button" data-drawer-tab="apps" role="tab" aria-selected="${drawerTab==='apps'}"
          class="seg-btn ${drawerTab==='apps'?'is-active on':''}" style="flex:1;text-align:center">
          Ứng dụng (${state.appBlocking?apps.length:0})
        </button>
      </div>
    </div>

    <div class="island-stagger blocker-scroll-body">
      <div class="blocker-grid">
        <div id="drawerWebPane" class="group ${drawerTab==='websites'?'':'hidden'}">
          <div class="group-head">
            <h3 class="group-title">Website</h3>
            <span class="group-count">${state.targets.length}/${state.maxTargets}</span>
          </div>

          ${state.targets.length<state.maxTargets
            ? `<form class="add" data-form="targetAdd">
                <input class="field" name="domain" maxlength="2048" placeholder="Thêm tên miền (vd: reddit.com)..." aria-label="Website cần chặn" autocomplete="off" spellcheck="false" required>
                <button type="submit" class="primary">Thêm</button>
              </form>`
            : proNote(`Bạn đã dùng hết <b>${state.maxTargets} mục</b> của bản Free. Bản Pro chặn được ${proLimit()}.`)
              || `<p class="small-note">Đã dùng hết ${state.maxTargets} mục.</p>`}

          <div class="target-list">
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
        </div>

        <div id="drawerAppsPane" class="group ${drawerTab==='apps'?'':'hidden'}">
          <div class="group-head">
            <h3 class="group-title">Ứng dụng và game</h3>
            <span class="group-count">${state.appBlocking?apps.length:'—'}</span>
          </div>

          ${state.appBlocking
            ? (apps.length
                ? `<div class="target-list">${apps.map(siteRow).join('')}</div>`
                : `<div class="empty"><span>Chưa có ứng dụng nào bị chặn.</span></div>`)
            : proNote('Chặn ứng dụng và game Windows — Steam, Liên Minh, Discord — là tính năng của <b>bản Pro</b>. Khác với chặn website, phần này cần ứng dụng đang mở để hoạt động.')}

          ${state.appBlocking&&!locked()
            ? `<button type="button" class="ghost full add-app" id="add-app" ${state.session?'disabled':''}>
                <span>+ Chọn từ ứng dụng đang mở</span>
              </button>`
            : ''}
        </div>
      </div>
    </div>`;

  drawerSpring=new SpringSegmentedController($('#drawerSegment'),$('#drawerThumb'));
  requestAnimationFrame(()=>drawerSpring.setActive($('#drawerSegment .seg-btn.is-active'),true));
}

/* ==========================================================================
   4. PERSISTENT FOCUS VIEW & BOTTOM FLOATING DOCK CHOREOGRAPHY
   ========================================================================== */
function syncDurationLabels(){
  const cred=creditsFor(minutes);
  if($('#start-label'))$('#start-label').textContent=`${minutes} phút`;
  if($('#rule-minutes'))$('#rule-minutes').textContent=`${minutes} phút`;
  if($('#rule-credits'))$('#rule-credits').textContent=`${cred} credit`;
  if($('#rule-payoff'))$('#rule-payoff').textContent=`${cred} phút`;
  if($('#creditPreviewReward'))$('#creditPreviewReward').textContent=`+${cred} credit`;
  if(!state?.session&&!openGrants().length){
    if($('#ringRewardLabel'))$('#ringRewardLabel').textContent=`+${cred} phút thưởng`;
  }
}

function syncFocusView(){
  // 1. Alerts banner
  const alertsHtml=`${uncoveredWarn()}
    ${state.system.extensionConnected?'':`<div class="warn"><b>Chưa chặn được website nào.</b> Tiện ích trình duyệt chưa kết nối, nên danh sách bên dưới chưa có hiệu lực.<br>Nếu bạn vừa mở lại ứng dụng thì chỉ cần đợi vài giây — tiện ích tự kết nối lại, <b>không phải ghép nối lại</b>. Mã ghép nối không đổi. <button class="link" id="warn-setup">Kiểm tra kết nối</button></div>`}
    ${locked()?`<div class="warn locked-note"><b>Chế độ khóa · còn <span id="lock-left">${hhmm(state.lockUntil-state.now)}</span></b><br>Không đổi được credit và không bỏ chặn được website nào cho tới khi hết giờ. Tắt ứng dụng cũng không mở khóa — tiện ích tự giữ hạn khóa. Credit bạn kiếm trong lúc này vẫn được cộng.</div>`:''}`;
  if(alertsHtml!==lastAlertsHtml){
    $('#focusAlerts').innerHTML=alertsHtml;
    lastAlertsHtml=alertsHtml;
  }

  // 2. Mode Segmented Control ("Trên máy" | "Ngoài máy")
  const s=state.session;
  const grants=openGrants();
  for(const btn of document.querySelectorAll('#modeSegmented .seg-btn')){
    const on=btn.dataset.mode===sessionMode;
    btn.classList.toggle('is-active',on);
    btn.classList.toggle('on',on);
    btn.setAttribute('aria-selected',String(on));
    btn.disabled=!!s;
  }
  modeSpring.setActive($('#modeSegmented .seg-btn.is-active'));

  // 3. Preset Segmented Bar (only rebuild DOM buttons if presets list or active preset changed)
  const presetsKey=`${state.presets.join(',')}|${custom?'custom':minutes}`;
  if(presetsKey!==lastPresetsKey){
    lastPresetsKey=presetsKey;
    $('#presetButtonsHost').innerHTML=
      state.presets.map(m=>`<button type="button" class="seg-btn chip-btn ${!custom&&minutes===m?'is-active on':''}" data-preset="${m}">${m} phút</button>`).join('')+
      `<button type="button" class="seg-btn chip-btn ${custom?'is-active on':''}" data-preset="custom">Khác</button>`;
    requestAnimationFrame(()=>presetSpring.setActive($('#presetSegmented .seg-btn.is-active'),!presetSpring.initialized));
  }
  $('#customStepperWrap').classList.toggle('is-open',custom&&!s&&!grants.length);
  if(document.activeElement!==$('#custom'))$('#custom').value=String(minutes);

  // 4. Spatial Choreography (Focus Active vs Grants vs Idle)
  const isFocusActive=!!s;
  const isRunning=!!s&&!(s.mode==='away'&&!s.lockedAt)&&!s.warnUntil;
  document.body.classList.toggle('is-focus-active',isFocusActive);
  document.body.classList.toggle('is-focus-running',isRunning);
  if(isFocusActive&&dockExpanded)toggleDock(false);

  const arc=$('#focus-progress-arc');
  const dot=$('#ringStatusDot');
  const lbl=$('#ringModeLabel');
  const rew=$('#ringRewardLabel');

  if(s){
    timerElement.id='timer';
    const away=s.mode==='away';
    const goal=creditsFor(s.durationMs/60000);
    if(away&&!s.lockedAt){
      const con=Math.max(0,Math.ceil((s.armedUntil-state.now)/1000));
      timerRoller.setPlain(String(con));
      arc.style.opacity='0';
      arc.style.strokeDashoffset=String(RING_CIRCUMFERENCE);
      dot.style.backgroundColor='var(--accent-red)';
      lbl.textContent='Chờ bạn khoá máy';
      rew.textContent=`Mục tiêu +${goal} phút thưởng`;

      const activeKey='away-wait';
      if(lastActiveHtmlKey!==activeKey){
        lastActiveHtmlKey=activeKey;
        $('#ctaActiveWrap').innerHTML=`<div class="warn" style="max-width:400px"><b>Nhấn Win+L để khoá màn hình.</b><br>Mở khoá trước khi hết giờ là mất toàn bộ credit của phiên.</div>
          <button type="button" class="cta-secondary ghost danger big" data-action="cancel">Dừng phiên</button>`;
      }
    } else {
      const remSec=Math.max(0,Math.ceil((s.durationMs-s.elapsedMs)/1000));
      timerRoller.update(remSec,'down');
      const ratio=s.durationMs>0?Math.min(1,Math.max(0.018,s.elapsedMs/s.durationMs)):0.018;
      arc.style.opacity='1';
      arc.style.strokeDashoffset=(RING_CIRCUMFERENCE*(1-ratio)).toFixed(2);
      dot.style.backgroundColor='var(--accent-red)';
      lbl.textContent=s.warnUntil?'Cảnh báo vắng mặt':away?'Ngoài máy':'Đang tập trung';
      rew.textContent=`+${goal} phút thưởng khi hoàn tất`;

      const activeKey=`run|${!!s.warnUntil}|${away}|${goal}`;
      if(lastActiveHtmlKey!==activeKey){
        lastActiveHtmlKey=activeKey;
        const canhBao=!away&&s.warnUntil
          ? `<div class="warn" style="max-width:400px"><b>Bạn còn ở đó không?</b> Phiên sẽ huỷ sau <b id="idle-left">${Math.max(0,Math.ceil((s.warnUntil-state.now)/1000))}</b> giây nếu không có thao tác nào.<br>Chạm phím hoặc chuột là tiếp tục — không cần bấm gì ở đây.</div>`
          : '';
        $('#ctaActiveWrap').innerHTML=`${canhBao}
          <div class="earning">
            <div class="earning-top">
              <span class="earning-now" id="earning">${earned(s)}</span>
              <span class="earning-goal">/ ${goal} credit</span>
            </div>
            <span class="card-kicker">Đang tích lũy</span>
            <p class="earning-risk">Số này chỉ vào ví khi phiên kết thúc trọn vẹn. Dừng lúc này là mất cả <b id="earning-risk">${earned(s)}</b> credit.</p>
          </div>
          <button type="button" class="cta-secondary ghost danger big" data-action="cancel">Dừng phiên</button>`;
      } else {
        const nowEarned=earned(s);
        if($('#earning'))$('#earning').textContent=nowEarned;
        if($('#earning-risk'))$('#earning-risk').textContent=nowEarned;
        if($('#idle-left')&&s.warnUntil)$('#idle-left').textContent=Math.max(0,Math.ceil((s.warnUntil-state.now)/1000));
      }
    }
    $('#ctaIdleWrap').classList.add('is-hidden-state');
    $('#ctaActiveWrap').classList.remove('is-hidden-state');
  } else if(grants.length){
    timerElement.id='grant-timer-display';
    const soonest=Math.min(...grants.map(g=>g.until));
    timerRoller.update(Math.max(0,Math.ceil((soonest-state.now)/1000)),'down');
    arc.style.opacity='1';
    arc.style.strokeDashoffset='0';
    dot.style.backgroundColor='var(--accent-red)';
    lbl.textContent='Đang mở tạm';
    rew.textContent=`Còn ${num(state.credits)} phút thưởng`;

    const grantsKey='grants:'+grants.map(g=>g.targetId).join(',');
    if(lastActiveHtmlKey!==grantsKey){
      lastActiveHtmlKey=grantsKey;
      $('#ctaActiveWrap').innerHTML=`<div class="open-now">
        <div class="card-kicker">Đang mở bằng phút thưởng</div>
        ${grants.map(g=>`<div class="open-row">
          <span class="domain">${esc(g.name||g.domain||g.targetId)}</span>
          <b class="open-left" data-left="${esc(g.targetId)}">${mmss(g.until-state.now)}</b>
          <button type="button" class="ghost small" data-action="endGrant" data-id="${esc(g.targetId)}">Kết thúc</button>
        </div>`).join('')}
        <button type="button" class="ghost full" data-action="endAll">Kết thúc tất cả</button>
      </div>`;
    }
    $('#ctaIdleWrap').classList.add('is-hidden-state');
    $('#ctaActiveWrap').classList.remove('is-hidden-state');
  } else {
    timerElement.id='timer-display';
    timerRoller.update(minutes*60);
    arc.style.opacity='0';
    arc.style.strokeDashoffset=String(RING_CIRCUMFERENCE);
    dot.style.backgroundColor='var(--ink-tertiary)';
    lbl.textContent=sessionMode==='away'?'Ngoài máy':'Trên máy';
    if(lastActiveHtmlKey!=='idle'){
      lastActiveHtmlKey='idle';
      $('#ctaActiveWrap').innerHTML='';
    }
    $('#ctaActiveWrap').classList.add('is-hidden-state');
    $('#ctaIdleWrap').classList.remove('is-hidden-state');
    syncDurationLabels();
  }

  // 5. Bottom Floating Stats Dock
  renderFloatingDock();
}

function renderFloatingDock(){
  const days=lastDays(7);
  const dockKey=days.map(d=>`${d.day}:${d.minutes}`).join('|')+`|${state.todayMinutes}`;
  if(dockKey===lastDockKey)return;
  lastDockKey=dockKey;

  const maxVal=Math.max(50,...days.map(d=>d.minutes));
  const weekTotal=days.reduce((n,d)=>n+d.minutes,0);

  $('#weeklyFoot').innerHTML=`Hôm nay <strong>${state.todayMinutes} phút</strong> · 7 ngày <strong>${weekTotal} phút</strong>`;

  // Compact 7 mini capsule bars
  $('#miniDockBars').innerHTML=days.map(d=>{
    let h=3,bg='var(--hairline-strong)';
    if(d.minutes>0){
      h=Math.max(8,Math.round((d.minutes/maxVal)*22));
      bg=d.today?'var(--accent-red)':'var(--ink-primary)';
    } else if(d.today){
      h=3.5;bg='var(--accent-red)';
    }
    return `<div class="week-day ${d.minutes?'has':''} ${d.today?'now':''}" title="${d.day}: ${d.minutes} phút">
      <div class="week-track"><i style="height:${h}px;background-color:${bg}"></i></div>
      <span>${d.label}</span>
    </div>`;
  }).join('');

  // Expanded drawer staggered spring bars
  const exp=$('#dockExpandedChart');
  exp.innerHTML=days.map((d,idx)=>{
    const pct=d.minutes>0?Math.max(18,Math.round((d.minutes/maxVal)*100)):8;
    const bg=d.today?'var(--accent-red)':(d.minutes>0?'var(--ink-primary)':'var(--bg-well)');
    const info=`${d.full}: ${d.minutes} phút tập trung${d.minutes>0?` (+${creditsFor(d.minutes)} credit)`:''}`;
    return `<button type="button" class="weekly-col" style="height:100%;gap:6px;padding:0" data-dock-info="${esc(info)}">
      <div style="width:100%;flex:1;display:flex;align-items:flex-end;justify-content:center">
        <div class="spring-bar-fill" style="width:16px;border-radius:var(--pill);height:${pct}%;background:${bg};transition-delay:${idx*38}ms"></div>
      </div>
      <span style="font-size:10.5px;font-weight:${d.today?700:500};color:${d.today?'var(--accent-red)':'var(--ink-secondary)'}">${d.label}</span>
    </button>`;
  }).join('');
  if(dockExpanded)exp.classList.add('bars-revealed');
}

function toggleDock(force=null){
  dockExpanded=force!==null?force:!dockExpanded;
  $('#floatingDock')?.classList.toggle('is-expanded',dockExpanded);
  const exp=$('#dockExpandedChart');
  if(!exp)return;
  if(dockExpanded){
    exp.classList.remove('bars-revealed');
    requestAnimationFrame(()=>requestAnimationFrame(()=>exp.classList.add('bars-revealed')));
  } else {
    exp.classList.remove('bars-revealed');
  }
}

/* ==========================================================================
   5. GATE, APP PICKER, REDEEM DIALOG & SETTINGS DIALOG
   ========================================================================== */
function gateView(){
  return `<div class="apple-card surface-card gate-wrap gate">
    <div class="gate-head">
      <div class="brand-mark">${BRAIN_MARK_SVG}</div>
      <div><h1>Còn một bước nữa: bật bộ chặn</h1></div>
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
  closeAllPopovers();
  if(locked()){toast('Đang trong chế độ khóa.','var(--accent-red)');return;}
  if(state.session){toast('Không thể đổi phút thưởng trong phiên tập trung.','var(--accent-red)');return;}
  if(state.credits<=0){toast('Bạn chưa đủ phút thưởng. Hoàn thành một phiên tập trung để tích lũy.','var(--accent-red)');return;}
  renderRedeemDialog();
  $('#redeem-dialog').showModal();
}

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
      `<form class="preset-add" data-form="licenseActivate"><input class="field" name="key" type="text" spellcheck="false" autocomplete="off" placeholder="BRAIN-XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX" aria-label="Mã bản quyền" required><button class="primary small">Kích hoạt</button></form>`}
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
  return `<div class="set-row col"><div><b>Giao diện</b><p>Tối giản 3 màu Đen · Trắng · Đỏ theo ngôn ngữ Apple Motion Minimalism.</p></div>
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

/* ==========================================================================
   6. VIEW B: THỐNG KÊ (APPLE BENTO GRID + STAGGERED SPRING BARS)
   ========================================================================== */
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
  const dinh=Math.max(50,...rows.map(d=>d.minutes));
  const FULL_DOW=['Chủ Nhật','Thứ Hai','Thứ Ba','Thứ Tư','Thứ Năm','Thứ Sáu','Thứ Bảy'];
  const defaultDayInfo=todayRow?`${FULL_DOW[todayRow.dow]} · ${todayRow.minutes} phút`:'Hôm nay · 0 phút';

  return `<div id="view-analytics" class="stage-container">
    <div class="stats-header-bar">
      <div>
        <h1 class="stats-title">Tổng quan tập trung</h1>
        <p class="stat-range">${range.n===0?`Toàn bộ lịch sử · ${rows.length} ngày`:`${soNgay} ngày gần nhất`}${soSanh?' · '+soSanh:''}</p>
        <div class="stats-range-pills">${chips}</div>
      </div>
      <button id="backToFocusBtn" type="button" class="ghost apple-press" data-nav="focus">
        ← Quay lại Tập trung
      </button>
    </div>

    <section class="stats-top-grid" aria-label="Chỉ số tổng quan">
      <article class="apple-card metric-card">
        <span class="metric-label">Hôm nay</span>
        <div class="metric-val"><b>${state.todayMinutes}</b><span>phút</span></div>
        <p class="metric-sub" style="color:${state.todayMinutes>0?'var(--ink-secondary)':'var(--accent-red)'}">
          ${todayRow?.completed?`${todayRow.completed} phiên hoàn thành`:'Chưa có phiên nào'}
        </p>
      </article>
      <article class="apple-card metric-card">
        <span class="metric-label">${range.n===7?'Tổng 7 ngày':'Tổng thời gian'}</span>
        <div class="metric-val"><b>${range.n===7?t.phut:gioPhut(t.phut)}</b>${range.n===7?'<span>phút</span>':''}</div>
        <p class="metric-sub">Trung bình ${tb} phút/ngày</p>
      </article>
      <article class="apple-card metric-card">
        <span class="metric-label">Phút thưởng khả dụng</span>
        <div class="metric-val"><b class="accent">${num(state.credits)}</b><span>phút</span></div>
        <p class="metric-sub">Quy đổi 5:1 cho mở khóa tạm</p>
      </article>
    </section>

    ${soNgay&&soNgay<=7
      ? `<section class="apple-card chart-card" aria-label="Biểu đồ tập trung tuần này">
          <div class="chart-head">
            <div>
              <h2>Nhịp tập trung tuần này</h2>
              <p>Di chuột hoặc chạm vào từng cột để xem chi tiết</p>
            </div>
            <span id="weeklyDetailPill" class="weekly-detail-pill" data-default-info="${esc(defaultDayInfo)}">${esc(defaultDayInfo)}</span>
          </div>
          <div id="weeklyRhythmGrid" class="weekly-rhythm-grid">
            ${rows.map((d,idx)=>{
              const barH=d.minutes?Math.max(50,Math.round(d.minutes/dinh*120)):6;
              const cls=d.minutes?(d.today?'is-today':'is-active'):(d.today?'is-today-zero':'is-zero');
              const info=`${FULL_DOW[d.dow]} · ${d.minutes} phút`;
              return `<div class="weekly-col" tabindex="0" data-day-info="${esc(info)}" aria-label="${esc(info)}">
                <div class="weekly-col-track">
                  <div class="weekly-capsule spring-bar-fill ${cls}" style="${d.minutes?`height:${barH}px;`:''}transition-delay:${idx*42}ms"></div>
                </div>
                <span class="weekly-col-label ${d.today?'is-today':''}">${['CN','T2','T3','T4','T5','T6','T7'][d.dow]}</span>
              </div>`;
            }).join('')}
          </div>
        </section>`
      : (!coDuLieu
        ? `<div class="apple-card empty">Chưa có ngày nào trong khoảng này. Hoàn tất một phiên tập trung để bắt đầu.</div>`
        : `<section class="apple-card chart-card">
            <div class="chart-head"><div><h2>Nhịp tập trung</h2><p>Mỗi ô là một ngày. Ô càng đậm càng nhiều phút.</p></div></div>
            ${luoiNhiet(rows)}
          </section>`)}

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

    <section class="apple-card chart-card" aria-label="Phiên gần đây">
      <div class="chart-head">
        <div>
          <h2>Phiên gần đây</h2>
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

function revealStatsBars(){
  const grid=$('#weeklyRhythmGrid');
  if(!grid)return;
  grid.classList.remove('bars-revealed');
  requestAnimationFrame(()=>requestAnimationFrame(()=>grid.classList.add('bars-revealed')));
}

/* ==========================================================================
   7. MAIN RENDER & LIVE TICK
   ========================================================================== */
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
  if($('#toolbarBlockCount'))$('#toolbarBlockCount').textContent=String(activeBlockedCount);
  const dotEl=$('#toolbarBlockDot');
  if(dotEl){
    dotEl.style.backgroundColor=connected&&activeBlockedCount>0?'var(--accent-red)':'var(--ink-tertiary)';
    dotEl.classList.toggle('is-pulsing',connected&&activeBlockedCount>0);
  }

  const credStr=num(state.credits);
  if($('#top-credit-count'))$('#top-credit-count').textContent=credStr;
  if($('#creditPopoverVal'))$('#creditPopoverVal').textContent=`${credStr} phút`;

  const gate=!state.paired;
  $('#top-nav')?.classList.toggle('hidden',gate);
  $('#creditAnchor')?.classList.toggle('hidden',gate);
  $('#blockedAnchor')?.classList.toggle('hidden',gate);

  if(gate){
    closeAllPopovers();
    document.body.classList.remove('is-focus-active','is-focus-running');
    unmountFocus();
    $('#focusView').classList.add('hidden');
    $('#statsStage').innerHTML='';
    $('#statsStage').classList.add('is-view-hidden');
    $('#gateStage').classList.remove('hidden');
    $('#gateStage').innerHTML=gateView();
  } else {
    $('#gateStage').classList.add('hidden');
    $('#gateStage').innerHTML='';
    ensureFocusMounted();
    $('#focusView').classList.remove('hidden');

    const isAnalytics=activeView==='analytics';
    $('#nav-focus')?.classList.toggle('on',!isAnalytics);
    $('#nav-focus')?.classList.toggle('is-active',!isAnalytics);
    $('#nav-focus')?.setAttribute('aria-selected',String(!isAnalytics));
    $('#nav-analytics')?.classList.toggle('on',isAnalytics);
    $('#nav-analytics')?.classList.toggle('is-active',isAnalytics);
    $('#nav-analytics')?.setAttribute('aria-selected',String(isAnalytics));
    navSpring.setActive($('#top-nav .seg-btn.is-active'),!navSpring.initialized);

    syncFocusView();
    renderDistractionPopover();

    if(isAnalytics){
      $('#focusView').classList.add('is-view-hidden');
      $('#statsStage').innerHTML=analyticsView();
      $('#statsStage').classList.remove('is-view-hidden');
      revealStatsBars();
    } else {
      $('#statsStage').classList.add('is-view-hidden');
      $('#statsStage').innerHTML='';
      $('#focusView').classList.remove('is-view-hidden');
      requestAnimationFrame(()=>reSyncAllThumbs(!modeSpring.initialized));
    }
  }

  if($('#setup').open)$('#setup-body').innerHTML=setupView();
  if($('#redeem-dialog').open)renderRedeemDialog();

  lastSignature=precomputedSig||signature(state);
  live();
}

function live(){
  if(!state||!state.paired)return;
  const ss=state.session,grants=openGrants(),isLocked=locked();
  if(!ss&&!grants.length&&!isLocked)return;

  const arc=$('#focus-progress-arc');
  if(ss&&ss.mode==='away'&&!ss.lockedAt){
    timerRoller.setPlain(String(Math.max(0,Math.ceil((ss.armedUntil-state.now)/1000))));
  } else if(ss){
    const remSec=Math.max(0,Math.ceil((ss.durationMs-ss.elapsedMs)/1000));
    timerRoller.update(remSec,'down');
    if(arc){
      const ratio=ss.durationMs>0?Math.min(1,Math.max(0.018,ss.elapsedMs/ss.durationMs)):0.018;
      arc.style.strokeDashoffset=(RING_CIRCUMFERENCE*(1-ratio)).toFixed(2);
    }
    const nowEarned=earned(ss);
    if($('#earning'))$('#earning').textContent=nowEarned;
    if($('#earning-risk'))$('#earning-risk').textContent=nowEarned;
  }
  if($('#idle-left')&&ss&&ss.warnUntil){
    $('#idle-left').textContent=Math.max(0,Math.ceil((ss.warnUntil-state.now)/1000));
  }
  if(grants.length&&!ss){
    const soonest=Math.min(...grants.map(g=>g.until));
    timerRoller.update(Math.max(0,Math.ceil((soonest-state.now)/1000)),'down');
  }
  if(grants.length){
    for(const el of document.querySelectorAll('[data-left]')){
      const g=grantFor(el.dataset.left);
      if(g)el.textContent=mmss(g.until-state.now);
    }
  }
  if(isLocked&&$('#lock-left')){
    $('#lock-left').textContent=hhmm(state.lockUntil-state.now);
  }
}

/* ==========================================================================
   8. USER INTERACTION & KEYBOARD SHORTCUTS
   ========================================================================== */
function switchModeWithCrossfade(newMode){
  if(sessionMode===newMode||state?.session)return;
  sessionMode=newMode;
  const sub=$('#modeSubtitle');
  if(sub){
    sub.classList.add('is-swapping');
    setTimeout(()=>{
      sub.textContent=sessionMode==='away'
        ? 'Tập trung rời khỏi màn hình · Tự động ghi nhận thời gian khi khóa máy (Win+L)'
        : 'Tập trung sâu trên máy tính · Tự động kích hoạt chặn website gây xao nhãng';
      sub.classList.remove('is-swapping');
    },140);
  }
  syncFocusView();
}

document.addEventListener('click',async e=>{
  // Toggle Dock when clicking mini 7-day bars
  if(e.target.closest('#miniDockBars')){
    toggleDock();
    return;
  }
  if(e.target.closest('#collapseDockBtn')){
    toggleDock(false);
    return;
  }
  const dockBarBtn=e.target.closest('[data-dock-info]');
  if(dockBarBtn){
    if($('#dockTooltipText'))$('#dockTooltipText').textContent=dockBarBtn.dataset.dockInfo;
    return;
  }

  // Close open popovers when clicking outside anchors
  if(openPopover&&!e.target.closest('.island-anchor')&&!e.target.closest('dialog')){
    closeAllPopovers();
  }

  const navEl=e.target.closest('[data-nav]');
  const b=e.target.closest('button');
  if(!b&&navEl){
    activeView=navEl.dataset.nav;
    if(activeView==='analytics')statsRange=7;
    closeAllPopovers();
    render();
    return;
  }
  if(!b)return;

  if(b.id==='open-drawer-btn'){
    e.stopPropagation();
    setPopover('blocked');
    return;
  }
  if(b.id==='closeDrawerBtn'){
    closeAllPopovers();
    return;
  }
  if(b.id==='top-credit-btn'){
    e.stopPropagation();
    setPopover('credit');
    return;
  }
  if(b.dataset.drawerTab){
    drawerTab=b.dataset.drawerTab;
    renderDistractionPopover();
    return;
  }

  if(b.id==='open-setup'||b.id==='warn-setup'){
    closeAllPopovers();
    $('#setup-body').innerHTML=setupView();
    $('#setup').showModal();
    return;
  }
  if(b.id==='setup-close'||b.id==='setup-done'){$('#setup').close();return;}
  if(b.id==='open-stats'){closeAllPopovers();statsRange=7;activeView='analytics';render();return;}
  if(b.id==='open-redeem-sheet'||b.id==='header-redeem-btn'){openRedeemDialog();return;}
  if(b.id==='theme-toggle-btn'){
    const next=effectiveTheme()==='dark'?'light':'dark';
    await act('settings',{theme:next});
    toast(next==='dark'?'Đã chuyển sang Chế độ Tối':'Đã chuyển sang Chế độ Sáng');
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
    closeAllPopovers();
    activeView=b.dataset.nav;
    if(activeView==='analytics')statsRange=7;
    render();
    return;
  }
  if(b.dataset.setupTab){setupTab=b.dataset.setupTab;$('#setup-body').innerHTML=setupView();$('.setup-panel').scrollTop=0;return;}
  if(b.dataset.statsRange!==undefined){
    statsRange=Number(b.dataset.statsRange);
    $('#statsStage').innerHTML=analyticsView();
    revealStatsBars();
    return;
  }
  if(b.dataset.mode){switchModeWithCrossfade(b.dataset.mode);return;}
  if(b.id==='customMinusBtn'){
    minutes=Math.max(1,minutes-5);
    $('#custom').value=String(minutes);
    timerRoller.update(minutes*60,'down');
    syncDurationLabels();
    return;
  }
  if(b.id==='customPlusBtn'){
    minutes=Math.min(180,minutes+5);
    $('#custom').value=String(minutes);
    timerRoller.update(minutes*60,'up');
    syncDurationLabels();
    return;
  }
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
      async()=>{if(await act('lock',{minutes:m}))toast(`Đã khóa trong ${hhmm(m*60000)}.`,'var(--accent-red)');});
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
    syncFocusView();
    if(custom)$('#custom')?.focus();
    return;
  }

  const a=b.dataset.action,id=b.dataset.id;if(!a)return;
  if(a==='start'){
    closeAllPopovers();
    await act('start',{minutes,mode:sessionMode});
  }
  else if(a==='cancel')ask('Dừng phiên tập trung?',`Bạn sẽ mất ${earned(state.session)} credit đã tích lũy trong phiên này.`,()=>act('cancel'));
  else if(a==='redeem'){
    const sel=document.getElementById('m-'+id);
    const m=sel?Number(sel.value):5;
    ask(`Mở ${id} trong ${m} phút?`,`${m} credit bị trừ ngay khi xác nhận và thời gian bắt đầu tính từ lúc đó, kể cả khi bạn chưa mở website. Kết thúc sớm không hoàn credit.`,
      async()=>{if(await act('redeem',{id,minutes:m}))toast('Đã mở. Bạn có thể truy cập ngay.');});
  }
  else if(a==='endGrant')ask('Kết thúc sớm mục này?','Mục này bị chặn lại ngay. Credit đã đổi không được hoàn lại.',()=>act('endGrant',{id}));
  else if(a==='endAll')ask('Kết thúc tất cả?','Mọi mục đang mở sẽ bị chặn lại ngay. Credit đã đổi không được hoàn lại.',()=>act('endGrant'));
  else if(a==='targetDelete')ask(`Bỏ chặn ${id}?`,'Website này sẽ không còn bị chặn và biến mất khỏi danh sách đổi credit.',()=>act('targetDelete',{id}));
});

// Hover / focus / click trên cột biểu đồ 7 ngày cập nhật viên thuốc chi tiết góc phải
function updateWeeklyDetail(col){
  const pill=$('#weeklyDetailPill');
  if(!pill)return;
  pill.textContent=col?col.dataset.dayInfo:pill.dataset.defaultInfo;
}
document.addEventListener('mouseover',e=>{
  const col=e.target.closest('#weeklyRhythmGrid .weekly-col');
  if(col)updateWeeklyDetail(col);
  const dockCol=e.target.closest('#dockExpandedChart [data-dock-info]');
  if(dockCol&&$('#dockTooltipText'))$('#dockTooltipText').textContent=dockCol.dataset.dockInfo;
});
document.addEventListener('mouseout',e=>{
  const grid=e.target.closest('#weeklyRhythmGrid');
  if(grid&&!grid.contains(e.relatedTarget))updateWeeklyDetail(null);
});
document.addEventListener('focusin',e=>{
  const col=e.target.closest('#weeklyRhythmGrid .weekly-col');
  if(col)updateWeeklyDetail(col);
});
document.addEventListener('focusout',e=>{
  const grid=e.target.closest('#weeklyRhythmGrid');
  if(grid&&!grid.contains(e.relatedTarget))updateWeeklyDetail(null);
});

window.addEventListener('resize',()=>reSyncAllThumbs(true));

document.addEventListener('visibilitychange',()=>{
  document.body.classList.toggle('window-hidden',document.hidden);
  if(!document.hidden&&state&&state.paired){
    reSyncAllThumbs(true);
    syncFocusView();
  }
});

document.addEventListener('submit',async e=>{
  const form=e.target.closest('form[data-form]');if(!form)return;e.preventDefault();
  const data=Object.fromEntries(new FormData(form));
  if(form.dataset.form==='presetAdd'){
    const added=Math.round(Number(data.minutes));
    if(state.presets.includes(added)){toast('Khung thời gian này đã có.','var(--accent-red)');return;}
    if(await act('settings',{presets:[...state.presets,added]}))toast(`Đã thêm mốc ${added} phút.`);
    return;
  }
  if(form.dataset.form==='licenseActivate'){await system('licenseActivate',{key:data.key});return;}
  if(await act(form.dataset.form,data))toast('Đã thêm vào danh sách chặn.');
});

document.addEventListener('input',e=>{
  if(e.target.id!=='custom')return;
  minutes=Math.max(1,Math.min(180,Math.round(Number(e.target.value)||1)));
  timerRoller.update(minutes*60);
  syncDurationLabels();
});

document.addEventListener('change',e=>{if(e.target.id==='idle')act('settings',{idleSeconds:Number(e.target.value)});});

window.matchMedia('(prefers-color-scheme:dark)').addEventListener('change',()=>{
  if(state&&state.theme==='system')render();
});

window.brain.onState(s=>{
  const previous=state;state=s;
  const sig=signature(s);
  if(sig!==lastSignature)render(sig);else live();
  if(previous&&s.credits>previous.credits){
    const btn=$('#top-credit-btn');
    if(btn){btn.classList.remove('credit-pop');void btn.offsetWidth;btn.classList.add('credit-pop');}
  }
  if(previous?.session&&!s.session){
    const last=s.lastSession;
    if(last?.status==='completed')toast(`Hoàn tất phiên! +${num(last.credits)} credit.`,'var(--accent-green)');
    else toast(`Phiên đã dừng: ${last?.reason||'Gián đoạn'}. Không cộng credit.`,'var(--accent-red)');
  }
});

// Phím tắt: Escape đóng Popover / Dock; Ctrl+, mở Cài đặt; Ctrl+Shift+T chuyển sang Thống kê
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!document.querySelector('dialog[open]')){
    if(openPopover){closeAllPopovers();return;}
    if(dockExpanded){toggleDock(false);return;}
  }
  if(!e.ctrlKey||e.altKey)return;
  const dang=document.querySelector('dialog[open]');
  if(e.key===','&&!e.shiftKey){
    e.preventDefault();
    if(dang&&dang.id==='setup')return;
    dang?.close();
    closeAllPopovers();
    $('#setup-body').innerHTML=setupView();$('#setup').showModal();
    return;
  }
  if(e.shiftKey&&(e.key==='T'||e.key==='t')){
    e.preventDefault();
    dang?.close();
    closeAllPopovers();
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
  toast(r.message,r.ok?'var(--accent-green)':'var(--accent-red)');
  if(!r.ok)return;
  setupTab='license';
  $('#setup-body').innerHTML=setupView();
  if(!$('#setup').open)$('#setup').showModal();
});

window.brain.get().then(s=>{state=s;render();}).catch(()=>{
  $('#gateStage').classList.remove('hidden');
  $('#gateStage').innerHTML='<div class="stage-container"><div class="warn">Không kết nối được ứng dụng. Hãy đóng và mở lại.</div></div>';
});
