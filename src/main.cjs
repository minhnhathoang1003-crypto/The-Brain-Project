const {app,BrowserWindow,ipcMain,powerMonitor,safeStorage,dialog,shell,clipboard,nativeTheme,Menu,Tray,screen}=require('electron');
const fs=require('node:fs'); const path=require('node:path'); const http=require('node:http'); const crypto=require('node:crypto');
const {WebSocketServer,WebSocket}=require('ws'); const {Engine,initial,migrate,VERSION,WELCOME_CREDITS}=require('./engine.cjs');
const {ForegroundWatcher,listWindows,uncoveredBrowser}=require('./foreground.cjs');
const license=require('./license.cjs');
const {createUpdater}=require('./updater.cjs');
// Kênh góp ý. App cố ý không thu thập gì, nên đây là đường duy nhất để người dùng
// nói với tác giả rằng họ kẹt ở đâu. Website giữ bản sao của hai giá trị này
// trong website/config.js — đổi thì nhớ đổi cả hai.
const EMAIL='minhnhat.hoang1003@gmail.com';
const REPO='https://github.com/minhnhathoang1003-crypto/The-Brain-Project';
const SITE='https://the-brain-project.vercel.app';
// Trang tiện ích trên Chrome Web Store. Để trống thì ứng dụng quay về hướng dẫn nạp thủ
// công (Developer mode → Load unpacked) — không bao giờ hiện một link chết.
// Dùng dạng chỉ có ID, không kèm slug tên: slug đổi theo tên tiện ích, còn ID thì không.
// Google tự chuyển tiếp 301 sang địa chỉ đầy đủ.
const EXTENSION_URL='https://chromewebstore.google.com/detail/coiphhfihfbpecbbmlacejgjbcgikhhn';
// Bản tiện ích thấp nhất còn đủ tính năng của ứng dụng này. 0.7.0 là bản đầu tiên đổi
// được credit ngay trên màn hình chặn; bản cũ hơn vẫn chặn đúng và vẫn giữ hạn khóa,
// chỉ là màn hình chặn bảo người dùng quay lại ứng dụng.
const MIN_EXTENSION='0.7.0';
if(process.env.BRAIN_TEST_DIR) app.setPath('userData',process.env.BRAIN_TEST_DIR);
// Windows ghép cửa sổ với shortcut đã ghim qua id này. Thiếu nó, taskbar coi app là một
// chương trình lạ và hiện icon mặc định thay vì icon của shortcut.
app.setAppUserModelId('com.humanos.brain');
if(!app.requestSingleInstanceLock()) {app.quit();} else {
let win,overlay,mini=null,watcher,engine,server,wss,interval,tray=null,updater=null,bridgeError=null,quitting=false,blockedNow=null,closing={exe:'',until:0};
// Trình duyệt mà tiện ích không với tới được, ghi lại lần đầu thấy nó lên tiền cảnh.
let uncovered=null, uncoveredBoQua=new Set();
const PORT=process.env.BRAIN_TEST_DIR?Number(process.env.BRAIN_TEST_PORT||47831):47831;

// Link kích hoạt: sau khi trả tiền, khách bấm một nút và Windows mở app kèm mã, để
// không ai phải gõ lại 36 ký tự bằng tay.
//
// Dòng này là chỗ DUY NHẤT đăng ký giao thức. Tùy chọn "protocols" của
// electron-builder chỉ có tác dụng trên macOS — trình cài NSIS không đụng tới nó,
// nên đừng thêm lại vào package.json rồi tưởng là xong.
//
// Đăng ký lúc chạy cũng đúng hơn cho bản cài theo từng người dùng: nó ghi vào
// HKCU và tự sửa lại nếu app được cài sang chỗ khác. Trình cài bật runAfterFinish
// nên app chạy ngay sau khi cài, kịp đăng ký trước khi ai đó bấm link.
//
// Test không được sửa registry của máy, trừ khi bài test nói thẳng là nó muốn thế
// và tự dọn sau — tests/protocol.cjs làm đúng vậy.
if(!process.env.BRAIN_TEST_DIR||process.env.BRAIN_TEST_PROTOCOL==='1'){
  if(app.isPackaged) app.setAsDefaultProtocolClient(license.PROTOCOL);
  else app.setAsDefaultProtocolClient(license.PROTOCOL,process.execPath,[path.resolve(process.argv[1]||'.')]);
}
// Link tới trước khi app kịp dựng xong thì giữ lại, xử lý sau. Mất link ở đây nghĩa
// là khách trả tiền xong bấm nút mà chẳng thấy gì xảy ra.
let onDeepLink=null,pendingKey=null;
const takeLink=key=>{if(!key)return;if(onDeepLink)onDeepLink(key);else pendingKey=key;};
app.on('second-instance',(_e,argv)=>{
  if(win&&!win.isDestroyed()){if(win.isMinimized())win.restore();win.show();win.focus();}
  takeLink(license.keyFromArgv(argv));
});
app.whenReady().then(()=>{
  const dataFile=path.join(app.getPath('userData'),'brain-data.enc');
  const extensionFolder=app.isPackaged?path.join(app.getPath('userData'),'extension'):path.join(__dirname,'../extension');
  if(app.isPackaged)fs.cpSync(path.join(process.resourcesPath,'extension'),extensionFolder,{recursive:true});
  if(!safeStorage.isEncryptionAvailable()){dialog.showErrorBox('Không thể lưu dữ liệu an toàn','Windows chưa cung cấp mã hóa cho tài khoản này. Ứng dụng sẽ đóng.');app.quit();return;}
  function save(s){const temp=dataFile+'.tmp';fs.writeFileSync(temp,safeStorage.encryptString(JSON.stringify(s)));fs.renameSync(temp,dataFile);}
  let state=initial();
  const firstRun=!fs.existsSync(dataFile);
  if(firstRun) state.credits=WELCOME_CREDITS;
  try {if(fs.existsSync(dataFile)){state=JSON.parse(safeStorage.decryptString(fs.readFileSync(dataFile)));if(state.version!==VERSION&&!fs.existsSync(dataFile+'.backup'))fs.copyFileSync(dataFile,dataFile+'.backup',fs.constants.COPYFILE_EXCL);}state=migrate(state);}
  catch(e){dialog.showErrorBox('Không đọc được dữ liệu',`Dữ liệu được giữ nguyên tại ${dataFile}.\n${e.message}`);app.quit();return;}
  engine=new Engine(state,()=>Date.now(),save);engine.recover();save(state);
  nativeTheme.themeSource=engine.s.theme;

  // Bản quyền nằm ở file riêng, cố ý không nằm trong brain-data.enc: nút "Xóa toàn bộ
  // dữ liệu" gọi initial(), nên để chung là người đã trả tiền reset dữ liệu mất luôn
  // thứ họ mua. File này cũng không bị xóa khi reset.
  const licenseFile=path.join(app.getPath('userData'),'brain-license.enc');
  function saveLicense(r){
    if(!r){fs.rmSync(licenseFile,{force:true});license.load(null);return;}
    const temp=licenseFile+'.tmp';
    fs.writeFileSync(temp,safeStorage.encryptString(JSON.stringify(r)));
    fs.renameSync(temp,licenseFile);
    license.load(r);
  }
  // Bản quyền đọc không được thì bỏ qua và chạy tiếp — quy tắc 3: không bao giờ chặn app mở lên.
  try{ if(fs.existsSync(licenseFile)) license.load(JSON.parse(safeStorage.decryptString(fs.readFileSync(licenseFile)))); }
  catch{ license.load(null); }
  // Hai luật chặn cài đặt, quyết ở đây vì chỉ chỗ này nhìn thấy state của engine.
  function whyCannotInstall(){
    if(engine.s.session)
      return 'Đang chạy phiên tập trung. Cài bản mới phải đóng ứng dụng, và đóng giữa phiên là mất toàn bộ credit đang tích lũy.';
    if(engine.s.lockUntil&&engine.s.lockUntil>Date.now())
      return 'Đang trong chế độ khóa. Trong lúc ứng dụng tắt để cài, phần chặn ứng dụng Windows sẽ ngừng hoạt động — chặn website thì vẫn còn vì tiện ích tự giữ.';
    return null;
  }
  try{
    const {autoUpdater}=require('electron-updater');
    updater=createUpdater({app,autoUpdater,onChange:()=>broadcast(),canInstall:whyCannotInstall});
    updater.start();
  }catch(e){ updater=null; }  // hỏng cập nhật không bao giờ được làm app không mở lên

  const windowBackground=()=>nativeTheme.shouldUseDarkColors?'#0a0a0a':'#f7f7f8';
  const extensionConnected=()=>!!wss&&[...wss.clients].some(ws=>ws.authed&&ws.readyState===WebSocket.OPEN&&Date.now()-(ws.appliedAt||0)<5000);
  // Cảnh báo tự tắt khi người dùng đã xử lý: chặn hẳn trình duyệt đó, hoặc bảo bỏ qua.
  // Tính lại mỗi lần chụp thay vì giữ một cờ riêng, để không bao giờ có chuyện danh sách
  // chặn đã có nó mà cảnh báo vẫn còn treo.
  const uncoveredNow=()=>uncovered&&!uncoveredBoQua.has(uncovered.exe)
    &&!engine.s.targets.some(t=>t.exe===uncovered.exe) ? uncovered : null;
  // Đọc từ Windows khi khởi động, khi focus cửa sổ, hoặc khi người dùng bật/tắt mục này —
  // không gọi Registry mỗi giây trong vòng lặp nền.
  let cachedStartup=false;
  const refreshStartup=()=>{try{cachedStartup=!!app.getLoginItemSettings({path:process.execPath,args:['--hidden']}).openAtLogin;}catch{cachedStartup=false;}return cachedStartup;};
  refreshStartup();
  const khởiĐộngCùng=()=>cachedStartup;
  // Bản tiện ích đang nối. null nghĩa là bản cũ tới mức chưa biết tự khai phiên bản.
  // Lấy kết nối MỚI NHẤT, không phải cái đầu tiên gặp. Lúc tiện ích nối lại (cập nhật
  // xong, bật lại trình duyệt), dây cũ còn thoi thóp trong wss.clients thêm một nhịp —
  // trả về nó là ứng dụng báo số bản cũ trong khi bản mới đã nối xong.
  const extensionVersion=()=>{
    if(!wss)return null;
    let mới=null;
    for(const ws of wss.clients)
      if(ws.authed&&ws.readyState===WebSocket.OPEN&&ws.appliedAt&&(!mới||ws.authedAt>mới.authedAt)) mới=ws;
    return mới?mới.extVersion||null:null;
  };
  // So sánh theo từng số, không so chuỗi: '0.10.0' phải lớn hơn '0.9.0'.
  const cũHơn=(a,b)=>{const x=String(a).split('.').map(Number),y=String(b).split('.').map(Number);
    for(let i=0;i<Math.max(x.length,y.length);i++){const d=(x[i]||0)-(y[i]||0);if(d)return d<0;}return false;};
  const snapshot=()=>({...engine.snapshot(),system:{extensionConnected:extensionConnected(),
    extension:(()=>{const v=extensionVersion();
      return extensionConnected()?{version:v,outdated:!v||cũHơn(v,MIN_EXTENSION),wanted:MIN_EXTENSION}:null;})(),bridgeError,platform:process.platform,version:app.getVersion(),update:updater?updater.snapshot():null,uncovered:uncoveredNow(),startup:khởiĐộngCùng(),packaged:app.isPackaged,extensionUrl:EXTENSION_URL}});
  let capNhatKhay=()=>{};
  let sendMini=()=>{};
  let lastRulesKey='', lastRulesSentAt=0, lastExtKey='', wasLive=false;
  const broadcast=(force=true)=>{
    const now=Date.now();
    const extConn=extensionConnected();
    const extVer=extConn?extensionVersion():null;
    const unc=uncoveredNow();
    const extKey=`${extConn?1:0}|${extVer||''}|${bridgeError||''}|${unc?unc.exe:''}`;
    const isLive=!!engine.s.session||engine.s.grants.some(g=>g.until>now)||(!!engine.s.lockUntil&&engine.s.lockUntil>now);
    const needUi=force||isLive||wasLive||extKey!==lastExtKey;
    lastExtKey=extKey;
    wasLive=isLive;

    if(needUi){
      const snap=snapshot();
      if(win&&!win.isDestroyed()&&(force||(win.isVisible()&&!win.isMinimized())))win.webContents.send('state',snap);
      sendMini(snap);
    }
    capNhatKhay();
    if(wss){
      const rules=engine.rules();
      const rulesKey=JSON.stringify({...rules,now:0});
      if(force||rulesKey!==lastRulesKey||now-lastRulesSentAt>=2500){
        lastRulesKey=rulesKey;
        lastRulesSentAt=now;
        const payload=JSON.stringify(rules);
        for(const ws of wss.clients)if(ws.authed&&ws.readyState===WebSocket.OPEN)ws.send(payload);
      }
    }
  };

  // Kiểm lại bản quyền với máy chủ hai tuần một lần. Chạy trễ và không chờ: khởi động
  // không bao giờ được phụ thuộc vào mạng. Không nối được thì bản ghi giữ nguyên.
  setTimeout(()=>{license.revalidate().then(r=>{if(r&&r.changed&&r.record){saveLicense(r.record);broadcast();}}).catch(()=>{});},20000).unref?.();

  // Kích hoạt bằng link. Ba điều phải giữ:
  //   1. Bấm lại link cũ không được làm gì cả — khách hay bấm nhầm nút trong email.
  //   2. Đổi sang mã khác thì trả lượt của mã cũ về máy chủ trước, nếu không mã cũ
  //      vĩnh viễn mất một lượt cho một máy không còn dùng nó.
  //   3. Hỏng thế nào cũng chỉ là một dòng thông báo. Không hộp thoại, không đóng app.
  onDeepLink=async key=>{
    if(win&&!win.isDestroyed()){if(win.isMinimized())win.restore();win.show();win.focus();}
    const noi=r=>{if(win&&!win.isDestroyed())win.webContents.send('activation',r);};
    const dang=license.stored();
    if(dang&&dang.key===key&&dang.status==='active')
      return noi({ok:true,message:'Máy này đã kích hoạt bằng đúng mã đó rồi.'});
    try{
      if(dang&&dang.key&&dang.key!==key&&dang.instanceId) await license.deactivate();
      const r=await license.verify(key);
      if(r.ok){saveLicense(r.record);broadcast();}
      noi(r.ok?{ok:true,message:r.message}:{ok:false,message:r.error});
    }catch(err){noi({ok:false,message:err.message});}
  };
  // Khởi động nguội: Windows nhét link vào argv của tiến trình đầu tiên.
  takeLink(license.keyFromArgv(process.argv));
  if(pendingKey){const k=pendingKey;pendingKey=null;onDeepLink(k);}
  server=http.createServer((req,res)=>{res.writeHead(404);res.end();});
  wss=new WebSocketServer({noServer:true,maxPayload:4096});
  server.on('upgrade',(req,socket,head)=>{
    if(req.url!=='/bridge'||!/^chrome-extension:\/\/[a-p]{32}$/.test(req.headers.origin||'')){socket.destroy();return;}
    wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws));
  });
  wss.on('connection',ws=>{
    const deadline=setTimeout(()=>{if(!ws.authed)ws.close();},3000);
    ws.on('message',raw=>{try {const m=JSON.parse(raw);if(!ws.authed){const a=Buffer.from(String(m.token||'')),b=Buffer.from(engine.s.token);if(a.length!==b.length||!crypto.timingSafeEqual(a,b)){ws.close();return;}ws.authed=true;ws.authedAt=Date.now();ws.extVersion=typeof m.version==='string'&&/^\d+(\.\d+){0,3}$/.test(m.version)?m.version:null;clearTimeout(deadline);ws.send(JSON.stringify(engine.rules()));if(!engine.s.paired){engine.s.paired=true;engine.commit();}}else if(m.applied!==undefined){ws.appliedAt=m.applied===true?Date.now():0;}
      else if(m.redeem&&typeof m.redeem==='object'){
        // Đổi credit ngay trên màn hình chặn của trình duyệt. Cùng một hình dạng
        // quyền với lớp phủ chặn ứng dụng ở ipcMain 'action': chỉ được mở đúng thứ
        // đang bị chặn, không phải bất cứ mục nào trong danh sách.
        //
        // Mọi luật vẫn do engine quyết: chế độ khóa, đang trong phiên, không đủ
        // credit, mục đang mở rồi. Ở đây không nới một luật nào.
        const id=String(m.redeem.targetId||''),minutes=Number(m.redeem.minutes);
        const reqId=Number(m.redeem.reqId)||0;
        let kq;
        try{
          const target=engine.s.targets.find(t=>t.id===id);
          if(!target||!target.domain)throw Error('Không tìm thấy website trong danh sách.');
          engine.action('redeem',{id,minutes});
          kq={ok:true,until:engine.s.grants.find(g=>g.targetId===id)?.until||null};
        }catch(err){kq={ok:false,error:err.message};}
        // Đẩy luật mới lên dây TRƯỚC khi báo "xong": tiện ích cần gỡ luật chặn rồi
        // mới nên để trang điều hướng, nếu không nó bị đá ngược về màn hình chặn.
        if(kq.ok)broadcast();
        if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify({redeemResult:{...kq,reqId}}));
      }}catch{ws.close();}});
    ws.on('error',()=>{});ws.on('close',()=>clearTimeout(deadline));
  });
  server.on('error',e=>{bridgeError=`Cổng ${PORT}: ${e.code}. Tiện ích chưa kết nối được.`;broadcast();});
  server.listen(PORT,'127.0.0.1');
  const fromWindow=(event,window)=>!!window&&!window.isDestroyed()&&event.sender===window.webContents&&event.senderFrame===window.webContents.mainFrame;
  function verify(event){if(!fromWindow(event,win))throw Error('Không được phép.');}
  ipcMain.handle('state',e=>{verify(e);refreshStartup();return snapshot();});
  ipcMain.handle('listApps',async e=>{verify(e);return listWindows();});
  // Menu chuột phải do CHÍNH WINDOWS vẽ, không phải một cái div giả trong HTML.
  //
  // Menu tự vẽ bằng HTML luôn sai một thứ gì đó: không tràn ra ngoài cửa sổ được, không
  // theo chủ đề hệ thống, không nghe phím mũi tên, và ở chế độ tương phản cao thì trông
  // như một hộp lạ. Menu.popup() là thứ người dùng Windows đã quen từ mọi ứng dụng khác.
  //
  // Mọi mục ở đây chỉ là lối tắt tới lệnh ĐÃ CÓ. Không có lệnh nào chỉ tồn tại trong
  // menu chuột phải — giấu tính năng sau chuột phải là tối giản sai chỗ.
  ipcMain.handle('contextMenu',(e,kind,payload)=>{
    verify(e);
    if(kind!=='target')return;
    const id=String(payload?.id||'');
    const t=engine.s.targets.find(x=>x.id===id);
    if(!t)return;
    const ten=t.domain||t.name||t.exe;
    const khoa=!!engine.s.lockUntil&&engine.s.lockUntil>Date.now();
    const dangMo=engine.s.grants.some(g=>g.targetId===id&&g.until>Date.now());
    const chay=(type,p)=>{try{engine.action(type,p);broadcast();}
      catch(err){if(win&&!win.isDestroyed())win.webContents.send('activation',{ok:false,message:err.message});}};

    const muc=[];
    for(const phut of engine.snapshot().packs.slice(0,3))
      muc.push({label:`Mở ${phut} phút`,enabled:!khoa&&!engine.s.session&&!dangMo&&engine.s.credits>=phut,
        click:()=>chay('redeem',{id,minutes:phut})});
    if(dangMo)muc.push({type:'separator'},{label:'Kết thúc lượt mở',click:()=>chay('endGrant',{id})});
    muc.push({type:'separator'},
      {label:`Bỏ chặn ${ten}`,enabled:!khoa,click:()=>chay('targetDelete',{id})});
    Menu.buildFromTemplate(muc).popup({window:win});
  });
  ipcMain.handle('action',(e,type,p)=>{try{
    // Lớp phủ chỉ được đổi credit cho đúng ứng dụng đang che, không có quyền của cửa sổ chính.
    const fromOverlay=fromWindow(e,overlay);
    if(fromOverlay){
      if(type!=='redeem'||!overlay.isVisible()||!blockedNow||p?.id!==blockedNow.id)
        throw Error('Không được phép.');
    }else verify(e);
    if(type==='redeem'&&!extensionConnected()&&!String(p?.id||'').startsWith('app:'))
      throw Error('Kết nối tiện ích trình duyệt trước khi đổi credit.');
    engine.action(type,p);
    if(fromOverlay)hideOverlay();
    if(type==='settings'&&p.theme!==undefined){nativeTheme.themeSource=engine.s.theme;if(win&&!win.isDestroyed()){win.setBackgroundColor(windowBackground());try{win.setTitleBarOverlay(titleBarOverlay());}catch{}}}
    broadcast();return {ok:true,state:snapshot()};
  }catch(err){return {ok:false,error:err.message};}});
  ipcMain.handle('system',async(e,type,payload)=>{verify(e);
    if(type==='licenseActivate'){
      const result=await license.verify(payload?.key);
      if(!result.ok)throw Error(result.error);
      saveLicense(result.record);broadcast();
      return {ok:true,message:result.message};
    }
    if(type==='licenseRemove'){
      // Trả lượt kích hoạt lại cho máy chủ TRƯỚC khi xóa bản ghi, vì sau khi xóa thì
      // không còn instanceId để mà trả. Lỗi mạng không được chặn việc gỡ.
      let freed=false;try{freed=(await license.deactivate()).freed;}catch{}
      saveLicense(null);broadcast();
      return {ok:true,message:freed?'Đã gỡ mã khỏi máy này và trả lại một lượt kích hoạt.':'Đã gỡ mã bản quyền khỏi máy này.'};
    }
    if(type==='updateCheck'){if(!updater)throw Error('Không dùng được bộ cập nhật.');updater.check();return {ok:true,message:'Đang kiểm tra bản mới…'};}
    if(type==='updateDownload'){if(!updater)throw Error('Không dùng được bộ cập nhật.');const r=updater.download();if(!r.ok)throw Error(r.error);return {ok:true,message:'Đang tải bản mới…'};}
    if(type==='updateInstall'){if(!updater)throw Error('Không dùng được bộ cập nhật.');const r=updater.install();if(!r.ok)throw Error(r.error);return {ok:true,message:'Đang đóng ứng dụng để cài…'};}
    if(type==='feedbackEmail'){
      // Điền sẵn phiên bản và trạng thái kết nối để đỡ một vòng hỏi đi hỏi lại.
      // Người dùng nhìn thấy toàn bộ nội dung trước khi bấm gửi — không có gì lén.
      const than=[`Phiên bản: ${app.getVersion()}`,`Windows: ${process.getSystemVersion()}`,
        `Tiện ích: ${extensionConnected()?'đã kết nối':'chưa kết nối'}`,'','Tôi muốn góp ý:',''].join('\r\n');
      await shell.openExternal(`mailto:${EMAIL}?subject=${encodeURIComponent('Góp ý The Brain Project '+app.getVersion())}&body=${encodeURIComponent(than)}`);
      return {ok:true,message:'Đang mở ứng dụng email của bạn…'};
    }
    if(type==='startup'){
      // Lớp chặn ứng dụng và lớp phủ chỉ tồn tại khi ứng dụng đang chạy. Sau mỗi lần
      // khởi động lại máy, nếu không có mục này thì chúng đơn giản là không bật.
      // Mặc định TẮT, và bật lên là quyết định của người dùng — tự ý ghi vào mục khởi
      // động của Windows là kiểu hành xử khiến người ta mất lòng tin vào phần mềm.
      const bật=!!payload?.on;
      // Chạy từ mã nguồn thì process.execPath là electron.exe trong node_modules. Ghi cái
      // đó vào mục khởi động của Windows là để lại một mục rác trỏ vào Electron trần, và
      // nó sẽ còn đó sau khi thư mục dự án bị xoá. Chỉ bản đã cài mới được ghi.
      if(!app.isPackaged) throw Error('Chỉ bản đã cài mới đặt được mục khởi động cùng Windows.');
      app.setLoginItemSettings({openAtLogin:bật,path:process.execPath,args:['--hidden']});
      refreshStartup();
      broadcast();
      return {ok:true,message:bật?'Sẽ tự chạy cùng Windows, mở ra ở dạng thu nhỏ.':'Sẽ không tự chạy cùng Windows nữa.'};
    }
    if(type==='dismissBrowserWarning'){
      if(uncovered)uncoveredBoQua.add(uncovered.exe);
      broadcast();return {ok:true};
    }
    if(type==='openExtensionStore'){
      if(!EXTENSION_URL)throw Error('Chưa có link cửa hàng. Dùng cách nạp thủ công bên dưới.');
      await shell.openExternal(EXTENSION_URL);return {ok:true};
    }
    if(type==='openSite'){await shell.openExternal(SITE);return {ok:true};}
    if(type==='openRepo'){await shell.openExternal(REPO);return {ok:true};}
    // Mở trang giá chứ không mở thẳng trang thanh toán: ở đó có bảng so sánh, giá và
    // chính sách hoàn tiền. Cũng để link thanh toán chỉ nằm đúng một chỗ là
    // website/config.js, không phải chép thêm một bản vào app.asar rồi lệch nhau.
    if(type==='openBuy'){await shell.openExternal(SITE+'/gia');return {ok:true};}
    if(type==='openPrivacy'){await shell.openExternal(SITE+'/quyen-rieng-tu');return {ok:true};}
    if(type==='feedbackIssues'){await shell.openExternal(REPO+'/issues/new');return {ok:true};}
    if(type==='copyPairing'){clipboard.writeText(engine.s.token);return {ok:true,message:'Đã sao chép mã ghép nối.'};}
    if(type==='extensionFolder'){await shell.openPath(extensionFolder);return {ok:true};}
    if(type==='miniToggle'){toggleMini(true);return {ok:true};}
    if(type==='reset'){
      // Nếu không chặn, xóa dữ liệu trở thành nút thoát chế độ khóa chỉ bằng một cú click.
      if(engine.s.lockUntil&&engine.s.lockUntil>Date.now())
        throw Error('Đang trong chế độ khóa. Không xóa được dữ liệu cho tới khi hết giờ khóa.');
      const result=await dialog.showMessageBox(win,{type:'warning',buttons:['Giữ dữ liệu','Xóa toàn bộ'],defaultId:0,cancelId:0,message:'Xóa credit, danh sách chặn và mã ghép nối?',detail:'Không thể hoàn tác. Tiện ích sẽ ngắt ghép nối và bỏ chặn; bạn cần ghép lại nếu muốn sử dụng tiếp.'});if(result.response===1){if(wss)for(const ws of wss.clients){if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify({reset:true,targets:[],grants:[]}));ws.close();}engine.s=initial();save(engine.s);for(const suffix of ['.backup','.tmp'])fs.rmSync(dataFile+suffix,{force:true});broadcast();return {ok:true,message:'Đã xóa dữ liệu.'};}return {ok:true};}
    throw Error('Thao tác không hợp lệ.');
  });
  // Thanh tiêu đề gộp vào nội dung. Trước 0.8.0 có HAI thanh chồng nhau: thanh của
  // Windows (tên + nút cửa sổ) và thanh .bar của ứng dụng (logo + tên + trạng thái +
  // nút ⚙). Cùng một cái tên hiện hai lần, và mất 90px chiều cao cho phần trang trí.
  //
  // titleBarOverlay để CHÍNH WINDOWS vẽ ba nút thu nhỏ/phóng to/đóng — không tự vẽ
  // lại bằng HTML. Nút tự vẽ luôn sai một thứ gì đó: vùng snap khi kéo lên mép trên,
  // menu chuột phải của cửa sổ, hành vi ở chế độ tương phản cao, kích thước theo DPI.
  const titleBarOverlay=()=>({color:windowBackground(),
    symbolColor:nativeTheme.shouldUseDarkColors?'#f5f5f7':'#141416',height:54});
  win=new BrowserWindow({width:450,height:680,minWidth:400,minHeight:560,show:false,icon:path.join(__dirname,'../assets/icon.png'),backgroundColor:windowBackground(),title:'The Brain Project',autoHideMenuBar:true,titleBarStyle:'hidden',titleBarOverlay:titleBarOverlay(),webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,backgroundThrottling:true}});

  // ── Mini Floating Bar (Trạng thái 0: siêu mảnh chỉ hiện đúng đồng hồ đếm ngược) ──
  const miniVisible=()=>!!mini&&!mini.isDestroyed()&&mini.isVisible();
  sendMini=(snap=snapshot(),force=false)=>{if(mini&&!mini.isDestroyed()&&(force||mini.isVisible()))mini.webContents.send('mini',snap);};
  function showMini(){
    if(!mini||mini.isDestroyed()){
      let x=undefined,y=undefined;
      try{
        const area=screen.getPrimaryDisplay().workArea;
        x=area.x+area.width-236;
        y=area.y+16;
      }catch{}
      mini=new BrowserWindow({width:220,height:42,x,y,show:false,frame:false,resizable:false,maximizable:false,minimizable:false,fullscreenable:false,alwaysOnTop:true,skipTaskbar:true,backgroundColor:windowBackground(),title:'The Brain Project · Mini',webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
      mini.loadFile(path.join(__dirname,'ui/mini.html'));
      mini.webContents.setWindowOpenHandler(()=>({action:'deny'}));
      mini.webContents.on('will-navigate',e=>e.preventDefault());
      mini.on('closed',()=>{mini=null;capNhatKhay();});
    }
    const push=()=>sendMini(snapshot(),true);
    if(mini.webContents.isLoading())mini.webContents.once('did-finish-load',push);else push();
    mini.setAlwaysOnTop(true,'screen-saver');
    mini.showInactive();
    capNhatKhay();
  }
  function hideMini(){if(mini&&!mini.isDestroyed())mini.hide();capNhatKhay();}
  function toggleMini(hideMain=false){
    if(miniVisible()){hideMini();if(win&&!win.isDestroyed()){win.show();if(win.isMinimized())win.restore();win.focus();}}
    else{showMini();if(hideMain&&win&&!win.isDestroyed())win.hide();}
  }
  const hien=()=>{if(win&&!win.isDestroyed()){win.show();if(win.isMinimized())win.restore();win.focus();}};
  ipcMain.on('mini',(e,choice)=>{
    if(!fromWindow(e,mini))return;
    if(choice==='expand'){hideMini();hien();}
    else if(choice==='hide'){hideMini();}
    else if(choice==='start25'){try{engine.action('start',{minutes:25,mode:'onscreen'});broadcast();}catch{}}
  });

  // ── Khay hệ thống (Trạng thái 0: chuột phải bật nhanh phiên 25p/50p) ────────
  const fmtMMSS=ms=>{const t=Math.max(0,Math.ceil(ms/1000));return `${String(Math.floor(t/60)).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`;};
  const fmtNum=n=>String(n).replace('.',',');
  function batNhanhTuKhay(minutes,mode='onscreen'){
    try{
      engine.action('start',{minutes,mode});
      if(!process.env.BRAIN_TEST_DIR)showMini();
      broadcast();
    }catch(err){
      hien();
      if(win&&!win.isDestroyed())win.webContents.send('activation',{ok:false,message:err.message});
    }
  }
  let lastTrayKey='';
  capNhatKhay=()=>{
    if(!tray)return;
    const s=engine.s.session;
    const credits=fmtNum(engine.s.credits);
    const soMuc=engine.s.targets.length;
    const coGrant=engine.s.grants.some(g=>g.until>Date.now());
    const miniOn=miniVisible();
    let con='', awayWait=false;
    if(s){
      awayWait=s.mode==='away'&&!s.lockedAt;
      con=awayWait
        ? `${Math.max(0,Math.ceil((s.armedUntil-Date.now())/1000))} giây để khoá máy`
        : fmtMMSS(s.durationMs-s.elapsedMs);
    }
    const trayKey=`${s?(awayWait?'w':'s')+con:'i'}|${credits}|${soMuc}|${coGrant?1:0}|${miniOn?1:0}`;
    if(trayKey===lastTrayKey)return;
    lastTrayKey=trayKey;
    const muc=[];
    if(s){
      tray.setToolTip(`The Brain Project — ${awayWait?'Chờ khoá máy (Win+L)':'Đang tập trung · còn '+con}`);
      muc.push(
        {label:awayWait?`● Chờ khoá màn hình (${con})`:`● Đang tập trung · còn ${con}`,enabled:false},
        {label:'■ Dừng phiên tập trung',click:()=>{
          hien();
          const chon=dialog.showMessageBoxSync(win,{type:'question',buttons:['Tiếp tục tập trung','Dừng và hủy phiên'],defaultId:0,cancelId:0,message:'Dừng phiên tập trung lúc này sẽ mất toàn bộ credit đang tích lũy.'});
          if(chon===1){engine.action('cancel');broadcast();}
        }}
      );
    } else {
      tray.setToolTip(`The Brain Project — ${credits} credit · Đang chặn ${soMuc} mục`);
      muc.push(
        {label:`⚡ Số dư: ${credits} credit · Đang chặn ${soMuc} mục`,enabled:false},
        {type:'separator'},
        {label:'▶ Bắt đầu nhanh · 25 phút (+5 credit)',enabled:!coGrant,click:()=>batNhanhTuKhay(25,'onscreen')},
        {label:'▶ Bắt đầu nhanh · 50 phút (+10 credit)',enabled:!coGrant,click:()=>batNhanhTuKhay(50,'onscreen')},
        {label:'⏾ Phiên ngoài máy · 25 phút (Win+L)',enabled:!coGrant,click:()=>batNhanhTuKhay(25,'away')}
      );
    }
    muc.push(
      {type:'separator'},
      {label:miniOn?'Ẩn thanh đồng hồ nổi (Mini Bar)':'◰ Thanh đồng hồ nổi (Mini Bar)',click:()=>toggleMini(false)},
      {label:'Mở The Brain Project',click:hien},
      {type:'separator'},
      {label:'Thoát',click:()=>{if(win&&!win.isDestroyed())win.close();else app.quit();}}
    );
    try{tray.setContextMenu(Menu.buildFromTemplate(muc));}catch{}
  };
  function dungKhay(){
    if(tray)return;
    try{ tray=new Tray(path.join(__dirname,'../assets/icon.ico')); }
    catch{ tray=null; return; }
    tray.on('click',hien);
    tray.on('double-click',hien);
    capNhatKhay();
  }
  dungKhay();
  win.once('ready-to-show',()=>{
    if(process.argv.includes('--hidden'))return;
    if(win.isMaximized())win.unmaximize();
    win.setContentSize(450,680);
    win.show();
  });
  nativeTheme.on('updated',()=>{
    const bg=windowBackground();
    if(win&&!win.isDestroyed()){
      win.setBackgroundColor(bg);
      try{win.setTitleBarOverlay(titleBarOverlay());}catch{}
    }
    if(mini&&!mini.isDestroyed())mini.setBackgroundColor(bg);
  });
  win.on('show',()=>{if(win&&!win.isDestroyed())win.webContents.send('state',snapshot());});
  win.on('focus',()=>{refreshStartup();});
  win.loadFile(path.join(__dirname,'ui/index.html'));
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));win.webContents.on('will-navigate',e=>e.preventDefault());
  win.on('close',e=>{
    // Bước 1: đang có phiên thì hỏi trước, y như cũ. Thu nhỏ xuống khay KHÔNG hỏi —
    // phiên vẫn chạy bình thường, không mất gì.
    const xuongKhay=()=>tray&&engine.s.closeAction==='tray';
    if(engine.s.session&&!quitting&&!xuongKhay()){
      const choice=dialog.showMessageBoxSync(win,{type:'question',buttons:['Tiếp tục tập trung','Đóng và hủy phiên'],defaultId:0,cancelId:0,message:'Đóng ứng dụng sẽ hủy phiên và không cộng credit.'});
      if(choice===0){e.preventDefault();return;}
      engine.stop('Đóng ứng dụng');quitting=true;
    }
    if(quitting||!tray)return;

    // Bước 2: chưa từng chọn thì hỏi một lần, rồi nhớ. Không hỏi lại mỗi lần đóng —
    // hỏi đi hỏi lại một câu người dùng đã trả lời là cách nhanh nhất để họ bực.
    if(!engine.s.closeAction){
      const chon=dialog.showMessageBoxSync(win,{type:'question',
        buttons:['Thu nhỏ xuống khay','Thoát hẳn'],defaultId:0,cancelId:0,
        title:'Khi bấm dấu X thì làm gì?',
        message:'Bấm X thì thu nhỏ xuống khay hay thoát hẳn?',
        detail:'Chặn ứng dụng và game chỉ hoạt động khi The Brain Project còn chạy. Thu nhỏ xuống khay thì nó vẫn chặn; thoát hẳn thì không.\n\nChặn website không bị ảnh hưởng — tiện ích trình duyệt tự giữ danh sách.\n\nĐổi lại bất cứ lúc nào trong ⚙ → Ứng dụng.'});
      engine.action('settings',{closeAction:chon===0?'tray':'quit'});
      broadcast();
    }
    if(engine.s.closeAction==='tray'){e.preventDefault();win.hide();if(engine.s.session&&!process.env.BRAIN_TEST_DIR)showMini();}
  });
  // Chỉ thoát sau khi cửa sổ chính thực sự đóng: lựa chọn tiếp tục tập trung vẫn được tôn trọng.
  win.on('closed',()=>{win=null;if(mini&&!mini.isDestroyed())mini.destroy();mini=null;app.quit();});
  // Khoá màn hình và máy ngủ có Ý NGHĨA NGƯỢC NHAU ở hai loại phiên.
  //
  //   Phiên trên máy — bạn hứa ngồi ở máy. Khoá hoặc ngủ là vi phạm, huỷ như cũ.
  //   Phiên ngoài máy — bạn hứa RỜI máy. Khoá là điều kiện để bắt đầu tính giờ, và
  //     máy ngủ trong lúc khoá còn là bằng chứng mạnh hơn rằng không ai đụng vào nó.
  //
  // Đây là chỗ duy nhất trong ứng dụng biết Windows vừa khoá hay mở khoá. Engine
  // không tự đoán được, và người dùng thì không được phép tự khai.
  const ngoaiMay=()=>engine.s.session&&engine.s.session.mode==='away';
  powerMonitor.on('suspend',()=>{if(!ngoaiMay())engine.stop('Máy chuyển sang chế độ ngủ');broadcast();});
  powerMonitor.on('lock-screen',()=>{
    if(ngoaiMay())engine.action('screenLock'); else engine.stop('Máy đã khóa màn hình');
    broadcast();
  });
  powerMonitor.on('unlock-screen',()=>{if(ngoaiMay())engine.action('screenUnlock');broadcast();});
  // ── Chặn ứng dụng Windows ──────────────────────────────────────────────────
  // Không giết tiến trình nào. Khi ứng dụng bị chặn lên tiền cảnh thì phủ một cửa sổ
  // luôn-trên-cùng lên trên nó, đúng giao diện trang chặn website. Người dùng đổi credit
  // để mở, hoặc chọn quay lại làm việc và cửa sổ kia bị thu nhỏ.
  function overlayState(target){
    return {target:target?{id:target.id,name:target.name}:null,credits:engine.s.credits,
      packs:engine.snapshot().packs,lockUntil:engine.s.lockUntil||0,sessionActive:!!engine.s.session};
  }
  function showOverlay(target){
    if(!overlay||overlay.isDestroyed()){
      overlay=new BrowserWindow({show:false,frame:false,fullscreen:true,alwaysOnTop:true,skipTaskbar:true,
        backgroundColor:windowBackground(),
        webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
      overlay.loadFile(path.join(__dirname,'ui/overlay.html'));
      overlay.webContents.setWindowOpenHandler(()=>({action:'deny'}));
      overlay.webContents.on('will-navigate',e=>e.preventDefault());
      overlay.on('closed',()=>{overlay=null;});
    }
    blockedNow=target;
    const send=()=>{if(overlay&&!overlay.isDestroyed())overlay.webContents.send('overlay',overlayState(target));};
    if(overlay.webContents.isLoading())overlay.webContents.once('did-finish-load',send);else send();
    overlay.setAlwaysOnTop(true,'screen-saver');
    overlay.show();overlay.focus();
  }
  function hideOverlay(){blockedNow=null;if(overlay&&!overlay.isDestroyed())overlay.hide();}
  ipcMain.on('overlay',(e,choice)=>{
    if(!fromWindow(e,overlay)||choice!=='back'||!overlay.isVisible()||!blockedNow)return;
    const exe=blockedNow.exe;
    hideOverlay();
    // Yêu cầu ứng dụng tự đóng, rồi cho nó vài giây để thoát. Nếu sau khoảng đó nó vẫn còn
    // (ví dụ đang hỏi lưu file), lớp phủ quay lại — không có giấy thông hành miễn phí nào.
    if(watcher?.closeApp(exe)) closing={exe,until:Date.now()+3000};
  });
  watcher=new ForegroundWatcher();
  watcher.on('unavailable',message=>{bridgeError=bridgeError||`Không bật được chặn ứng dụng: ${message}`;broadcast();});
  const inGrace=exe=>closing.exe===exe&&closing.until>Date.now();
  watcher.on('change',({exe})=>{
    // Thấy một trình duyệt ngoài tầm với của tiện ích thì ghi lại để báo, chứ không
    // chặn gì cả — chặn nó hay không là quyết định của người dùng.
    const tênTrìnhDuyệt=uncoveredBrowser(exe);
    if(tênTrìnhDuyệt&&uncovered?.exe!==exe){uncovered={exe,name:tênTrìnhDuyệt};broadcast();}
    const target=inGrace(exe)?null:engine.blockedApp(exe);
    if(target){if(!blockedNow||blockedNow.id!==target.id)showOverlay(target);}
    else if(blockedNow&&exe&&exe!=='the brain project'&&exe!=='electron')hideOverlay();
  });
  watcher.start();
  // Móc cho kiểm thử: cho phép bơm sự kiện cửa sổ tiền cảnh mà không cần mở game thật.
  if(process.env.BRAIN_TEST_DIR){global.__brainWatcher=watcher;global.__brainEngine=engine;}

  interval=setInterval(()=>{
    engine.tick(powerMonitor.getSystemIdleTime());broadcast(false);
    // Hết giờ mở hoặc vừa bật khóa: lớp phủ phải theo kịp mà không cần đổi cửa sổ.
    const exe=watcher?.current?.exe;
    if(exe&&!inGrace(exe)){
      const target=engine.blockedApp(exe);
      if(target&&(!blockedNow||blockedNow.id!==target.id))showOverlay(target);
      // Lớp phủ tự chiếm tiền cảnh; đừng coi cửa sổ Electron đó là lý do bỏ chặn.
      else if(!target&&blockedNow&&!engine.blockedApp(blockedNow.exe))hideOverlay();
    }
    if(blockedNow&&overlay&&!overlay.isDestroyed())overlay.webContents.send('overlay',overlayState(blockedNow));
  },1000);
});
app.on('window-all-closed',()=>app.quit());
app.on('before-quit',()=>{quitting=true;if(mini&&!mini.isDestroyed())mini.destroy();mini=null;tray?.destroy();tray=null;clearInterval(interval);watcher?.stop();if(engine)engine.stop('Ứng dụng đã thoát');if(wss)for(const ws of wss.clients)ws.close();server?.close();});
}
