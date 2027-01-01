(() => {
  'use strict';
  function appleMobile(nav){
    return /iPhone|iPad|iPod/.test(nav.userAgent)||(/Macintosh/.test(nav.userAgent)&&nav.maxTouchPoints>1)
  }
  function embedded(nav){
    // A hint only. Apps may explicitly support passkeys for their associated domains.
    return appleMobile(nav)&&!nav.standalone&&/AppleWebKit/.test(nav.userAgent)&&!/Safari\//.test(nav.userAgent)
  }
  function authError(error,flow){
    const name=error?.cause?.name||error?.name;
    if(name==='InvalidStateError'||error?.code==='ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED')return 'PASSKEY_EXISTS';
    if(['NotSupportedError','SecurityError','TypeError'].includes(name)||
      ['ERROR_INVALID_RP_ID','ERROR_INVALID_DOMAIN','ERROR_BROWSER_NO_SUPPORT'].includes(error?.code))return 'passBrowser';
    return flow==='login'?'loginStopped':'enrollStopped'
  }
  const b64=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  const bytes=str=>Uint8Array.from(atob(str.replaceAll('-','+').replaceAll('_','/')),ch=>ch.charCodeAt(0));
  const invalid=()=>Object.assign(new Error('transferInvalid'),{code:'transferInvalid'});
  async function issue(config,api){
    const data=new TextEncoder().encode(TimeCore.encode(config));
    const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt','decrypt']);
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,data);
    const sealed=b64([...iv,...new Uint8Array(cipher)]);
    const secret=b64(new Uint8Array(await crypto.subtle.exportKey('raw',key)));
    const {id}=await api('transfer/new','POST',{sealed});
    if(!/^[a-f0-9]{32}$/.test(id))throw invalid();
    // Changing the query forces a page load even if /create is already open.
    // The query is constant. Both the claim and its key stay in the fragment.
    return '/create?handoff=1#resume='+id+'.'+secret
  }
  async function take(hash,api){
    const match=/^#resume=([a-f0-9]{32})\.([\w-]{43})$/.exec(hash);
    if(!match)throw invalid();
    const [,id,secret]=match;
    if(b64(bytes(secret))!==secret)throw invalid();
    const key=await crypto.subtle.importKey('raw',bytes(secret),'AES-GCM',false,['decrypt']);
    const {sealed}=await api('transfer/take','POST',{id}).catch(e=>{
      if(e.code==='NOT_FOUND')throw invalid();
      throw e
    });
    try{
      const payload=bytes(sealed);
      const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:payload.slice(0,12)},key,payload.slice(12));
      const config=TimeCore.decode(new TextDecoder('utf-8',{fatal:true}).decode(plain));
      if(!config.links)throw invalid();
      return config
    }catch{throw invalid()}
  }
  globalThis.ClockBridge=Object.freeze({appleMobile,embedded,authError,issue,take});
})();
