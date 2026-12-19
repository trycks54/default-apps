'use strict';
{
  const number = document.querySelector('#number');
  const call = document.querySelector('#call');
  const erase = document.querySelector('#erase');
  const raw = text => text.replace(/[^0-9+*#]/g, '').replace(/(?!^)\+/g, '').slice(0,30);
  function update() {
    const digits = raw(number.value);
    const display = digits.replace(/^(09\d{2})(.*)$/, (_, prefix, rest) =>
      '(' + prefix + ')' + (rest ? ' ' + rest.replace(/^(\d{3})(?=\d)/, '$1 ') : ''));
    if (display !== number.value) {
      const offset = raw(number.value.slice(0, number.selectionStart)).length;
      number.value = display;
      let caret = 0, remaining = offset;
      while (remaining && caret < display.length) {
        if (!/[() ]/.test(display[caret])) remaining--;
        caret++;
      }
      while (caret < display.length && /[) ]/.test(display[caret])) caret++;
      number.setSelectionRange(caret, caret);
    }
    number.dispatchEvent(new Event('dialchange'));
    erase.hidden = !digits;
    call.disabled = !/\d/.test(digits);
    const length = Math.max(1, display.length);
    number.style.fontSize = `min(${Math.min(8.37, 150 / length)}vw, 5dvh, ${780 / length}px)`;
  }
  number.oninput = update;
  number.onbeforeinput = event => {
    const pos = number.selectionStart;
    if (event.inputType !== 'deleteContentBackward' || pos !== number.selectionEnd) return;
    if (!/[) ]/.test(number.value[pos-1])) return;
    event.preventDefault();
    let start = pos - 1;
    while (start > 0 && /[) ]/.test(number.value[start])) start--;
    number.setRangeText('', start, pos, 'start');
    update();
  };
  erase.onclick = () => {
    number.value = raw(number.value).slice(0, -1);
    update();
  };
  // Each keypad position combines one row and one column frequency.
  const rows = [697, 770, 852, 941];
  const columns = [1209, 1336, 1477];
  let audio;
  function dialTone(index) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    try {
      audio ??= new Context();
      if (audio.state !== 'running') audio.resume().catch(() => {});
      const start = audio.currentTime;
      const envelope = audio.createGain();
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(.075, start + .004);
      envelope.gain.setValueAtTime(.075, start + .095);
      envelope.gain.linearRampToValueAtTime(0, start + .12);
      envelope.connect(audio.destination);
      for (const frequency of [rows[Math.floor(index / 3)], columns[index % 3]]) {
        const oscillator = audio.createOscillator();
        oscillator.frequency.value = frequency;
        oscillator.connect(envelope);
        oscillator.start(start);
        oscillator.stop(start + .12);
      }
    } catch {
      // Audio may be unavailable in a restricted web view. Keep dialing usable.
    }
  }
  const letters = ['', 'ABC', 'DEF', 'GHI', 'JKL', 'MNO', 'PQRS', 'TUV', 'WXYZ', '', '+', ''];
  [...'123456789*0#'].forEach((key, i) => {
    const button = document.createElement('button');
    button.innerHTML = key + '<small>' + letters[i] + '</small>';
    button.setAttribute('aria-label', key);
    let down;
    button.onpointerdown = () => { down = performance.now(); };
    button.onclick = event => {
      if (raw(number.value).length >= 30) return;
      if (document.getElementById('keyTones').checked) dialTone(i);
      const plus = key === '0' && !number.value && event.detail && performance.now() - down >= 500;
      number.value += plus ? '+' : key;
      update();
      AuraKit.haptics.tap();
    };
    document.querySelector('#dial').append(button);
  });
}

