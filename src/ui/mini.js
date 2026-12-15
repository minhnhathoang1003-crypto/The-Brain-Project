const $=s=>document.querySelector(s);
let curLang='vi';
const tr=(k,v)=>window.BrainI18n?window.BrainI18n.t(curLang,k,v):k;
const num=n=>window.BrainI18n?window.BrainI18n.fmtNum(curLang,n):String(n).replace('.',',');
const mmss=ms=>{const t=Math.max(0,Math.ceil(ms/1000));return `${String(Math.floor(t/60)).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`;};

function applyMiniLang(lang){
  curLang=lang==='en'?'en':'vi';
  document.documentElement.lang=curLang;
  const start=$('#mini-start'),exp=$('#mini-expand'),cls=$('#mini-close');
  if(start){start.title=tr('mini.startTitle');start.setAttribute('aria-label',tr('mini.startTitle'));}
  if(exp){exp.title=tr('mini.expandTitle');exp.setAttribute('aria-label',tr('mini.expandTitle'));}
  if(cls){cls.title=tr('mini.closeTitle');cls.setAttribute('aria-label',tr('mini.closeTitle'));}
}

function render(s){
  if(!s)return;
  applyMiniLang(s.language);
  if(s.theme==='system')delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme=s.theme;

  const dot=$('#mini-dot');
  const timer=$('#mini-timer');
  const sub=$('#mini-sub');
  const startBtn=$('#mini-start');
  const prog=$('#mini-progress');

  const ss=s.session;
  if(ss){
    startBtn.classList.add('hidden');
    if(ss.mode==='away'&&!ss.lockedAt){
      const left=Math.max(0,Math.ceil((ss.armedUntil-s.now)/1000));
      dot.className='mini-dot warn';
      timer.textContent=`${left}s`;
      sub.textContent=tr('mini.pressWinL');
      prog.style.width='0%';
    } else {
      const rem=Math.max(0,ss.durationMs-ss.elapsedMs);
      const pct=ss.durationMs>0?Math.min(100,Math.max(0,ss.elapsedMs/ss.durationMs*100)):0;
      const earned=num(Number((Math.min(ss.elapsedMs,ss.durationMs)/60000/(s.ratio||5)).toFixed(2)));
      dot.className=ss.warnUntil?'mini-dot warn':'mini-dot active';
      timer.textContent=mmss(rem);
      sub.textContent=ss.warnUntil?tr('mini.moveMouse'):`+${earned}⚡`;
      prog.style.width=`${pct.toFixed(1)}%`;
    }
  } else {
    dot.className='mini-dot';
    timer.textContent='25:00';
    sub.textContent=`${num(s.credits||0)}⚡`;
    startBtn.classList.remove('hidden');
    prog.style.width='0%';
  }
}

$('#mini-start').onclick=()=>window.brain.mini('start25');
$('#mini-expand').onclick=()=>window.brain.mini('expand');
$('#mini-close').onclick=()=>window.brain.mini('hide');

window.brain.onMini(render);
