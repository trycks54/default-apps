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
    let peer, watch;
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
      link.send(channel + '.refresh', true);
      const session = watch = {};
      try {
        session.handle = await AuraKit.volumeButtons.onDown(() => {
          if (session === watch && peer && link.connected && !receiver.hidden && !document.hidden)
            link.send(channel + '.remainder', true, {to:peer});
        }, {keepVolume:true});
        if (watch !== session) session.handle.stop();
      } catch {
        if (watch === session) watch = null;
      }
    });
    receiver.addEventListener('endReceive', () => {
      release();
      peer = null;
    });
    link.onMessage(channel, (data, from) => {
      if (receiver.hidden || (peer && peer !== from)) return;
      if (data !== null && typeof data !== 'string') return;
      peer = data === null ? null : from;
      output.textContent = data || '';
      output.scrollTop = output.scrollHeight;
    });
    link.on('disconnect', ({id}) => {
      if (peer === id) {
        output.textContent = '';
        peer = null;
      }
    });
    return;
  }

  const start = $('#startLive'), stop = $('#stopLive');
  let pending, latest = '', summary = '';
  link.onMessage(channel + '.refresh', () => {
    if (!stop.hidden) link.send(channel, latest);
  });
  link.onMessage(channel + '.remainder', () => {
    if (stop.hidden || !link.connected || document.hidden || active !== 'calc' ||
        transition || remainder || !operands.some(Boolean) || value === 'Error') return;
    if (!forcePlan) useClipDefault();
    activateRemainder();
  });
  function update() {
    start.hidden = !link.connected || !stop.hidden;
  }
  function finish() {
    clearTimeout(pending);
    latest = summary = '';
    if (!stop.hidden && link.connected) link.send(channel, null);
    stop.hidden = true;
    update();
  }
  start.onclick = () => {
    if (!link.connected || !confirm('Allow the paired Aura Browser to trigger the calculator remainder and see live calculator fields and routine summaries, dialed numbers, new unprotected note text and clock entries until you tap Stop or disconnect? The browser saves completed calculator routines in Performances.')) return;
    stop.hidden = false;
    link.send(channel, '');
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
    latest = text ? title + '\n\n' + text.slice(-3000) : '';
    pending = setTimeout(() => {
      if (!stop.hidden && link.connected) link.send(channel, latest);
    }, 75);
  }
  window.addEventListener('calculatorEntry', ({detail}) => {
    if (stop.hidden) return;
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