// Keep this dialer's entries in memory. The browser has no native call log.
{
  const tabs = [...document.querySelectorAll('#phone nav button')];
  const list = document.querySelector('#phoneList');
  const rows = document.querySelector('#phoneRows');
  const field = document.querySelector('#number');
  const contacts = new Map(), recent = new Set();
  const button = (text, action) => {
    const el = document.createElement('button');
    el.textContent = text;
    el.onclick = action;
    return el;
  };
  const confirmation = document.querySelector('#performanceCall');
  const destination = document.querySelector('#callDestination');
  function dial(value) {
    recent.add(value);
    location.assign('tel:' + value.replaceAll('#', '%23'));
  }
  const stage = document.querySelector('#callingScreen');
  const pad = document.querySelector('#stagePad');
  const tools = document.querySelector('#callTools');
  const padDigits = pad.querySelector('output');
  function showPad(open) {
    pad.hidden = !open;
    tools.hidden = open;
  }
  function endStage() {
    stage.hidden = true;
    showPad(false);
    padDigits.textContent = '';
    for (const toggle of tools.querySelectorAll('[aria-pressed]')) toggle.setAttribute('aria-pressed','false');
  }
  for (const toggle of tools.querySelectorAll('[aria-pressed]')) {
    toggle.onclick = () => toggle.setAttribute('aria-pressed', String(toggle.getAttribute('aria-pressed') !== 'true'));
  }
  for (const digit of '123456789*0#') {
    pad.querySelector('div').append(button(digit, () => {
      padDigits.textContent = (padDigits.textContent + digit).slice(-16);
    }));
  }
  document.querySelector('#showPad').onclick = () => showPad(true);
  document.querySelector('#hidePad').onclick = () => showPad(false);
  document.querySelector('#endStage').onclick = endStage;
  const phone = document.querySelector('#phone');
  new MutationObserver(() => { if (phone.hidden) endStage(); }).observe(phone,{attributes:true,attributeFilter:['hidden']});
  function showStage() {
    const entered = field.value.replace(/[() ]/g, '');
    field.blur();
    const shown = document.querySelector('#stageDigits');
    shown.textContent = field.value;
    shown.style.fontSize = 'min(7.8vw, '+(155/field.value.length)+'vw, 36px)';
    document.querySelector('#stageRegion').textContent = /^(09|\+639)\d{9}$/.test(entered) ? 'Philippines' : '';
    stage.hidden = false;
  }
  document.querySelector('#call').onclick = () => {
    const entered = field.value.replace(/[() ]/g, '');
    if (!/\d/.test(entered)) return;
    if (document.querySelector('#simulateCalls').checked) return showStage();
    const target = phone.dataset.performanceNumber;
    if (!target) return dial(entered);
    destination.textContent = target;
    confirmation.showModal();
  };
  document.querySelector('#cancelCall').onclick = () => confirmation.close();
  document.querySelector('#confirmCall').onclick = () => {
    const target = destination.textContent;
    confirmation.close();
    if (target === document.querySelector('#phone').dataset.performanceNumber && /^\+?\d{7,15}$/.test(target)) {
      showStage();
      dial(target);
    }
  };
  window.addEventListener('pagehide', () => confirmation.close());
  function showTab(index) {
    tabs.forEach((tab,i)=>tab.setAttribute('aria-pressed',String(index===i)));
    document.querySelector('#keypadPage').hidden = index!==3;
    list.hidden = index===3;
    if (list.hidden) return;
    if (index===1) tabs[1].querySelector('span').hidden = true;
    list.querySelector('h1').textContent = tabs[index].querySelector("svg").nextSibling.textContent;
    rows.replaceChildren();
    if (index===2) rows.append(button('+ Add Contact',()=>{
      const name = prompt('Name')?.trim();
      if (!name) return;
      const digits = prompt('Phone number', field.value)?.replace(/[^0-9+*#]/g,'');
      if (!digits || !/\d/.test(digits)) return;
      contacts.set(digits,{name, favorite:false});
      showTab(index);
    }));
    const entries = index===1 ? [...recent].reverse() : [...contacts.keys()].filter(n=>index===2 || (index===0 && contacts.get(n).favorite));
    if (!entries.length) {
      const message = document.createElement('p');
      message.textContent = ['No favorites yet','No recent numbers','No contacts yet','','Voicemail is available in your device’s Phone app.'][index];
      rows.append(message);
    }
    for (const digits of entries) {
      const row = document.createElement('div');
      const person = contacts.get(digits);
      row.append(button(person?.name || digits,()=>{
        field.value = digits;
        field.oninput();
        showTab(3);
      }));
      if (person) row.append(button(person.favorite?'★':'☆',()=>{
        person.favorite = !person.favorite;
        showTab(index);
      }));
      row.append(button('Remove',()=>{
        if (index===1) recent.delete(digits);
        else if (index===0) person.favorite=false;
        else contacts.delete(digits);
        showTab(index);
      }));
      rows.append(row);
    }
  }
  tabs.forEach((tab,i)=>tab.onclick=()=>showTab(i));
  document.querySelector('#openPhone').addEventListener('click',()=>showTab(3));
}
