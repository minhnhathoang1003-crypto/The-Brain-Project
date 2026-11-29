const $=s=>document.querySelector(s);
const num=n=>String(n).replace('.',',');
const mmss=ms=>{const t=Math.max(0,Math.ceil(ms/1000));return `${String(Math.floor(t/60)).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`;};

function render(s){
  if(!s)return;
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
      sub.textContent='Nhấn Win+L';
      prog.style.width='0%';
    } else {
      const rem=Math.max(0,ss.durationMs-ss.elapsedMs);
      const pct=ss.durationMs>0?Math.min(100,Math.max(0,ss.elapsedMs/ss.durationMs*100)):0;
      const earned=num(Number((Math.min(ss.elapsedMs,ss.durationMs)/60000/(s.ratio||5)).toFixed(2)));
      dot.className=ss.warnUntil?'mini-dot warn':'mini-dot active';
      timer.textContent=mmss(rem);
      sub.textContent=ss.warnUntil?'Chạm chuột!':`+${earned}⚡`;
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
