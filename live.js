'use strict';

function enableReceiver() {
  const receiver = $('#receiver');
  $('#openReceiver').hidden = false;
  $('#openReceiver').onclick = () => {
    receiver.hidden = false;
    receiver.focus();
  };
  receiver.onclick = () => {
    receiver.hidden = true;
    receiver.firstElementChild.textContent = '';
  };
  window.addEventListener('pagehide', receiver.onclick);
}

function setupLive(link, clip) {
  const channel = 'default-apps.live.v1';
  if (!clip) {
    const receiver = $('#receiver');
    const output = receiver.firstElementChild;
    link.onMessage(channel, data => {
      if (receiver.hidden || typeof data !== 'string') return;
      output.textContent = data;
      output.scrollTop = output.scrollHeight;
    });
    link.on('disconnect', () => { output.textContent = ''; });
    return;
  }

  const start = $('#startLive'), stop = $('#stopLive');
  let pending;
  function update() {
    start.hidden = !link.connected || !stop.hidden;
  }
  function finish() {
    clearTimeout(pending);
    if (!stop.hidden && link.connected) link.send(channel, '');
    stop.hidden = true;
    update();
  }
  start.onclick = () => {
    if (!link.connected || !confirm('Share live with the paired Aura Browser? It will see calculator fields and results, dialed numbers, new unprotected note text and clock entries until you tap Stop or disconnect.')) return;
    stop.hidden = false;
    update();
  };
  stop.onclick = finish;
  window.addEventListener('pagehide', finish);
  document.addEventListener('visibilitychange', () => { if (document.hidden) finish(); });
  link.on('connect', update);
  link.on('disconnect', finish);
  update();

  function share(app, title, text) {
    if (stop.hidden || active !== app || !link.connected) return;
    clearTimeout(pending);
    pending = setTimeout(() => {
      if (!stop.hidden && link.connected) link.send(channel, text ? title + '\n\n' + text.slice(-3000) : '');
    }, 75);
  }
  window.addEventListener('calculatorEntry', e => share('calc', 'Calculator', e.detail));
  $('#number').addEventListener('dialchange', e => share('phone', 'Phone', e.target.value));
  window.addEventListener('message', e => {
    if (e.source === $('#notes').contentWindow && e.origin === location.origin && typeof e.data?.draft === 'string')
      share('notes', 'Notes', e.data.draft);
  });
  for (const id of ['timerName','wake','alarmLabel']) {
    const input = $('#' + id);
    input.addEventListener('input', () => share('clock', id === 'timerName' ? 'Timer' : 'Alarm', input.value));
  }
}
