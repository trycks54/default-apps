'use strict';
{
  const get = id => document.getElementById(id);
  const face = get('openClock').querySelector('svg');
  const ticks = Array.from({length:60}, (_,i) =>
    '<path transform="rotate('+i*6+')" d="M0 -89V-'+(i%5 ? 78 : 60)+'" stroke="'+(i%5 ? '#777' : '#eee')+'"/>'
  );
  face.innerHTML = '<g transform="translate(100 100)" stroke-width="2.5" stroke-linecap="round">'+ticks.join('')+
    '<g fill="#eee" font-size="27" font-weight="600" text-anchor="middle">'+
    '<rect x="-25" y="-72" width="50" height="34" fill="#202020"/><text y="-45">12</text>'+
    '<text x="57" y="10">3</text><text y="63">6</text><text x="-57" y="10">9</text></g>'+
    '<path id="hours" d="M0 0V-43" stroke="white" stroke-width="7"/>'+
    '<path id="minutes" d="M0 0V-78" stroke="white" stroke-width="6"/>'+
    '<path id="seconds" d="M0 10V-84" stroke="#ff9500"/><circle r="4" stroke="#ff9500" fill="#222"/></g>';
  const tabs = document.querySelectorAll('#clock nav button');
  const symbols = [
    '<circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="5" ry="10"/><path d="M2 12h20M4 6q8 4 16 0M4 18q8-4 16 0"/>',
    '<circle cx="12" cy="13" r="9" fill="currentColor"/><path d="M3 4l3-2m12 0 3 2M6 20l-2 2m14-2 2 2"/><path stroke="#161616" d="M12 7v6H7"/>',
    '<circle cx="12" cy="13" r="10" fill="currentColor"/><path d="M12 1v3m8 2 2-2"/><path stroke="#161616" d="M12 6v7"/><circle cx="12" cy="13" r="1" fill="#161616" stroke="#161616"/>',
    '<path d="M12 5V2a10 10 0 1 1-8 4M7 7l5 6" stroke-width="2"/>'
  ];
  tabs.forEach((tab,i) => {
    tab.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">'+symbols[i]+'</svg>');
    tab.onclick = () => {
      for (const item of tabs) {
        item.setAttribute('aria-pressed',String(item===tab));
        get(item.dataset.page).hidden = item!==tab;
      }
    };
  });
  function editMode(id,render) {
    get(id).onclick = event => {
      const editing = event.target.textContent==='Edit';
      event.target.textContent = editing?'Done':'Edit';
      render(editing);
    };
  }
  function removeButton(row, name, remove) {
    const button=document.createElement('button');
    button.className='remove';
    button.ariaLabel='Remove '+name;
    button.textContent='⊖';
    button.onclick=remove;
    row.prepend(button);
  }
  const zones = new Set(['Cupertino','America/New_York']);
  const cityName = zone => zone.split('/').pop().replaceAll('_',' ');
  const picker = get('zone');
  const available = Intl.supportedValuesOf?.('timeZone') || ['America/New_York','Europe/London','Asia/Manila','Asia/Tokyo'];
  for(const zone of [...available,'Cupertino'].sort((a,b)=>cityName(a).localeCompare(cityName(b)))) picker.add(new Option(cityName(zone),zone));
  const pad = n => String(n).padStart(2,'0');
  function twelve(h,m) {
    return (h%12||12)+':'+pad(m)+'<span>'+(h>=12?'PM':'AM')+'</span>';
  }
  let clocks=[];
  function cities(editing=get('editCities').textContent==='Done') {
    get('cities').replaceChildren();
    clocks=Array.from(zones,zone=>{
      const row=document.createElement('div');
      row.className='clockRow';
      row.innerHTML='<div><small></small></div><time></time>';
      row.firstChild.append(cityName(zone));
      if(editing)removeButton(row,cityName(zone),()=>{zones.delete(zone);cities();});
      get('cities').append(row);
      const format=new Intl.DateTimeFormat('en-GB',{timeZone:zone==='Cupertino'?'America/Los_Angeles':zone,
        year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',hourCycle:'h23'});
      let previous;
      function refresh(){
        const now=new Date();
        const minute=Math.floor(+now/60000);
        if(previous===minute)return;
        previous=minute;
        const parts=Object.fromEntries(format.formatToParts(now).map(p=>[p.type,Number(p.value)]));
        const day=(Date.UTC(parts.year,parts.month-1,parts.day)-Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()))/86400000;
        const diff=day*1440+(parts.hour-now.getHours())*60+parts.minute-now.getMinutes();
        row.querySelector('small').textContent=(day<0?'Yesterday':day>0?'Tomorrow':'Today')+', '+(diff>0?'+':'')+diff/60+'HRS';
        row.querySelector('time').innerHTML=get('world24').checked
          ? pad(parts.hour)+':'+pad(parts.minute) : twelve(parts.hour,parts.minute);
      }
      refresh();
      return refresh;
    });
  }
  get('world24').onchange=()=>cities();
  editMode('editCities',cities);
  get('addCity').onclick=()=>get('citySheet').showModal();
  get('saveCity').onclick=()=>{if(picker.value)zones.add(picker.value);cities();};
  cities();

  const dial=get('analog').getContext('2d');
  function drawDial(ms){
    dial.setTransform(1,0,0,1,400,400);
    dial.clearRect(-400,-400,800,800);
    dial.textAlign='center';
    dial.font='36px system-ui';
    for(let i=0;i<300;i++){
      dial.fillStyle=i%5?'#777':'white';
      dial.fillRect(-1,-390,3,i%5?12:30);
      if(i%25===0){
        dial.save();
        dial.translate(0,-325);
        dial.rotate(-i*Math.PI/150);
        dial.fillText(i/5||60,0,12);
        dial.restore();
      }
      dial.rotate(Math.PI/150);
    }
    dial.fillText(duration(ms,true),0,170);
    dial.rotate(ms*Math.PI/30000);
    dial.fillStyle='#ff9500';
    dial.fillRect(-3,-388,6,432);
  }
  function changeFace(){
    get('analog').hidden=!get('analog').hidden;
    get('elapsed').hidden=!get('analog').hidden;
    get('dots').classList.toggle('other',get('elapsed').hidden);
    showWatch();
  }
  get('dots').onclick=changeFace;
  let startX;
  get('watchFace').onpointerdown=e=>{startX=e.clientX;};
  get('watchFace').onpointerup=e=>{if(Math.abs(e.clientX-startX)>40)changeFace();};
  function duration(ms, precise=false) {
    const s = Math.floor(ms/1000);
    const hours = Math.floor(s/3600);
    return (hours ? pad(hours)+':' : '')+pad(Math.floor(s/60)%60)+':'+pad(s%60)+(precise ? '.'+pad(Math.floor(ms/10)%100) : '');
  }
  let watchFrame, started=null, saved=0, lastLap=0;
  // Keep the delay on the real stopwatch even when displayed splits are adjusted.
  let splitTotal=0, forceIndex=0, stoppedTime=0;
  function forceSlots() {
    return [...get('watchNumbers').children].filter(input => input.value && input.validity.valid);
  }
  function lapTime(now, consume=false) {
    const real = now-lastLap;
    if (!get('watchForce').checked || now < Number(get('watchDelay').value)*1000) return real;
    const slot = forceSlots()[forceIndex];
    if (!slot) return real;
    if (consume) forceIndex++;
    return get('watchMode').value === 'total'
      ? Math.round(Number(slot.value)*100)*10
      : Math.floor(real/1000)*1000 + Number(slot.value)*10;
  }
  function elapsed() { return saved + (started===null ? 0 : performance.now()-started); }
  const timerTab = document.querySelector('#clock [data-page="timer"]');
  const peek = get('watchPeek');
  let peekTick;
  function refreshPeek() {
    const total = get('watchMode').value === 'total';
    const numbers = forceSlots().map(input => total ? input.value+'s' : input.value.padStart(2,'0'));
    const delay = Number(get('watchDelay').value) || 0;
    const left = Math.max(0, Math.ceil(delay - elapsed()/1000));
    const state = !get('watchForce').checked ? 'Force off' :
      !numbers.length ? 'No numbers set' : forceIndex >= numbers.length ? 'Sequence complete' :
      left ? left+'s until force' : 'Force ready';
    peek.querySelector('strong').textContent = state+' · '+delay+'s delay';
    peek.querySelector('div').textContent = numbers.join(' · ');
    peek.querySelector('small').textContent = (total ? 'Total Time' : 'Centiseconds') +
      (numbers[forceIndex] ? ' · Next '+numbers[forceIndex] : '');
  }
  function holdTab(tab, open, release=()=>{}) {
    let timer, held=false;
    function cancel() {
      clearTimeout(timer);
      release();
    }
    tab.onpointerdown = e => {
      if (!e.isPrimary || e.button !== 0) return;
      cancel();
      held = false;
      tab.setPointerCapture(e.pointerId);
      timer = setTimeout(() => {
        held = true;
        open();
      },450);
    };
    tab.onlostpointercapture = tab.onpointercancel = tab.onpointerup = cancel;
    tab.oncontextmenu = e => e.preventDefault();
    tab.addEventListener('click', e => {
      if (held && e.detail) e.stopImmediatePropagation();
      held = false;
    },true);
    window.addEventListener('blur',cancel);
    document.addEventListener('visibilitychange',cancel);
  }
  holdTab(timerTab, () => {
    refreshPeek();
    peek.hidden = false;
    peekTick = setInterval(refreshPeek,100);
  }, () => {
    clearInterval(peekTick);
    peek.hidden = true;
  });
  const presetPicker = get('presetPicker');
  holdTab(document.querySelector('#clock [data-page="world"]'), () => {
    presetPicker.dispatchEvent(new Event('showChoices'));
    presetPicker.showModal();
  });
  presetPicker.addEventListener('presetSelected', () => { forceIndex=0; });
  function showWatch() {
    cancelAnimationFrame(watchFrame);
    const now = elapsed();
    const display = started===null ? stoppedTime :
      lastLap >= saved ? splitTotal + (now-lastLap) : stoppedTime + (now-saved);
    if (!get("analog").hidden) drawDial(display);
    get('elapsed').textContent = duration(display,true);
    get('elapsed').classList.toggle('long', display>=3600000);
    if (started!==null && !get('clock').hidden && !get('stopwatch').hidden) watchFrame = requestAnimationFrame(showWatch);
  }
  get('runWatch').onclick = () => {
    const run = started===null;
    get("lap").disabled=false;
    saved = elapsed();
    if (!run) stoppedTime = splitTotal + lapTime(saved);
    started = run ? performance.now() : null;
    get('runWatch').textContent = run ? 'Stop' : 'Start';
    get('runWatch').classList.toggle('running',run);
    get('lap').textContent = run ? 'Lap' : 'Reset';
    showWatch();
  };
  new MutationObserver(showWatch).observe(get('clock'),{attributes:true,subtree:true,attributeFilter:['hidden']});
  get('lap').onclick = () => {
    if (started===null) {
      forceIndex = splitTotal = stoppedTime = lastLap = saved = 0;
      get("lap").textContent="Lap"; get("lap").disabled=true;
      get('laps').replaceChildren();
      showWatch();
      return;
    }
    const now = elapsed();
    const split = lapTime(now,true);
    splitTotal += split;
    const row = document.createElement('div');
    row.innerHTML = 'Lap '+(get('laps').childElementCount+1)+'<span>'+duration(split,true)+'</span>';
    lastLap = now;
    get('laps').prepend(row);
  };

  let audio, ringing, deadline=null, paused=0;
  function prepareSound() {
    if (!window.AudioContext) return;
    audio ??= new AudioContext();
    audio.resume().catch(()=>{});
  }
  function ring(label,frequency=880) {
    const dialog = get('ring');
    dialog.querySelector('h2').textContent = label;
    if (dialog.open) return;
    dialog.showModal();
    function chime() {
      if (!audio) return;
      const tone = audio.createOscillator(), gain = audio.createGain();
      tone.frequency.value = frequency;
      gain.gain.value = .16;
      gain.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.6);
      tone.connect(gain).connect(audio.destination);
      tone.start();
      tone.stop(audio.currentTime+.6);
    }
    chime();
    ringing = setInterval(chime,900);
  }
  get('ring').querySelector('button').onclick = () => get('ring').close();
  get('ring').onclose = () => clearInterval(ringing);
  const alarms=['07:30','08:00','09:30','10:00','10:30'].map(time=>({time,label:'Alarm'}));
  const sleep={time:'07:00',label:'Wake Up'};
  function schedule(item){
    prepareSound();
    const next=new Date();
    next.setHours(...item.time.split(':').map(Number),0,0);
    if(+next<=Date.now())next.setDate(next.getDate()+1);
    item.when=+next;
  }
  function alarmEditor(item){
    const wake=item===sleep;
    get('wake').value=item?.time||'07:00';
    get('alarmLabel').value=item?.label||'';
    get('removeAlarm').hidden=!item||(wake&&!item.when);
    get('removeAlarm').onclick=()=>{
      if(wake)sleep.when=null;
      else alarms.splice(alarms.indexOf(item),1);
      renderAlarms();
    };
    get('arm').onclick=e=>{
      if(!get('wake').value){e.preventDefault();return;}
      const target=item||{};
      target.time=get('wake').value;
      target.label=get('alarmLabel').value.trim()||'Alarm';
      if(!item)alarms.push(target);
      schedule(target);
      renderAlarms();
    };
    get('alarmSheet').showModal();
  }
  get('changeWake').onclick=()=>alarmEditor(sleep);
  get('addAlarm').onclick=()=>alarmEditor();
  function renderAlarms(editing=get('editAlarms').textContent==='Done'){
    get('sleep').classList.toggle('off',!sleep.when);
    get('wakeTime').innerHTML=sleep.when?'<time>'+twelve(...sleep.time.split(':').map(Number))+'</time>':'No Alarm';
    get('wakeDay').textContent=sleep.when?new Date(sleep.when).toLocaleDateString(): 'Tomorrow Morning';
    get('alarms').replaceChildren();
    alarms.sort((a,b)=>a.time.localeCompare(b.time));
    for(const item of alarms){
      const row=document.createElement('div');
      row.className='clockRow'+(item.when?'':' off');
      row.innerHTML='<button class="alarmInfo"><time>'+twelve(...item.time.split(':').map(Number))+'</time><small></small></button>';
      row.querySelector('small').textContent=item.label;
      row.firstChild.onclick=()=>alarmEditor(item);
      if(editing)removeButton(row,item.time,()=>{alarms.splice(alarms.indexOf(item),1);renderAlarms();});
      else {
        const toggle=document.createElement('button');
        toggle.className='switch';
        toggle.setAttribute('role','switch');
        toggle.setAttribute('aria-checked',String(!!item.when));
        toggle.ariaLabel=item.time+' '+item.label;
        toggle.onclick=()=>{if(item.when)item.when=null;else schedule(item);renderAlarms();};
        row.append(toggle);
      }
      get('alarms').append(row);
    }
  }
  editMode('editAlarms',renderAlarms);
  renderAlarms();

  const wheels=['hours','min','sec'].map((unit,index)=>{
    const wheel=document.createElement('div');
    wheel.className='wheel';
    wheel.tabIndex=0;
    wheel.setAttribute('role','spinbutton');
    wheel.ariaLabel=['Hours','Minutes','Seconds'][index];
    const max=index?59:23;
    wheel.setAttribute('aria-valuemin','0');
    wheel.setAttribute('aria-valuemax',max);
    get('duration').append(wheel);
    let value;
    function set(n){
      value=Math.max(0,Math.min(max,n));
      wheel.setAttribute('aria-valuenow',value);
      wheel.innerHTML='<b>'+unit+'</b>';
      for(let i=-4;i<=4;i++){
        if(value+i<0||value+i>max)continue;
        const digit=document.createElement('span');
        digit.textContent=value+i;
        digit.style.transform='translateY('+(i*33-i*i*i*.68)+'px) scaleY('+Math.cos(i*.38)+')';
        digit.style.opacity=[1,.39,.29,.18,.09][Math.abs(i)];
        wheel.append(digit);
      }
    }
    set(index===1?9:0);
    let drag;
    wheel.onpointerdown=e=>{
      drag={y:e.clientY,value};
      wheel.setPointerCapture(e.pointerId);
    };
    wheel.onpointermove=e=>{if(drag)set(drag.value+Math.round((drag.y-e.clientY)/30));};
    wheel.onpointerup=e=>{
      if(drag&&Math.abs(e.clientY-drag.y)<6)set(value+Math.round((e.clientY-wheel.getBoundingClientRect().top-105)/33));
      drag=null;
    };
    wheel.onpointercancel=()=>{drag=null;};
    wheel.onwheel=e=>{e.preventDefault();set(value+Math.sign(e.deltaY));};
    wheel.onkeydown=e=>{
      if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();set(value+(e.key==='ArrowUp'?1:-1));}
    };
    return {set,read:()=>value};
  });
  const recents=[540,7200,600];
  function renderTimers(editing=get('editTimers').textContent==='Done'){
    get('recents').replaceChildren();
    for(const seconds of recents){
      const row=document.createElement('div');
      row.className='clockRow';
      const parts=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60];
      const label=parts.map((n,i)=>n?n+[' hr',' min',' sec'][i]:'').filter(Boolean).join(' ');
      row.innerHTML='<div><strong>'+duration(seconds*1000).replace(/^0/,'')+'</strong><small>'+label+'</small></div>';
      if(editing)removeButton(row,label,()=>{recents.splice(recents.indexOf(seconds),1);renderTimers();});
      else{
        const play=document.createElement('button');
        play.className='play';
        play.ariaLabel='Start '+label;
        play.disabled=!!(paused||deadline);
        play.onclick=()=>{wheels.forEach((w,i)=>w.set(parts[i]));get('runTimer').click();get('timer').scrollTop=0;};
        row.append(play);
      }
      get('recents').append(row);
    }
  }
  editMode('editTimers',renderTimers);
  function countdown(){
    get('remaining').textContent=duration(Math.ceil(Math.max(0,deadline?deadline-Date.now():paused)/1000)*1000);
  }
  function timerView(){
    get('duration').hidden=!!(deadline||paused);
    get('remaining').hidden=!get('duration').hidden;
    get('cancelTimer').disabled=get('remaining').hidden;
    get('runTimer').ariaLabel=deadline?'Pause':paused?'Resume':'Start';
    get('runTimer').classList.toggle('running',!!deadline);
    countdown();
    renderTimers();
  }
  get('cancelTimer').onclick=()=>{deadline=null;paused=0;timerView();};
  get('runTimer').onclick=()=>{
    if(deadline){
      paused=Math.max(0,deadline-Date.now());
      deadline=null;
    }else{
      const [h,m,s]=wheels.map(w=>w.read());
      const seconds=3600*h+60*m+s;
      if(!seconds&&!paused)return;
      if(!paused){
        if(recents.includes(seconds))recents.splice(recents.indexOf(seconds),1);
        recents.unshift(seconds);
      }
      prepareSound();
      deadline=Date.now()+(paused||seconds*1000);
      paused=0;
    }
    timerView();
  };
  timerView();
  function tick() {
    const now = new Date();
    const seconds = now.getSeconds(), minutes = now.getMinutes()+seconds/60;
    get('statusTime').textContent = (now.getHours()%12||12)+':'+pad(now.getMinutes());
    get('appTime').textContent = get('appTime').dataset.hint || get('statusTime').textContent;
    for(const [id,angle] of [['hours',30*(now.getHours()+minutes/60)],['minutes',6*minutes],['seconds',6*seconds]]) {
      get(id).setAttribute('transform','rotate('+angle+')');
    }
    clocks.forEach(refresh=>refresh());
    for(const item of [sleep,...alarms]){
      if(item.when&&item.when<=now){item.when=null;renderAlarms();ring(item.label);}
    }
    if(deadline&&deadline<=now){
      deadline=null;
      timerView();
      ring(get('timerName').value||'Timer',[880,1320,520][get('sound').selectedIndex]);
    }
    if(deadline)countdown();
  }
  tick();
  setInterval(tick,500);
  document.addEventListener('visibilitychange',tick);
}
