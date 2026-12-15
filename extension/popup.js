let curLang=(chrome.i18n?.getUILanguage?.()||'vi').toLowerCase().startsWith('vi')?'vi':'en';
const L=(vi,en)=>curLang==='en'?en:vi;
function applyPopupLang(lang){
  if(lang==='en'||lang==='vi')curLang=lang;
  document.documentElement.lang=curLang;
  document.getElementById('popup-h1').textContent=L('Ranh giới của bạn.','Your boundaries.');
  document.getElementById('token-label').textContent=L('Mã ghép nối từ Cài đặt ứng dụng','Pairing code from Desktop App Settings');
  document.getElementById('token').placeholder=L('Dán mã ghép nối','Paste pairing code');
  document.getElementById('pair').textContent=L('Kết nối với Windows','Connect to Windows');
  document.getElementById('disconnect').textContent=L('Ngắt kết nối & bỏ chặn','Disconnect & unblock');
  document.getElementById('popup-note').textContent=L(
    'Khi kết nối, website đã chọn sẽ bị chặn ngay, kể cả tab đang mở. Mở khóa bằng credit trong ứng dụng Windows.',
    'Once connected, selected websites are blocked immediately, including open tabs. Spend credits in the desktop app or block screen to unlock.'
  );
}
async function refresh(){
  const s=await chrome.storage.local.get(['connected','updatedAt','targets','error','token','lockUntil','language']);
  applyPopupLang(s.language);
  if(s.lockUntil>Date.now()){
    document.getElementById('status').textContent=L(
      'Chế độ khóa · còn '+Math.ceil((s.lockUntil-Date.now())/60000)+' phút. Không thể ngắt kết nối.',
      'Strict Lock · '+Math.ceil((s.lockUntil-Date.now())/60000)+' min left. Cannot disconnect.'
    );
    return;
  }
  document.getElementById('status').textContent=s.error||(s.connected&&Date.now()-s.updatedAt<15000
    ? L(`Đã kết nối · ${s.targets?.length||0} website trong danh sách`,`Connected · ${s.targets?.length||0} websites in block list`)
    : (s.token
      ? L('Đang chờ ứng dụng Windows. Kiểm tra mã và giữ ứng dụng mở.','Waiting for Windows app. Check your code and keep the app open.')
      : L('Chưa ghép nối với ứng dụng.','Not paired with the desktop app.')));
}
document.getElementById('pair').onclick=async()=>{const r=await chrome.runtime.sendMessage({type:'pair',token:document.getElementById('token').value.trim()});document.getElementById('status').textContent=r.ok?L('Đang kết nối…','Connecting…'):r.error;};
document.getElementById('disconnect').onclick=async()=>{const r=await chrome.runtime.sendMessage({type:'disconnect'});if(r&&r.ok===false){document.getElementById('status').textContent=r.error;return;}document.getElementById('token').value='';refresh();};
applyPopupLang();refresh();setInterval(refresh,2000);
