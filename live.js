'use strict';

function enableReceiver() {
  const receiver = $('#receiver');
  $('#clipDot').hidden = false;
  $('#openReceiver').hidden = false;
  $('#openReceiver').onclick = () => {
    receiver.hidden = false;
    $('#closeReceiver').focus({preventScroll:true});
    receiver.dispatchEvent(new Event('receive'));
  };
  $('#closeReceiver').onclick = () => {
    receiver.dispatchEvent(new Event('endReceive'));
    receiver.hidden = true;
    receiver.firstElementChild.textContent = '';
  };
  window.addEventListener('pagehide', $('#closeReceiver').onclick);
}

function setupLive(link, clip) {
  const channel = 'default-apps.live.v1';
  if (!clip) {
    const receiver = $('#receiver');
    const output = receiver.firstElementChild;
    const status = receiver.querySelector('small');
    let peer, watch, timeout, ackTimer;
    function hint(text) {
      clearTimeout(timeout);
      status.textContent = text;
      timeout = setTimeout(() => { status.textContent = ''; }, 3500);
    }
    function refresh() {
      if (receiver.hidden || peer != null) return;
      if (!link.connected) return hint('Waiting for App Clip');
      hint('Waiting for live sharing');
      link.send(channel + '.refresh', true);
    }
    link.onSync(refresh);
    link.onMessage(channel + '.status', (message, from) => {
      if (receiver.hidden || (peer != null && peer !== from)) return;
      clearTimeout(ackTimer);
      hint(message);
    });
    function trigger() {
      if (receiver.hidden || document.hidden) return;
      if (peer == null) return refresh();
      if (!link.connected) return hint('App Clip disconnected');
      clearTimeout(ackTimer);
      ackTimer = setTimeout(() => hint('No response from App Clip'), 3000);
      const options = link.peers.size > 1 ? {to:peer} : undefined;
      link.send(channel + '.remainder', true, options);
    }
    function updateDot() {
      const dot = $('#clipDot');
      dot.classList.toggle('connected', link.connected);
      dot.setAttribute('aria-label', link.connected ? 'App Clip connected' : 'App Clip disconnected');
    }
    updateDot();
    link.on('connect', updateDot);
    link.on('disconnect', updateDot);
    link.onMessage(channel + '.performance', saveClipPerformance);
    function release() {
      const previous = watch;
      watch = null;
      previous?.handle?.stop();
    }
    receiver.addEventListener('receive', async () => {
      refresh();
      const session = watch = {};
      try {
        session.handle = await AuraKit.volumeButtons.onDown(() => {
          if (session === watch) trigger();
        }, {keepVolume:true});
        if (watch !== session) session.handle.stop();
      } catch {
        if (watch === session) {
          watch = null;
          hint('Volume Down unavailable in this browser');
        }
      }
    });
    receiver.addEventListener('endReceive', () => {
      release();
      clearTimeout(ackTimer);
      hint('');
      peer = null;
    });
    link.onMessage(channel, (data, from) => {
      if (from == null && link.peers.size === 1) from = link.peers.keys().next().value;
      if (receiver.hidden || from == null || (peer != null && peer !== from)) return;
      if (data !== null && typeof data !== 'string') return;
      if (data === null) hint('Sharing stopped');
      else if (peer == null) hint('Live sharing connected');
      peer = data === null ? null : from;
      output.textContent = data || '';
      output.scrollTop = output.scrollHeight;
    });
    link.on('disconnect', ({id}) => {
      if (peer === id || !link.connected) {
        clearTimeout(ackTimer);
        if (!receiver.hidden) hint('App Clip disconnected');
        output.textContent = '';
        peer = null;
      }
    });
    return;
  }

  const start = $('#startLive'), stop = $('#stopLive');
  let pending, latest = '', summary = '', waiting = false;
  link.onMessage(channel + '.refresh', () => {
    if (stop.hidden) link.send(channel + '.status', 'Tap Share live on the App Clip picker');
    else link.send(channel, latest);
  });
  link.onMessage(channel + '.remainder', () => {
    const reply = message => link.send(channel + '.status', message);
    if (waiting || stop.hidden || !link.connected || document.hidden) return reply('Sharing is off');
    if (active !== 'calc' || transition) return reply('Open Calculator on the App Clip');
    if (remainder) return reply('Remainder already active');
    if (!operands.some(Boolean) || value === 'Error') return reply('Enter a number first');
    if (!forcePlan) useClipDefault();
    activateRemainder();
    reply(remainder ? 'Remainder active' : 'Unable to activate remainder');
  });
  function update() {
    start.hidden = waiting || !stop.hidden;
    start.textContent = link.connected ? 'Share live with Aura Browser' : 'Share when Aura Browser connects';
    stop.textContent = waiting ? 'Waiting to share · Cancel' : 'Sharing · Stop';
  }
  function finish() {
    clearTimeout(pending);
    latest = summary = '';
    if (!waiting && !stop.hidden && link.connected) link.send(channel, null);
    waiting = false;
    stop.hidden = true;
    update();
  }
  function begin() {
    if (document.hidden) return finish();
    waiting = !link.connected;
    stop.hidden = false;
    update();
    if (waiting) return;
    link.send(channel, '');
    if (active === 'calc' && operands.some(Boolean)) reportCalculation();
  }
  start.onclick = begin;
  stop.onclick = finish;
  window.addEventListener('pagehide', finish);
  document.addEventListener('visibilitychange', () => { if (document.hidden) finish(); });
  link.on('connect', () => waiting ? begin() : update());
  link.on('disconnect', finish);
  update();

  function share(app, title, text) {
    if (waiting || stop.hidden || active !== app || !link.connected) return;
    clearTimeout(pending);
    latest = text ? title + '\n\n' + text.slice(-3000) : '';
    pending = setTimeout(() => {
      if (!stop.hidden && link.connected) link.send(channel, latest);
    }, 75);
  }
  window.addEventListener('calculatorEntry', ({detail}) => {
    if (waiting || stop.hidden) return;
    if (detail.complete) {
      summary = detail.text;
      // Save independently of the debounced preview, even if AC follows immediately.
      if (link.connected) link.send(channel + '.performance', detail.performance);
    }
    share('calc', 'Calculator', detail.text || summary);
  });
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
