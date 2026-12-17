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
    'M2 12h20M12 2C6 7 6 17 12 22C18 17 18 7 12 2',
    'M12 6v6l4 2M2 4l3-3m14 0 3 3M6 20l-2 3m14-3 2 3',
    'M10 1h4m-2 0v4m8 0-2 2m-6 7 4-5',
    'M12 2v10l5 4'
  ];
  tabs.forEach((tab,i) => {
    tab.insertAdjacentHTML('afterbegin','<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="'+(i===2?14:12)+'" r="'+(i===2?8:10)+'"/><path d="'+symbols[i]+'"/></svg>');
    tab.onclick = () => {
      for (const item of tabs) {
        item.setAttribute('aria-pressed',String(item===tab));
        get(item.dataset.page).hidden = item!==tab;
      }
    };
  });

  const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const zones = new Set([local,'Asia/Manila','Europe/London','America/New_York','Asia/Tokyo']);
  const cityName = zone => zone.split('/').pop().replaceAll('_',' ');
  const picker = get('zone');
  picker.add(new Option('Choose…',''));
  const available = Intl.supportedValuesOf?.('timeZone') || ['Europe/Paris','Asia/Singapore','Australia/Sydney'];
  for (const zone of [...available].sort((a,b)=>cityName(a).localeCompare(cityName(b)))) {
    picker.add(new Option(cityName(zone),zone));
  }
  let clocks = [];
  function cities() {
    get('cities').replaceChildren();
    clocks = Array.from(zones, zone => {
      const row = document.createElement('div');
      row.className = 'city';
      row.textContent = cityName(zone);
      const time = document.createElement('time');
      row.append(time);
      if (zone!==local) {
        const remove = document.createElement('button');
        remove.textContent = '−';
        remove.ariaLabel = 'Remove '+cityName(zone);
        remove.onclick = () => { zones.delete(zone); cities(); };
        row.append(remove);
      }
      get('cities').append(row);
      const format = new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',second:'2-digit'});
      time.textContent = format.format();
      return () => {time.textContent = format.format();};
    });
  }
  picker.onchange = () => {
    if (picker.value) zones.add(picker.value);
    picker.selectedIndex = 0;
    cities();
  };
  cities();

  const pad = n => String(n).padStart(2,'0');
  function duration(ms, precise=false) {
    const s = Math.floor(ms/1000);
    const hours = Math.floor(s/3600);
    return (hours ? pad(hours)+':' : '')+pad(Math.floor(s/60)%60)+':'+pad(s%60)+(precise ? '.'+pad(Math.floor(ms/10)%100) : '');
  }
  let watchFrame, started=null, saved=0, lastLap=0;
  function elapsed() { return saved + (started===null ? 0 : performance.now()-started); }
  function showWatch() {
    cancelAnimationFrame(watchFrame);
    get('elapsed').textContent = duration(elapsed(),true);
    if (started!==null && !get('clock').hidden && !get('stopwatch').hidden) watchFrame = requestAnimationFrame(showWatch);
  }
  get('runWatch').onclick = () => {
    const run = started===null;
    saved = elapsed();
    started = run ? performance.now() : null;
    get('runWatch').textContent = run ? 'Stop' : 'Start';
    get('runWatch').classList.toggle('running',run);
    get('lap').textContent = run ? 'Lap' : 'Reset';
    showWatch();
  };
  new MutationObserver(showWatch).observe(get('clock'),{attributes:true,subtree:true,attributeFilter:['hidden']});
  get('lap').onclick = () => {
    if (started===null) {
      lastLap = saved = 0;
      get('laps').replaceChildren();
      showWatch();
      return;
    }
    const now = elapsed();
    const row = document.createElement('div');
    row.innerHTML = 'Lap '+(get('laps').childElementCount+1)+'<span>'+duration(now-lastLap,true)+'</span>';
    lastLap = now;
    get('laps').prepend(row);
  };

  let audio, ringing, alarm=null, deadline=null, paused=0;
  function prepareSound() {
    if (!window.AudioContext) return;
    audio ??= new AudioContext();
    audio.resume().catch(()=>{});
  }
  function ring(label) {
    const dialog = get('ring');
    dialog.querySelector('h2').textContent = label;
    if (dialog.open) return;
    dialog.showModal();
    function chime() {
      if (!audio) return;
      const tone = audio.createOscillator(), gain = audio.createGain();
      tone.frequency.value = 880;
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
  get('wake').value = '07:00';
  function updateAlarm() {
    get('wake').disabled = !!alarm;
    get('arm').textContent = alarm ? 'Cancel Alarm' : 'Set Alarm';
    get('alarmState').textContent = alarm ? alarm.toLocaleString() : '';
  }
  get('arm').onclick = () => {
    if (alarm) alarm=null;
    else {
      if (!get('wake').value) return;
      prepareSound();
      const [h,m] = get('wake').value.split(':').map(Number);
      alarm = new Date();
      alarm.setHours(h,m,0,0);
      if (+alarm<=Date.now()) alarm.setDate(alarm.getDate()+1);
    }
    updateAlarm();
  };
  const inputs = [...get('duration').querySelectorAll('input')];
  inputs.forEach((field,i)=>{
    field.inputMode = 'numeric';
    field.maxLength = 2;
    field.oninput = () => {field.value = field.value.replace(/\D/g,'').slice(0,2);};
    field.onblur = () => {field.value = Math.min(i?59:99,Number(field.value));};
  });
  function timerView() {
    get('duration').hidden = !!(deadline || paused);
    get('remaining').hidden = !get('duration').hidden;
    get('runTimer').textContent = deadline ? 'Pause' : paused ? 'Resume' : 'Start';
    get('runTimer').classList.toggle('running',!!deadline);
    get('remaining').textContent = duration(Math.ceil((deadline ? deadline-Date.now() : paused)/1000)*1000);
  }
  get('cancelTimer').onclick = () => {deadline=null; paused=0; timerView();};
  get('runTimer').onclick = () => {
    if (deadline) {
      paused = Math.max(0,deadline-Date.now());
      deadline = null;
    } else {
      const [h,m,s] = inputs.map(field=>Number(field.value));
      const ms = paused || (3600*h+60*m+s)*1000;
      if (!ms) return;
      prepareSound();
      deadline = Date.now()+ms;
      paused=0;
    }
    timerView();
  };

  function tick() {
    const now = new Date();
    const seconds = now.getSeconds(), minutes = now.getMinutes()+seconds/60;
    get('statusTime').textContent = (now.getHours()%12||12)+':'+pad(now.getMinutes());
    for(const [id,angle] of [['hours',30*(now.getHours()+minutes/60)],['minutes',6*minutes],['seconds',6*seconds]]) {
      get(id).setAttribute('transform','rotate('+angle+')');
    }
    clocks.forEach(refresh=>refresh());
    if (alarm && alarm<=now) {alarm=null; updateAlarm(); ring('Alarm');}
    if (deadline && deadline<=now) {deadline=null; timerView(); ring('Timer');}
    if (deadline) timerView();
  }
  tick();
  setInterval(tick,500);
  document.addEventListener('visibilitychange',tick);
}
