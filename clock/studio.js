/* CLOCK Studio · 2027 Masaaki Sakamoto */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const engine=TimeEngine.create($('dial'));
  const zoneDefault=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';
  const builtin={at:Date.UTC(2026,11,31,15,0,35),zone:'Asia/Tokyo',url:'https://clock.masaaki.ai/',title:'',duration:0,effect:'particles',message:'A new era starts now.',links:[{label:'masaaki.ai',url:'https://masaaki.ai/'},{label:'masaakioffice.com',url:'https://masaakioffice.com/'}]};

  const clone=c=>TimeCore.decode(TimeCore.encode(c));
  const langKey='clock-studio:lang';
  let lang=navigator.language?.toLowerCase().startsWith('ja')?'ja':'en';
  try{const saved=localStorage.getItem(langKey);if(['ja','en'].includes(saved))lang=saved}catch{}
  const word={
    create:['時計をつくる','New clock'],listTitle:['自分の時計','My clocks'],list:['自分の時計','My clocks'],sample:['サンプル','Sample'],
    help:['使い方','Help'],preview:['演出を試す','Preview'],use:['共有','Share'],save:['保存','Save'],saved:['保存しました','Clock saved'],
    title:['CLOCK Studio','CLOCK Studio'],more:['その他','More'],hint:['変更したいところをタップ','Tap any detail to edit'],
    close:['閉じる','Close'],closePlay:['編集に戻る','Back to editor'],expand:['全画面','Fullscreen'],shrink:['全画面を終了','Exit fullscreen'],
    replay:['もう一度再生','Replay'],last:['残り5秒','Last 5 s'],instant:['QR','QR'],after:['表示後','After'],
    date:['日付','Date'],time:['時刻','Time'],zone:['タイムゾーン','Time zone'],now:['1分後に設定','In 1 minute'],back:['戻る','Back'],
    chooseDate:['日付を変更','Edit date'],chooseTime:['時刻を変更','Edit time'],chooseSite:['QRの行き先を変更','Edit QR destination'],
    message:['メッセージ','Message'],blank:['メッセージを追加','Add a message'],left:['左のリンク','Left link'],right:['右のリンク','Right link'],
    name:['表示名','Label'],target:['QRの行き先','QR destination'],when:['いつQRに変えますか？','When should the QR appear?'],where:['どこを開きますか？','Where should it lead?'],
    whenNote:['この時刻の35秒前から演出が始まります。','The animation begins 35 seconds before this time.'],
    past:['設定時刻を過ぎています。本番画面にはQRかリンクがすぐに出ます。','The time has passed. The live view will show the QR or link immediately.'],
    pastEdit:['設定時刻を過ぎています。タップして編集','This time has passed. Tap to edit.'],
    next:['次へ','Continue'],build:['時計を編集','Edit clock'],apply:['完了','Done'],newSave:['コピーを保存','Save a copy'],
    skip:['保存せずに戻る','Discard changes'],discard:['変更を保存しますか？','Save changes?'],askDelete:['この時計を削除しますか？','Delete this clock?'],
    deleted:['時計を削除しました','Clock deleted'],delete:['削除','Delete'],copyClock:['複製','Duplicate'],copiedClock:['複製しました','Clock duplicated'],
    options:['演出・表示時間','Motion and duration'],effect:['演出','Motion'],particles:['オリジナル','Original'],minimal:['ミニマル','Minimal'],
    duration:['QRの表示時間','Show the QR for'],forever:['表示し続ける','Keep visible'],secs:['秒',' s'],
    late:['QRの表示後は、時計とともにリンクが残ります。','After the QR disappears, the link stays on screen.'],
    account:['アカウント','Account'],signIn:['パスキーでサインイン','Sign in with a passkey'],
    enroll:['パスキーを作って保存','Create a passkey and save'],
    first:['時計を保存','Save your clock'],enrollNote:['初回だけパスキーを作成します。次からは同じパスキーで自分の時計を開けます。','Create one passkey to manage all your clocks. Use it again on your other devices.'],
    returning:['登録済みのパスキーを使う','Use an existing passkey'],
    continueSave:['サインインして保存','Sign in and save'],
    firstPrivate:['このパソコンで開ける閲覧リンクを作ります。','The viewing link will work on this computer.'],
    firstPublic:['保存すると、リンクを知っている人が時計を見られます。','Anyone with the link will be able to view this clock.'],
    firstAgain:['サインインが必要です。作成時のパスキーで編集を再開できます。','Sign in with your original passkey to continue.'],
    private:['このリンクは同じパソコンで開いてください。表示後のQRはスマートフォンで読み取れます。','Open this link on the same computer. Once the code appears, scan it with a phone.'],
    public:['QRの行き先は指定時刻まで閲覧者に送られません。下の2つのリンクは時刻前から表示されます。','The QR destination is held until the scheduled time. The two footer links are visible immediately.'],
    footerNote:['このリンクは指定時刻より前から表示されます。','This link is visible before the reveal.'],
    empty:['まだ時計がありません。','You have no clocks yet.'],add:['予備のパスキーを追加','Add a backup passkey'],
    added:['パスキーを追加しました','Passkey added'],fresh:['本人確認をしてからパスキーを追加できます。','Verify your identity before adding another passkey.'],
    keyCount:['登録したパスキー','Passkeys'],keysNote:['すべてのパスキーを失うと時計を管理できなくなります。別の保存先に予備を作れます。','Keep a backup in another password manager or on a security key. Losing every passkey means losing access.'],
    logout:['サインアウト','Sign out'],keyVerify:['パスキーで本人確認','Verify with a passkey'],
    active:['共有中','Shared'],paused:['停止中','Paused'],pause:['共有を停止','Pause sharing'],resume:['共有を再開','Resume sharing'],
    pauseAsk:['共有を停止しますか？','Pause sharing?'],pauseNote:['閲覧リンクを無効にします。再開すると同じリンクを使えます。','The viewing link will stop working until sharing resumes.'],
    pending:['未保存の変更があります。保存するとリンク先にも反映されます。','Save your changes to update the viewing link.'],
    saveAndShare:['保存してリンクを表示','Save and show link'],saveCopy:['別の時計として保存','Save as another clock'],
    goList:['自分の時計を見る','My clocks'],retry:['もう一度試す','Try again'],
    wait:['処理中…','Please wait…'],signedIn:['サインインしました','Signed in'],
    enrollStopped:['パスキーの作成が中断されました。確認画面が出ない場合は、iPhoneならSafariでお試しください。','Passkey creation stopped. If no prompt appeared, try a browser that supports passkeys, such as Safari on iPhone.'],
    loginStopped:['パスキーでのサインインが中断されたか、登録済みのパスキーが見つかりません。初めての方は時計の保存時に作成できます。','Sign-in was canceled or no passkey was found. New here? Create a passkey when you save your first clock.'],
    passBrowser:['この画面ではパスキーを使えません。iPhoneではSafariで開いてください。','Passkeys are unavailable here. On iPhone, open the page in Safari.'],
    inApp:['アプリ内ではパスキーを使えない場合があります。Safariに下書きを移して保存できます。','This app may not support passkeys. Transfer your draft to Safari to save it.'],
    externalLogin:['パスキーの確認画面が出ない場合は、このページのリンクをSafariのアドレス欄に貼り付けてください。','If no passkey prompt appears, copy this page’s link into the address bar in Safari.'],
    useHere:['この画面で試す','Try here instead'],
    transfer:['下書きを引き継ぐ','Transfer draft'],
    safari:['Safariで続ける','Continue in Safari'],
    copyDraft:['下書きリンクをコピー','Copy draft link'],
    pasteDraft:['同じ端末のブラウザのアドレス欄に貼り付け、下書きを確認して「保存」を押してください。','Paste the link into another browser on this device. Review the draft and tap Save.'],
    pasteSafari:['リンクをSafariのアドレス欄に貼り付け、下書きを確認して「保存」を押してください。','Paste the link into Safari’s address bar. Review the draft and tap Save.'],
    oneTime:['15分間・1回限り。行き先のURLを含むため、他の人には渡さないでください。','Valid for 15 minutes and one use. Keep it private. It includes your QR destination.'],
    pasteNow:['コピーしました。ブラウザのアドレス欄に貼り付けてください。','Copied. Paste into your browser’s address bar.'],
    pastedSafari:['コピーしました。Safariのアドレス欄に貼り付けてください。','Copied. Paste into Safari’s address bar.'],
    restored:['下書きを復元しました','Draft restored'],
    missingDraft:['下書きリンクをもう一度、末尾までコピーしてアドレス欄に貼り付けてください。','Paste the full draft link again, including everything after the #.'],
    transferInvalid:['リンクが使用済み、期限切れ、または不完全です。元の画面で下書きリンクを作り直してください。','This link was used, expired or is incomplete. Create a new link from the original draft.'],
    UNAVAILABLE:['接続できませんでした。通信環境を確認して、もう一度お試しください。','Could not connect. Check your connection and try again.'],
    ORIGIN:['このサイトのアドレスでは認証できません。','Sign-in is unavailable on this host.'],
    AUTH_EXPIRED:['認証の有効時間が切れました。もう一度お試しください。','The request expired. Try again.'],
    AUTH_FAILED:['パスキーを確認できませんでした。もう一度お試しください。','Could not verify this passkey. Please try again.'],
    AUTH_REQUIRED:['もう一度サインインしてください。','Sign in again to continue.'],
    PASSKEY_LIMIT:['登録できるパスキーは8つまでです。','You can register up to eight passkeys.'],
    PASSKEY_EXISTS:['登録済みです。別の保存先をお選びください。','Already registered. Choose a different password manager or security key.'],
    SLOW_DOWN:['少し時間をおいてお試しください。','Please wait a minute and try again.'],
    WRONG_OWNER:['時計の作成者と一致しません。作成時のパスキーを選んでください。','Choose the passkey you used to create this clock.'],
    FULL:['保存できる時計の上限に達しました。','Your clock collection is full.'],
    NOT_FOUND:['この時計は利用できません。共有状況をご確認ください。','This clock is unavailable. Check its sharing status.'],
    targetHint:['行き先を設定','Set destination'],
    guide2:['時計の数字やメッセージ、左右のリンクをタップして編集できます。','Tap the date, time, message or either link directly on the clock to edit it.'],
    guide3:['「演出を試す」で35秒間の変化を確認できます。保存すると閲覧リンクができます。','Preview the 35-second sequence. Save for a viewing link.'],
    seeDemo:['元日の演出を見る','Watch the New Year demo'],live:['本番の時計を開く','Open live clock'],
    shareTitle:['時計を共有','Share clock'],copyLink:['リンクをコピー','Copy link'],copyPrivate:['ローカルリンクをコピー','Copy local link'],

    copied:['リンクをコピーしました','Link copied'],manual:['選択したリンクをコピーしてください。','Copy the selected link.'],

    badURL:['https:// で始まる公開用URLを入力してください。','Enter a public URL starting with https://.'],
    URL_TOO_LONG:['もう少し短いURLを入力してください。','Enter a shorter URL.'],LABEL_INVALID:['表示名を1〜32文字で入力してください。','Use a label of 1 to 32 characters.'],
    MESSAGE_INVALID:['メッセージは80文字以内で入力してください。','Use up to 80 characters.'],
    TIME_INVALID:['日付と時刻を確認してください。','Check the date and time.'],TIME_GAP:['夏時間により存在しない時刻です。時刻を変更してください。','That time is skipped by daylight saving. Choose another.'],
    TIME_AMBIGUOUS:['夏時間で2回ある時刻です。時刻を変更するかUTCで指定してください。','That time occurs twice. Choose a different time or use UTC.'],
    ZONE_INVALID:['利用できるタイムゾーンを選んでください。','Choose an available time zone.'],

    CONFLICT:['別の画面で更新または削除されています。今の内容はコピーとして保存できます。','The clock changed in another tab. You can save your version as a copy.'],
    bad:['入力内容を確認してください。','Check your changes.'],open:['サイトを開く','Open site'],
    ready:['QRを表示しました','QR code available'],ended:['QRの表示が終了しました','QR display ended'],
    broken:['時計を開けません','Clock unavailable'],brokenInfo:['リンクが途中で切れていないか確認してください。','Check that the full clock link was copied.']
  };
  const t=k=>(word[k]||word.bad)[lang==='ja'?0:1];
  const label=(el,s)=>{el.setAttribute('aria-label',s);el.title=s};
  const show=(id,on)=>{$(id).hidden=!on};
  const text=(id,s)=>{if($(id).textContent!==s)$(id).textContent=s};
  const bind=(id,cb)=>{$(id).onclick=cb};
  const node=(tag,cls,str)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(str!=null)el.textContent=str;return el};
  const icon=id=>{const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),u=document.createElementNS(svg.namespaceURI,'use');u.setAttribute('href','#icon-'+id);svg.setAttribute('aria-hidden','true');svg.append(u);return svg};
  function button(cls,txt,handler,sym){
    const b=node('button',cls);b.type='button';
    if(sym)b.append(icon(sym));if(txt)b.append(node('span','',txt));b.onclick=handler;return b;
  }
  function translate(){
    document.documentElement.lang=lang;
    text('language',lang==='ja'?'EN':'日本語');
    document.querySelectorAll('[data-i]').forEach(el=>el.textContent=t(el.dataset.i));
    for(const id of ['account','replay','expand','more','chooseSite'])label($(id),t(id));
    label($('dismiss'),t('close'));label($('previous'),t('back'));
    label($('create'),t('create'));
  }
  function zoneName(zone){
    if(zone==='Asia/Tokyo')return 'JST';
    return zone.replaceAll('_',' ');
  }
  const local=c=>TimeCore.localAt(c.at,c.zone);
  const pretty=c=>local(c).replaceAll('-','.').replace('T','  ')+'  '+zoneName(c.zone);
  let toastTimer=0;
  function toast(s){
    clearTimeout(toastTimer);text('toast',s);show('toast',true);
    toastTimer=setTimeout(()=>show('toast',false),2550);
  }
  let screen='',draft=null,record=null,baseline='',demo=false,playKind='',playCfg=null;
  let started=0,virtual=0,lastPhase='',lastSecond=null,raf=0,timer=0,quietTimer=0;
  const dirty=()=>draft&&TimeCore.encode(draft)!==baseline;
  const sign=e=>e?.code==='URL_INVALID'?t('badURL'):t(e?.code||'UNAVAILABLE');
  function change(page){
    stop();if($('sheet').open)$('sheet').close();
    show('toast',false);
    screen=page;
    show('gate',page==='gate');show('home',page==='home');show('workspace',['edit','play'].includes(page));
    show('broken',page==='error');
    $('workspace').className=page;show('editBar',page==='edit');show('editFooter',page==='edit');
    show('targets',page==='edit');show('playBar',false);show('transport',false);
    show('late',false);show('qrTap',false);$('qrTap').removeAttribute('href');
    text('announce','');text('srtime','');
    document.title=page==='play'?'CLOCK':'CLOCK Studio';
    window.scrollTo(0,0);
  }
  function thumbnail(c){
    const canvas=node('canvas','thumb');canvas.width=canvas.height=210;canvas.setAttribute('aria-hidden','true');
    const ctx=canvas.getContext('2d');
    const pos=(c.at/1000)%60;
    for(let i=0;i<60;i++){
      const a=i*Math.PI/30;
      const x=105+91*Math.sin(a),y=105-91*Math.cos(a);
      const big=i===pos||i===(60-pos)%60;
      ctx.beginPath();ctx.arc(x,y,big?11:i%5?2.55:3.7,0,Math.PI*2);
      ctx.fillStyle=big?(i>30?'white':'#18191a'):(i<30?'#343637':'#a8abad');ctx.fill();
      if(big){ctx.lineWidth=3.5;ctx.strokeStyle='#18191a';ctx.stroke()}
    }
    const angle=((c.at/60000)%60)*Math.PI/30;
    ctx.strokeStyle='#212326';ctx.lineCap='round';ctx.lineWidth=4;
    ctx.beginPath();ctx.moveTo(105,105);ctx.lineTo(105+60*Math.sin(angle),105-60*Math.cos(angle));ctx.stroke();
    const h=Number(local(c).slice(11,13))%12+Number(local(c).slice(14,16))/60;
    ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(105,105);ctx.lineTo(105+39*Math.sin(h*Math.PI/6),105-39*Math.cos(h*Math.PI/6));ctx.stroke();
    return canvas
  }
  const localHost=location.hostname==='localhost';
  const currentPath=location.pathname.replace(/\/$/,'')||'/';
  let me=null,ownerAtEdit=null,processing=false,nowDelta=0;
  const ios=ClockBridge.appleMobile(navigator),inApp=ClockBridge.embedded(navigator);
  const transferTitle=ios?'safari':'transfer';
  const tabDraft='clock-studio:new-draft';
  function clearDraft(){try{sessionStorage.removeItem(tabDraft)}catch{}}
  function keepDraft(){
    if(record||ownerAtEdit||!draft)return;
    try{sessionStorage.setItem(tabDraft,JSON.stringify([Date.now()+900000,TimeCore.encode(draft)]))}catch{}
  }
  function savedDraft(){
    try{
      const [until,value]=JSON.parse(sessionStorage.getItem(tabDraft)||'[]');
      if(until>Date.now())return TimeCore.decode(value)
    }catch{}
    clearDraft();return null
  }
  const requestError=code=>Object.assign(new Error(code),{code});
  async function read(res){
    const result=await res.json().catch(()=>null);
    if(!res.ok||!result)throw requestError(result?.error||'UNAVAILABLE');
    return result
  }
  function api(path,method='GET',data){
    return fetch('/api/'+path,{method,credentials:'same-origin',cache:'no-store',redirect:'error',
      headers:data?{'Content-Type':'application/json'}:{},body:data?JSON.stringify(data):undefined,
      signal:typeof AbortSignal.timeout==='function'?AbortSignal.timeout(15000):undefined})
      .then(read).catch(e=>{throw e.code&&typeof e.code==='string'?e:requestError('UNAVAILABLE')})
  }
  async function refreshMe(){
    const user=await api('me');me=user.owner?user:null;return me
  }
  function pending(on){
    processing=on;
    for(const el of [$('panel'),$('editBar'),$('editFooter'),$('entry'),$('stage')]){
      el.inert=on;el.setAttribute('aria-busy',String(on))
    }
    for(const b of [$('save'),$('signIn'),$('apply')])b.disabled=on;
    if(!on&&sheet.open&&!sheet.contains(document.activeElement))$('dismiss').focus({preventScroll:true});
    if(on)show('error',false)
  }
  async function run(fn){
    if(processing)return;
    pending(true);
    try{await fn()}catch(e){
      const message=sign(e);
      if(sheet.open){text('error',message);show('error',true)}
      else if(screen==='gate'){text('gateError',message);show('gateError',true);show('gateCopy',true)}
      else toast(message)
    }finally{pending(false)}
  }
  async function authenticate(flow){
    if(!window.isSecureContext||!window.PublicKeyCredential||!window.SimpleWebAuthnBrowser||
      typeof navigator.credentials?.[flow==='login'?'get':'create']!=='function')throw requestError('passBrowser');
    const path='auth/'+flow+'/';
    // Keep the options fetch and native WebAuthn call in the button's gesture.
    const {options}=await api(path+'options','POST',{});
    let response;
    try{
      const provider=window.SimpleWebAuthnBrowser;
      response=flow==='login'?await provider.startAuthentication({optionsJSON:options}):
        await provider.startRegistration({optionsJSON:options});
    }catch(e){
      throw requestError(ClockBridge.authError(e,flow))
    }
    await api(path+'verify','POST',{response});
    if(!await refreshMe())throw requestError('AUTH_REQUIRED');
  }
  function primary(key,fn,sym){
    const el=button('primary',t(key),()=>run(fn),sym);
    fields.append(el);return el
  }
  function gate(){
    show('gateError',inApp);show('gateCopy',inApp);text('gateError',inApp?t('externalLogin'):'');
    $('rows').replaceChildren();change('gate')
  }
  bind('gateCopy',()=>{
    const id=new URLSearchParams(location.search).get('edit');
    const path=currentPath==='/create'&&/^[a-f0-9]{32}$/.test(id)?'/create?edit='+id:'/admin';
    copyToBrowser(location.origin+path,$('gateError'))
  });
  bind('signIn',()=>run(async()=>{show('gateError',false);await authenticate('login');await loadPrivate()}));
  bind('retry',()=>location.reload());
  function account(){
    panel(t('account'));
    const info=node('p','summary',me.name);
    info.append(node('small','',t('keyCount')+' · '+me.keys));fields.append(info);
    action('add','key',()=>backup());
    action('logout','exit',()=>run(async()=>{
      await api('auth/logout','POST',{});me=null;$('rows').replaceChildren();gate()
    }))
  }
  function backup(reauth=false){
    panel(t('add'),'',null,account);
    note(t('keysNote'));
    if(reauth||!me.canAdd){
      note(t('fresh'));const previous=me.owner;
      primary('keyVerify',async()=>{
        await authenticate('login');
        if(me.owner!==previous){await loadPrivate();toast(t('WRONG_OWNER'));return}
        backup()
      },'key')
    }else primary('add',async()=>{
      try{await authenticate('add');sheet.close();toast(t('added'))}
      catch(e){if(e.code==='REAUTH_REQUIRED'){backup(true);return}throw e}
    },'key')
  }
  function go(url){baseline=draft?TimeCore.encode(draft):'';location.assign(url)}
  function home(){clearDraft();go('/admin')}
  async function dashboard(){
    const data=await api('clocks');
    if(me?.owner!==data.owner){location.reload();return}
    change('home');
    $('rows').replaceChildren(...data.clocks.map(clockRow));show('empty',!data.clocks.length);
    $('listTitle').focus({preventScroll:true})
  }
  function broken(e){
    change('error');text('reason',sign(e))
  }
  async function loadPrivate(){
    if(!me){gate();return}
    try{
      if(currentPath==='/admin'){await dashboard();return}
      const id=new URLSearchParams(location.search).get('edit');
      if(!/^[0-9a-f]{32}$/.test(id||''))throw requestError('NOT_FOUND');
      const {clock}=await api('clocks/'+id);edit(clock.config,clock)
    }catch(e){
      if(e.code==='AUTH_REQUIRED'){me=null;gate()}else broken(e)
    }
  }
  function clockRow(rec){
    const c=rec.config;
    const b=button('clockRow','',()=>go('/create?edit='+rec.id));
    const info=node('span','rowBody'),name=node('span','name',c.message||new URL(c.url).host);
    name.dir='auto';
    const meta=node('span','meta');
    meta.append(node('span','',pretty(c)));
    if(!rec.published)meta.append(node('span','sample',t('paused')));
    info.append(name,meta);b.append(thumbnail(c),info,icon('chevron'));return b;
  }
  function fit(){
    const w=$('art').clientWidth;if(!w)return;
    for(const [id,scale,max] of [['caption',.0296,.080],['filmLinks',.0237,.074]]){
      const el=$(id);el.style.fontSize='';
      let f=w*scale;
      // The enlarged tap areas extend beyond the lettering. Measure only the text box.
      while(el.offsetHeight>w*max+1&&f>w*.012){f*=.92;el.style.fontSize=f+'px'}
    }
  }
  function footer(c,editing){
    const a=$('caption'),b=$('filmLinks');
    for(const el of [a,b]){el.inert=false;el.style.opacity='1';el.style.color='';el.replaceChildren()}
    show('filmLinks',!!c.links);
    if(editing){
      const msg=button(c.message?'':'placeholder',c.message||t('blank'),()=>editField('message'));
      label(msg,t('message')+' · '+(c.message||t('blank')));a.append(msg)
    }else a.textContent=c.message??c.title;
    (c.links||[]).forEach((item,i)=>{
      if(i){const separator=node('span','join','×');separator.setAttribute('aria-hidden','true');b.append(separator)}
      let el;
      if(editing){
        el=button('',item.label,()=>editField(i?'right':'left'));
        label(el,t(i?'right':'left')+' · '+item.label)
      }else{
        el=node('a','',item.label);el.href=item.url;el.target='_blank';el.rel='noopener noreferrer';
        label(el,item.label+' · '+new URL(item.url).host);
      }
      el.dir='auto';b.append(el)
    });
    fit();
  }
  function renderEditor(){
    change('edit');show('use',!!record);
    const d=local(draft);
    label($('chooseDate'),t('chooseDate')+' · '+d.slice(0,10));
    label($('chooseTime'),t('chooseTime')+' · '+d.slice(11)+' '+zoneName(draft.zone));
    text('siteName',new URL(draft.url).host);label($('chooseSite'),t('chooseSite')+' · '+new URL(draft.url).host);
    text('hint',!demo&&Date.now()>=draft.at?t('pastEdit'):t('hint'));
    engine.configure(draft);engine.edit(draft);footer(draft,true)
  }
  function edit(c,rec=null,sample=false){
    draft=clone(c);record=rec;ownerAtEdit=rec?me?.owner:null;demo=sample;baseline=TimeCore.encode(draft);renderEditor();
  }
  function modify(changes){
    draft=clone({...draft,...changes});
    if('at' in changes)demo=false;
    keepDraft();renderEditor()
  }
  async function copyToBrowser(url,status){
    try{
      await navigator.clipboard.writeText(url);
      status.textContent=t(ios?'pastedSafari':'pasteNow');status.hidden=false
    }catch{
      panel(t('copyLink'));
      const el=input('manualLink',t('manual'),'text',url);
      el.readOnly=true;el.onclick=()=>el.select();el.focus();el.select()
    }
  }
  async function transfer(){
    if(record||ownerAtEdit||!draft)return;
    keepDraft();
    const url=location.origin+await ClockBridge.issue(draft,api);
    // The clipboard must be called directly from a fresh user gesture on iOS.
    panel(t(transferTitle));
    const status=note(t(ios?'pasteSafari':'pasteDraft'));status.setAttribute('role','status');
    note(t('oneTime'));
    fields.append(button('primary',t('copyDraft'),()=>copyToBrowser(url,status),'link'))
  }
  function signToSave(asCopy,exit,publish,here=false){
    const existing=!!record||!!ownerAtEdit;
    keepDraft();
    if(!existing&&inApp&&!here){
      panel(t('safari'));note(t('inApp'));
      primary('transfer',transfer,'link');
      fields.append(button('bare',t('useHere'),()=>signToSave(asCopy,exit,publish,true)));
      return
    }
    panel(t('first'));
    summary();
    note(t(existing?'firstAgain':'enrollNote'));
    if(!existing)note(t(localHost?'firstPrivate':'firstPublic'));
    if(publish===false)note(t('pauseNote'));
    const resume=flow=>async()=>{
      try{await authenticate(flow)}
      catch(e){
        if(e.code!=='ALREADY_SIGNED_IN'){
          if(!existing&&!$('retryTransfer')){
            const move=button('bare',t(transferTitle),()=>run(transfer),'link');
            move.id='retryTransfer';fields.append(move)
          }
          throw e
        }
        await refreshMe();
        if(me&&!existing){panel(t('first'));summary();note(me.name);note(t(localHost?'firstPrivate':'firstPublic'));primary('save',()=>commit(asCopy,exit,publish),'check');return}
        throw requestError('WRONG_OWNER')
      }
      if(!me)throw requestError('AUTH_REQUIRED');
      await commit(asCopy,exit,publish)
    };
    primary(existing?'continueSave':'enroll',resume(existing?'login':'register'),'key');
    if(!existing)fields.append(button('bare',t('returning'),()=>run(resume('login'))))
  }
  function save(asCopy=false,exit=false,publish){
    if(processing)return;
    if(!me){signToSave(asCopy,exit,publish);return}
    if(!record||asCopy){
      panel(t('first'));summary();note(t(localHost?'firstPrivate':'firstPublic'));
      primary('save',()=>commit(asCopy,exit,publish),'check');return
    }
    run(()=>commit(asCopy,exit,publish))
  }
  function saveError(e,asCopy=false,exit=false,publish){
    if(e.code==='AUTH_REQUIRED'){me=null;signToSave(asCopy,exit,publish);return}
    if(e.code==='WRONG_OWNER'){me=null;signToSave(asCopy,exit,publish);err(e);return}
    panel(t('save'));note(sign(e));
    if(e.code==='CONFLICT')action('saveCopy','duplicate',()=>save(true));
    else action('retry','replay',()=>save(asCopy,exit,publish))
  }
  async function commit(asCopy,exit,publish){
    if(ownerAtEdit&&ownerAtEdit!==me?.owner){saveError(requestError('WRONG_OWNER'),asCopy,exit,publish);return}
    if(!ownerAtEdit)ownerAtEdit=me.owner;
    const updating=record&&!asCopy;
    try{
      const data=await api(updating?'clocks/'+record.id:'clocks',updating?'PUT':'POST',{
        owner:me.owner,config:draft,revision:updating?record.revision:undefined,
        published:publish??(updating?record.published:true)
      });
      const clock=data.clock;clearDraft();
      history.replaceState(null,'','/create?edit='+clock.id);
      edit(clock.config,clock);
      if(exit){home();return}
      if(publish===false){toast(t('paused'));return}
      if(!updating||publish===true||forceShare){share(asCopy?t('copiedClock'):t('saved'))}
      else toast(t('saved'))
    }catch(e){saveError(e,asCopy,exit,publish)}
    finally{forceShare=false}
  }
  let forceShare=false;
  function leave(){
    if(!dirty()){home();return}
    panel(t('discard'),t('save'),()=>save(false,true));
    action('skip','back',home)
  }
  bind('save',()=>save());bind('backList',leave);
  bind('chooseDate',()=>editField('date'));
  bind('chooseTime',()=>editField('time'));
  bind('chooseSite',()=>editField('target'));
  function changeLang(){
    lang=lang==='ja'?'en':'ja';try{localStorage.setItem(langKey,lang)}catch{}
    translate()
  }
  bind('language',()=>{changeLang();run(dashboard)});
  bind('create',()=>go('/create'));bind('account',account);
  bind('more',more);
  bind('try',()=>play(draft,'preview'));bind('use',()=>share());
  const sheet=$('sheet'),fields=$('fields');
  let accept=null;
  function panel(title,submit='',fn=null,back=null){
    show('toast',false);show('error',false);show('previous',!!back);bind('previous',back);
    text('title',title);text('apply',submit);show('apply',!!submit);$('apply').classList.remove('danger');
    accept=fn;fields.replaceChildren();
    if(!sheet.open)sheet.showModal();
    sheet.scrollTop=0;
    queueMicrotask(()=>{
      if(!sheet.open||processing)return;
      const first=fields.querySelector('input:not([readonly]),select')||
        (submit?(submit===t('delete')?$('dismiss'):$('apply')):fields.querySelector('button'))||$('dismiss');
      first.focus({preventScroll:true});
      if(first.tagName==='INPUT'&&['text','url'].includes(first.type))first.select();
    })
  }
  function err(e){
    if(e?.targetId)$(e.targetId)?.focus();
    text('error',sign(e));show('error',true)
  }
  $('panel').onsubmit=e=>{e.preventDefault();try{accept?.()}catch(x){err(x)}};
  bind('dismiss',()=>sheet.close());
  sheet.addEventListener('click',ev=>{
    if(processing||ev.target!==sheet)return;
    const r=sheet.getBoundingClientRect();
    if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)sheet.close()
  });
  function action(k,sym,fn,cls=''){
    const a=button('action '+cls,t(k),fn,sym);a.append(icon('chevron'));fields.append(a);return a
  }
  function note(s){const n=node('p','note',s);fields.append(n);return n}
  function input(id,name,type,value,group=fields){
    const l=node('label'),el=node('input');
    el.type=type;el.id=id;el.value=value;el.autocomplete='off';el.spellcheck=false;
    if(type==='url'){el.inputMode='url';el.placeholder='https://example.com';el.autocapitalize='none'}
    if(type==='text')el.dir='auto';
    if(type==='date'){el.min='2000-01-01';el.max='2099-12-31'}
    if(type==='time')el.step='1';
    if(name)l.append(node('span','',name));else el.setAttribute('aria-label',$('title').textContent);
    l.append(el);group.append(l);el.setAttribute('aria-describedby','error');return el
  }
  function select(id,name,value,entries){
    const l=node('label'),el=node('select');el.id=id;
    for(const [key,txt] of entries)el.add(new Option(txt,key));
    el.value=value;l.append(node('span','',name),el);fields.append(l);return el
  }
  function validated(id,fn){
    const el=$(id);
    try{return fn(el.value)}
    catch(e){throw {code:e.code,targetId:id}}
  }
  function getURL(){
    return validated('address',val=>{
      const s=val.trim();
      const domain=/^[^\s/?#:@]+\.[^\s/?#:@]+(?::\d+)?(?:[/?#]|$)/u;
      return TimeCore.url(domain.test(s)?'https://'+s:s);
    })
  }
  function zonePicker(chosen){
    const zones=new Set([chosen,'Asia/Tokyo',zoneDefault,'UTC','America/Los_Angeles','America/New_York','Europe/London','Europe/Paris','Asia/Singapore','Australia/Sydney',...(Intl.supportedValuesOf?.('timeZone')||[])]);
    return select('zone',t('zone'),chosen,[...zones].map(z=>[z,z==='Asia/Tokyo'?(lang==='ja'?'東京 (JST)':'Tokyo (JST)'):z.replaceAll('_',' ')]))
  }
  function dateFields(c,part){
    const group=node('div',part?'solo':'fieldGroup');fields.append(group);
    const val=local(c);
    if(part!=='time')input('day',part?'':t('date'),'date',val.slice(0,10),group);
    if(part!=='date')input('hour',part?'':t('time'),'time',val.slice(11),group);
    if(part!=='date'){
      zonePicker(c.zone);
      if(part==='time'){
        const quick=button('under',t('now'),()=>{
          const v=TimeCore.localAt(Math.ceil(Date.now()/1000)*1000+60000,$('zone').value);
          if(!$('day')){const day=input('day',t('date'),'date',v.slice(0,10),group);day.parentElement.hidden=true}
          $('day').parentElement.hidden=v.slice(0,10)===val.slice(0,10);
          $('day').value=v.slice(0,10);$('hour').value=v.slice(11);show('error',false)
        });
        fields.append(quick)
      }
      note(t('whenNote'))
    }
  }
  function readWhen(c){
    const day=$('day'),hour=$('hour'),v=local(c);
    for(const el of [day,hour])if(el&&(!el.value||!el.validity.valid))throw {code:'TIME_INVALID',targetId:el.id};
    const zone=$('zone')?.value||c.zone;
    return {at:TimeCore.toEpoch((day?.value||v.slice(0,10))+'T'+(hour?.value||v.slice(11)),zone),zone}
  }

  function editField(k){
    const d=draft;
    panel(t(k),t('apply'),()=>{
      switch(k){
        case 'date':case 'time':modify(readWhen(d));break;
        case 'target':modify({url:getURL()});break;
        case 'message':modify({message:validated('value',TimeCore.message)});break;
        default:{
          const links=d.links.slice();
          links[k==='left'?0:1]={label:validated('value',TimeCore.label),url:getURL()};
          modify({links})
        }
      }
    });
    if(k==='date'||k==='time')dateFields(d,k);
    else if(k==='target'){input('address','','url',d.url);note(t('public'))}
    else if(k==='message'){input('value','','text',d.message).maxLength=160}
    else{
      const link=d.links[k==='left'?0:1];
      input('value',t('name'),'text',link.label).maxLength=64;
      input('address','URL','url',link.url);note(t('footerNote'));
    }
    const field=$('value');
    if(field){
      const target=k==='message'?$('caption').querySelector('button span'):$('filmLinks').querySelectorAll('button span')[k==='left'?0:1];
      const saved=target.textContent;
      field.addEventListener('input',()=>{
        target.textContent=field.value.trim()||(k==='message'?t('blank'):saved);
        fit()
      });
      sheet.addEventListener('close',()=>{
        if(target.isConnected){target.textContent=saved;fit()}
      },{once:true})
    }
  }
  function options(){
    panel(t('options'),t('apply'),()=>modify({effect:$('effect').value,duration:Number($('duration').value)}),more);
    select('effect',t('effect'),draft.effect,[['particles',t('particles')],['minimal',t('minimal')]]);
    select('duration',t('duration'),draft.duration,[0,15,30,60,120].map(s=>[s,s?s+t('secs'):t('forever')]));
    note(t('late'))
  }
  function more(){
    panel(t('more'));
    action('options','tune',options);
    action('live','expand',()=>play(draft,'live'));
    if(record){
      action('copyClock','duplicate',()=>save(true));
      action(record.published?'pause':'resume',record.published?'pause':'play',()=>visibility(!record.published));
    }
    if(!record&&!ownerAtEdit)action('transfer','link',()=>run(transfer));
    action('help','question',help);
    if(record)action('delete','trash',()=>{
      panel(t('askDelete'),t('delete'),()=>run(async()=>{
        await api('clocks/'+record.id,'DELETE',{owner:ownerAtEdit,revision:record.revision});
        home()
      }),more);$('apply').classList.add('danger');summary()
    },'danger')
  }
  function visibility(enabled){
    panel(t(enabled?'resume':'pauseAsk'),'',null,more);
    summary();note(t(enabled?(localHost?'firstPrivate':'firstPublic'):'pauseNote'));
    if(dirty())note(t('pending'));
    primary(enabled?'resume':'pause',()=>commit(false,false,enabled),enabled?'play':'pause')
  }
  function help(){
    panel(t('help'),'',null,more);
    for(const [sym,key] of [['pencil','guide2'],['play','guide3'],['key','enrollNote']]){
      const p=node('p','guide');p.append(icon(sym),node('span','',t(key)));fields.append(p)
    }
    action('seeDemo','play',()=>play(builtin,'preview'));
    fields.append(button('action',lang==='ja'?'English':'日本語',()=>{changeLang();renderEditor()},'mark'))
  }
  function summary(){
    const p=node('p','summary',draft.message||new URL(draft.url).host);
    p.append(node('small','',pretty(draft)),node('small','',new URL(draft.url).host));
    fields.append(p)
  }
  function share(title){
    if(!record)return;
    panel(title||t('shareTitle'));
    summary();
    if(dirty()){
      note(t('pending'));primary('saveAndShare',async()=>{forceShare=true;await commit(false,false)},'check');return
    }
    if(!record.published){action('resume','play',()=>visibility(true));return}
    const url=location.origin+'/c/'+record.id;
    const line=node('div','url');line.append(icon('link'),node('span','',url));fields.append(line);
    if(localHost)note(t('private'));
    primary(localHost?'copyPrivate':'copyLink',async()=>{
      try{await navigator.clipboard.writeText(url);sheet.close();toast(t('copied'))}
      catch{
        if(!sheet.open)return;
        let field=$('permalink');
        if(!field){field=input('permalink',t('manual'),'text',url);field.readOnly=true}
        setTimeout(()=>{field.focus();field.select()},0)
      }
    },'link');
    action('live','expand',()=>window.open(url,'_blank','noopener,noreferrer'));
    action('goList','back',home)
  }
  function stop(){
    clearTimeout(timer);cancelAnimationFrame(raf);clearTimeout(quietTimer)
  }
  function controls(){
    if(screen!=='play'||playKind==='shared')return;
    $('workspace').classList.remove('quiet');clearTimeout(quietTimer);
    quietTimer=setTimeout(()=>$('workspace').classList.add('quiet'),2300)
  }
  function play(c,kind){
    change('play');playKind=kind;playCfg=c;
    engine.configure(c);footer(c,false);
    lastPhase='';lastSecond=null;
    const shared=kind==='shared',testing=kind==='preview'||kind==='demo';
    show('playBar',!shared);
    show('expand',!!document.fullscreenEnabled);
    show('transport',testing);show('after',c.duration>0);
    text('stop',kind==='demo'?t('list'):t('closePlay'));
    if(kind==='demo')$('workspace').classList.add('quiet');
    else if(!shared)controls();
    seek(testing?c.at-35000:null)
  }
  function seek(ms){
    started=performance.now();virtual=ms;lastPhase='';lastSecond=null;
    tick()
  }
  function tick(){
    clearTimeout(timer);cancelAnimationFrame(raf);
    if(screen!=='play'||document.hidden||!playCfg)return;
    const c=playCfg,ms=virtual==null?Date.now()+nowDelta:Math.round(virtual+performance.now()-started);
    const phase=TimeCore.phase(c,ms),sec=Math.floor(ms/1000),live=phase==='live';
    const t0=(ms-c.at)/1000+35,clamp=n=>Math.max(0,Math.min(1,n));
    const animated=!motion.matches&&c.effect==='particles';
    engine.draw(ms,!motion.matches);
    const fade=animated&&t0>=0&&t0<36;
    $('caption').style.opacity=fade?String(clamp((t0-.18)/.45)*(1-clamp((t0-30.76)/.87)+clamp((t0-35)/.8))):'1';
    const alpha=fade?1-clamp((t0-33.76)/.52)+clamp((t0-34.8)/.68):1;
    $('filmLinks').style.opacity=String(alpha);
    $('filmLinks').style.color=fade&&t0<.24?'white':'black';$('filmLinks').inert=alpha<.2;
    if(sec!==lastSecond){
      lastSecond=sec;$('srtime').dateTime=new Date(ms).toISOString();
      text('srtime',TimeCore.localAt(ms,c.zone).replace('T',' ')+' '+c.zone)
    }
    if(phase!==lastPhase){
      lastPhase=phase;
      show('qrTap',live);show('late',phase==='after');
      const dest=t('open')+' · '+new URL(c.url).host;
      for(const id of ['qrTap','late']){
        if($(id).hidden)$(id).removeAttribute('href');else{$(id).href=c.url;label($(id),dest)}
      }
      text('late',dest);text('announce',live?t('ready'):phase==='after'?t('ended'):'')
    }
    const edge=phase==='waiting'?c.at-ms:live&&c.duration?c.at+c.duration*1000-ms:Infinity;
    if(animated&&(!live||t0<36)&&(t0>-.1&&t0<36||ms%1000>358||ms%1000<210))raf=requestAnimationFrame(tick);
    else timer=setTimeout(()=>{raf=requestAnimationFrame(tick)},Math.max(1,Math.min(edge,animated&&!live?48:1000-ms%1000)))
  }
  function endPlay(){
    if(screen!=='play'||playKind==='shared')return;
    if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
    if(playKind==='demo'){
      home()
    }else renderEditor()
  }
  bind('stop',endPlay);
  bind('expand',async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
      $('expand').blur();controls()
    }catch{show('expand',false)}
  });
  bind('replay',()=>seek(playCfg.at-35000));
  bind('last',()=>seek(playCfg.at-5000));
  bind('instant',()=>seek(playCfg.at));
  bind('after',()=>seek(playCfg.at+playCfg.duration*1000));
  document.addEventListener('fullscreenchange',()=>{label($('expand'),t(document.fullscreenElement?'shrink':'expand'));resize()});
  for(const e of ['pointerdown','pointermove','focusin','keydown'])document.addEventListener(e,controls);
  function resize(){
    if(screen==='edit'){engine.edit(draft);fit()}
    if(screen==='play'){tick();fit()}
  }
  let syncTimer,fetching=false,seenRevision=0,seenURL='';
  const watchId=/^\/c\/([0-9a-f]{32})$/.exec(currentPath)?.[1];
  async function sync(){
    if(!watchId||fetching||document.hidden)return;
    clearTimeout(syncTimer);fetching=true;
    let delay=15000;
    try{
      const start=performance.now();
      const {config,now,revision}=await api('public/'+watchId);
      nowDelta=now+Math.floor((performance.now()-start)/2)-Date.now();
      // A pre-reveal QR can only point at the server's time-gated link.
      // After release, encode the HTTPS destination directly for a phone scanning a local display.
      const url=(localHost&&config.url)||location.origin+'/go/'+watchId;
      const view={...config,url};
      if(revision!==seenRevision||seenURL!==url||screen!=='play'){
        seenRevision=revision;seenURL=url;play(view,'shared')
      }else tick();
      const left=config.at-Date.now()-nowDelta;
      if(!config.url)delay=Math.max(40,Math.min(left,left>42000?30000:left>5000?5000:left));
    }catch(e){
      if(e.code==='NOT_FOUND'||screen!=='play'){
        broken(e);seenRevision=0;
        if(e.code==='NOT_FOUND'){delay=0;engine.clear();$('filmLinks').replaceChildren();text('caption','')}
      }
      if(delay)delay=3000
    }finally{
      fetching=false;if(delay&&!document.hidden)syncTimer=setTimeout(sync,delay)
    }
  }
  async function start(){
    if(watchId){await sync();return}
    const hash=location.hash;
    if(currentPath==='/'&&(/^#(clock|time)=/.test(hash)||hash==='#2027')){
      try{if(hash==='#2027')play(builtin,'demo');else play(TimeCore.decode(hash.replace(/^#clock=/,'#time=')),'shared')}
      catch{broken(requestError('NOT_FOUND'))}
      return
    }
    const needsOwner=currentPath==='/admin'||new URLSearchParams(location.search).has('edit');
    if(needsOwner){
      try{await refreshMe();await loadPrivate()}catch(e){broken(e)}
    }else{
      const example=hash==='#edit';
      const suggested=Math.ceil((Date.now()+240000)/60000)*60000+35000;
      let recovered=null;
      if(currentPath==='/create'&&new URLSearchParams(location.search).has('handoff')&&!hash.startsWith('#resume=')){
        history.replaceState(null,'','/create');broken(requestError('missingDraft'));text('retry',t('create'));return
      }
      if(currentPath==='/create'&&hash.startsWith('#resume=')){
        history.replaceState(null,'','/create');
        try{recovered=await ClockBridge.take(hash,api)}
        catch(e){
          // Retrying the original link can still succeed if the first request never arrived.
          const localCopy=savedDraft();
          if(localCopy){edit(localCopy);baseline='';panel(t('restored'));note(sign(e));return}
          broken(e);
          if(e.code==='transferInvalid')text('retry',t('create'));
          else bind('retry',()=>location.assign('/create?handoff=1'+hash));
          return
        }
      }else if(!hash)recovered=savedDraft();
      edit(recovered||(example?builtin:{...builtin,at:suggested,zone:lang==='ja'?'Asia/Tokyo':zoneDefault}),null,example);
      if(recovered){baseline='';keepDraft();toast(t('restored'))}
      try{await refreshMe();if(me&&!ownerAtEdit)ownerAtEdit=me.owner}catch{/* editing and rehearsal are available without sign-in */}
    }
  }
  document.addEventListener('keydown',e=>{
    if(processing||e.key!=='Escape'||sheet.open||document.fullscreenElement)return;
    if(screen==='play')endPlay();else if(screen==='edit')leave()
  });
  window.addEventListener('pageshow',evt=>{
    if(evt.persisted&&(screen==='home'||record||screen==='gate'))location.reload()
  });
  sheet.addEventListener('cancel',e=>{if(processing)e.preventDefault()});
  window.addEventListener('beforeunload',e=>{if(dirty()){e.preventDefault();e.returnValue=true}});
  window.addEventListener('resize',resize);
  window.addEventListener('pageshow',resize);
  document.addEventListener('visibilitychange',()=>{
    if(watchId&&!document.hidden)sync();
    if(document.hidden)clearTimeout(syncTimer);
    tick()
  });
  motion.addEventListener?.('change',tick);
  if(window.ResizeObserver)new ResizeObserver(resize).observe($('art'));
  translate();start();document.fonts?.ready.then(fit)
})();
