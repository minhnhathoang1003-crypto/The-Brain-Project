const $=s=>document.querySelector(s);
let target=null,busy=false,lastState=null,error='',packsKey='',curLang='vi';
const tr=(k,v)=>window.BrainI18n?window.BrainI18n.t(curLang,k,v):k;
const num=n=>window.BrainI18n?window.BrainI18n.fmtNum(curLang,n):String(n).replace('.',',');
function render(state){
  if(target?.id!==state.target?.id)error='';
  lastState=state;
  const lang=state.language==='en'?'en':'vi';
  const langChanged=lang!==curLang;
  curLang=lang;
  document.documentElement.lang=curLang;
  document.title=tr('overlay.title');
  if($('#overlay-label'))$('#overlay-label').textContent=tr('overlay.title');
  $('#back').textContent=tr('overlay.backBtn');
  $('#redeem').textContent=tr('overlay.redeemBtn');
  $('#minutes').setAttribute('aria-label',curLang==='en'?'Minutes to unlock':'Số phút muốn mở');
  const changedTarget=target?.id!==state.target?.id;
  target=state.target;
  $('#app-name').textContent=target?.name||tr('overlay.defaultApp');
  $('#balance').textContent=tr('overlay.balance',{n:num(state.credits)});
  const locked=state.lockUntil>Date.now();
  $('#explain').textContent=locked
    ? tr('overlay.locked')
    : state.sessionActive?tr('overlay.inSession')
    : error||tr('overlay.explain');
  const nextPacksKey=`${curLang}:${JSON.stringify(state.packs)}`;
  if(nextPacksKey!==packsKey||langChanged){
    const prevVal=$('#minutes').value;
    $('#minutes').innerHTML=state.packs.map(n=>`<option value="${n}" ${n===5?'selected':''}>${tr('overlay.packOption',{n})}</option>`).join('');
    if(prevVal&&state.packs.includes(Number(prevVal)))$('#minutes').value=prevVal;
    packsKey=nextPacksKey;
  }
  if(changedTarget)$('#minutes').value=String(state.packs.includes(5)?5:state.packs[0]);
  $('#minutes').disabled=locked||state.sessionActive||busy;
  $('#redeem').disabled=locked||state.sessionActive||busy||!target;
  $('#back').disabled=busy;
}
$('#redeem').onclick=async()=>{
  if(busy||!target)return;
  const payload={id:target.id,minutes:Number($('#minutes').value)};
  busy=true;error='';render(lastState);
  try{
    const r=await window.brain.action('redeem',payload);
    if(!r.ok)error=r.error;
  }catch{error=tr('overlay.redeemError');}
  finally{busy=false;render(lastState);}
};
$('#back').onclick=()=>window.brain.overlay('back');
window.brain.onOverlay(render);
