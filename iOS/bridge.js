(() => {
 const native = (command,value=null) => window.webkit.messageHandlers.stage.postMessage({command,value});
 const clip = !!window.stageClip;
 const env = {appClip:clip,browser:!clip,available:true,caps:{volumeButtons:true}};
 const handlers = new Map(), actions = new Map(), pending = new Map();
 function on(key,fn) {
   if (!handlers.has(key)) handlers.set(key,new Set());
   handlers.get(key).add(fn);
   return () => handlers.get(key).delete(fn);
 }
 function emit(key,...args) {handlers.get(key)?.forEach(fn=>fn(...args))}
 const link = {
   peers:new Map(), connected:false,logs:[],on,
   onSync:fn=>on('connect',fn),
   onMessage:(name,fn)=>on('msg:'+name,fn),
   answer:(name,fn)=>actions.set(name,fn),
   async send(name,value) {
     if (!link.connected) return false;
     native('packet',{name,value});return true;
   },
   request(name,value,{timeout=2000}={}) {
     return new Promise((resolve,reject)=>{
       const id=crypto.randomUUID();
       pending.set(id,resolve);
       native('packet',{name,value,id});
       setTimeout(()=>{if(pending.delete(id)) reject(Error('Timeout'))},timeout);
     });
   }
 };
 window.stageEvent=async (event,data)=>{
   if(event==='connected'){
     if(data===link.connected)return;
     link.connected=data;
     if(data)link.peers.set('other','Stage');else link.peers.clear();
     emit(data?'connect':'disconnect',{id:'other'});
   } else if(event==='packet'){
     const {name,value,id,reply}=data;
     if(reply){pending.get(reply)?.(value);pending.delete(reply)}
     else if(id&&actions.has(name))native('packet',{reply:id,value:await actions.get(name)(value,'other')});
     else if(typeof name==='string')emit('msg:'+name,value,'other');
   } else emit(event,data);
 };
 const noop=async()=>{};
 const watch=async fn=>({stop:on('volume',fn)});
 const haptic=()=>native('tap');
 window.AuraKit={ready:async()=>env,isAppClip:clip,isBrowser:!clip,link:()=>link,
   keepScreenAwake:noop,device:async()=>null,share:async data=>native('share',data.text),
   haptics:{tap:haptic,success:haptic,preset:haptic,buzz:async()=>native('buzz')},
   keyboard:{watch:noop,none:noop,restore:noop,hide:async()=>document.activeElement?.blur(),on, get visible(){return window.visualViewport?.height<innerHeight*0.8}},
   volumeButtons:{watch,onDown:fn=>watch(e=>{if(e.button==='down')fn(e)})},
   camera:{torch:async value=>{native('torch',value);return value},close:()=>native('torch',false)},
   systemGestures:{defer:noop,reset:noop},flic:{supported:false},ble:{state:noop}
 };
 window.prepareQuitPermission=window.installRemoteQuit=()=>{};
 window.visualViewport?.addEventListener('resize',()=>{if(AuraKit.keyboard.visible)emit('show')});
})();
