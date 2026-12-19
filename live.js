'use strict';

function enableReceiver() {
  const receiver = $('#receiver');
  installScreenOptions(receiver);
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
    $('#smithOpen').hidden = false;
    setupMysterSmith(link, channel);
    const receiver = $('#receiver');
    const output = receiver.firstElementChild;
    const status = receiver.querySelector('small');
    let peer, watch, timeout, ackTimer;
    let pauseTimer, current = '';
    const notesPrefix = 'Notes\n\n';
    const liveNote = document.createElement('em');
    const pauses = document.createElement('em');
    const notesFrame = $('#notes');
    let previewOpen = false, previewPeer = null;
    window.addEventListener('message', event => {
      if (event.source !== notesFrame.contentWindow || event.origin !== location.origin ||
          typeof event.data?.notesPreview !== 'boolean') return;
      previewOpen = event.data.notesPreview;
      previewPeer = null;
      if (previewOpen && link.connected) link.send(channel + '.refresh', true);
    });
    function mirror(data, from) {
      if (!previewOpen || (previewPeer != null && previewPeer !== from)) return;
      const liveDraft = data?.startsWith(notesPrefix) ? data.slice(notesPrefix.length) : '';
      previewPeer = liveDraft ? from : null;
      notesFrame.contentWindow.postMessage({liveDraft}, location.origin);
    }
    function display(data) {
      if (data && data === current) return;
      clearTimeout(pauseTimer);
      current = data || '';
      if (data === null) {
        pauses.replaceChildren();
        liveNote.textContent = '';
      }
      if (!current.startsWith(notesPrefix) && (current || !pauses.hasChildNodes())) {
        output.textContent = current;
        output.scrollTop = output.scrollHeight;
        return;
      }
      if (output.firstChild !== liveNote) {
        output.replaceChildren(liveNote);
        if (pauses.hasChildNodes()) output.append(pauses);
      }
      liveNote.textContent = current === notesPrefix ? 'Notes' : current || 'Notes';
      liveNote.scrollTop = liveNote.scrollHeight;
      const draft = current.slice(notesPrefix.length);
      if (!draft.trim()) return;
      pauseTimer = setTimeout(() => {
        if (!pauses.hasChildNodes()) {
          pauses.append('Pauses');
          output.append(pauses);
        }
        pauses.append('\n' + draft.replace(/\s*\n\s*/g, ' '));
        pauses.scrollTop = pauses.scrollHeight;
      }, 3000);
    }
    function hint(text) {
      clearTimeout(timeout);
      status.textContent = text;
      timeout = setTimeout(() => { status.textContent = ''; }, 3500);
    }
    const cameraPreviews = new Map();
    let sendingGlitch = false;
    link.onMessage('camera-preview', (state, from) => {
      if (from == null && link.peers.size === 1) from = link.peers.keys().next().value;
      if (from == null || !link.peers.has(from)) return;
      if (state?.open === true && typeof state.preview === 'string' && state.preview) {
        cameraPreviews.set(from, state.preview);
      } else cameraPreviews.delete(from);
    });
    async function triggerGlitch() {
      if (cameraPreviews.size !== 1) return hint('Multiple camera previews open');
      const [to, preview] = cameraPreviews.entries().next().value;
      sendingGlitch = true;
      try {
        const accepted = await link.request('remote-trigger', {id:crypto.randomUUID(), preview}, {to, timeout:2000});
        if (!receiver.hidden) hint(accepted ? 'Glitch triggered' : 'Photo preview unavailable');
      } catch {
        if (!receiver.hidden) hint('Glitch not confirmed');
      } finally {
        sendingGlitch = false;
      }
    }
    function refresh() {
      if (!receiver.hidden && link.connected) link.send('preview-query', {}).catch(() => {});
      if (receiver.hidden || peer != null) return;
      if (!link.connected) return hint('Waiting for App Clip');
      hint('Waiting for live sharing');
      link.send(channel + '.refresh', true);
    }
    link.onSync(refresh);
    link.onMessage('camera.upload.v1', result => {
      if (receiver.hidden || document.hidden || typeof result?.ok !== 'boolean') return;
      hint(result.ok ? 'Photo uploaded successfully' : 'Photo upload failed');
      if (result.ok) AuraKit.haptics.success();
    });
    link.onMessage(channel + '.status', (message, from) => {
      if (receiver.hidden || (peer != null && peer !== from)) return;
      clearTimeout(ackTimer);
      hint(message);
    });
    let lastQuit = -Infinity;
    link.onMessage('default-apps.quitStatus.v1', status => {
      if (receiver.hidden || document.hidden) return;
      if (status === 'disabled') hint('Enable remote quit on the App Clip');
      if (status === 'unsupported') hint('Remote quit unavailable on this device');
      if (status === 'failed') hint('App Clip did not close');
    });
    async function quitClip() {
      if (receiver.hidden || document.hidden || $('#screenOptions').open) return;
      if (!link.connected) return hint('App Clip disconnected');
      if (link.peers.size !== 1) return hint('Connect only one App Clip to quit');
      if (performance.now() - lastQuit < 1500) return;
      lastQuit = performance.now();
      hint('Requesting App Clip quit');
      const to = link.peers.keys().next().value;
      const sent = await link.send('default-apps.quit.v1',true,{to}).catch(() => false);
      if (!sent && !receiver.hidden) hint('Could not send quit request');
    }
    function trigger() {
      if (receiver.hidden || document.hidden || $('#screenOptions').open) return;
      if (sendingGlitch) return;
      if (cameraPreviews.size) return triggerGlitch();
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
    link.onMessage(channel + '.remainderReady', notifyRemainder);
    function release() {
      const previous = watch;
      watch = null;
      previous?.handle?.stop();
    }
    receiver.addEventListener('receive', async () => {
      refresh();
      const session = watch = {};
      try {
        session.handle = await AuraKit.volumeButtons.watch(event => {
          if (session !== watch) return;
          if (event?.button === 'up') quitClip();
          if (event?.button === 'down') trigger();
        }, {keepVolume:true});
        if (watch !== session) session.handle.stop();
      } catch {
        if (watch === session) {
          watch = null;
          hint('Volume buttons unavailable in this browser');
        }
      }
    });
    receiver.addEventListener('endReceive', () => {
      release();
      display(null);
      clearTimeout(ackTimer);
      hint('');
      peer = null;
    });
    link.onMessage(channel, (data, from) => {
      if (from == null && link.peers.size === 1) from = link.peers.keys().next().value;
      if (from == null || (data !== null && typeof data !== 'string')) return;
      mirror(data, from);
      if (receiver.hidden || (peer != null && peer !== from)) return;
      if (data === null) hint('Sharing stopped');
      else if (peer == null) hint('Live sharing connected');
      peer = data === null ? null : from;
      display(data);
    });
    link.on('disconnect', ({id}) => {
      cameraPreviews.delete(id);
      if (!link.connected) cameraPreviews.clear();
      if (previewPeer === id || !link.connected) mirror(null, previewPeer);
      if (peer === id || !link.connected) {
        clearTimeout(ackTimer);
        if (!receiver.hidden) hint('App Clip disconnected');
        display(null);
        peer = null;
      }
    });
    return;
  }

  const consent = $('#smithConsent input');
  const start = $('#startLive'), stop = $('#stopLive');
  let pending, latest = '', summary = '';
  link.onMessage(channel + '.refresh', () => {
    if (stop.hidden) link.send(channel + '.status', 'Tap Share live on the App Clip picker');
    else link.send(channel, latest);
  });
  link.onMessage(channel + '.remainder', () => {
    const reply = message => link.send(channel + '.status', message);
    if (stop.hidden || !link.connected || document.hidden) return reply('Sharing is off');
    if (active !== 'calc' || transition) return reply('Open Calculator on the App Clip');
    if (remainder) return reply('Remainder already active');
    if (!operands.some(Boolean) || value === 'Error') return reply('Enter a number first');
    if (!forcePlan) useClipDefault();
    activateRemainder();
    reply(remainder ? 'Remainder active' : 'Unable to activate remainder');
  });
  function update() {
    start.hidden = !link.connected || !stop.hidden;
    $('#smithConsent').hidden = start.hidden;
  }
  const notes = $('#notes');
  function syncNotesSharing() {
    notes.contentWindow.postMessage({shareNotes:!stop.hidden && link.connected}, location.origin);
  }
  notes.addEventListener('load', syncNotesSharing);
  function finish() {
    clearTimeout(pending);
    pending = null;
    latest = summary = '';
    if (!stop.hidden && link.connected) link.send(channel, null);
    if (consent.checked && !stop.hidden && link.connected) link.send(channel + '.smith', null);
    consent.checked = false;
    stop.hidden = true;
    syncNotesSharing();
    update();
  }
  start.onclick = () => {
    if (!link.connected || document.hidden) return;
    stop.textContent = consent.checked ? "Aura + MysterSmith · Stop" : "Aura · Stop";
    stop.ariaLabel = stop.textContent;
    stop.hidden = false;
    syncNotesSharing();
    link.send(channel, '');
    update();
    if (active === 'calc' && operands.some(Boolean)) reportCalculation();
  };
  stop.onclick = finish;
  window.addEventListener('pagehide', finish);
  document.addEventListener('visibilitychange', () => { if (document.hidden) finish(); });
  link.on('connect', update);
  link.on('disconnect', finish);
  update();

  function share(app, title, text) {
    if (stop.hidden || active !== app || !link.connected) return;
    // An empty Notes draft clears only the live line. Null ends the session.
    latest = (text || app === 'notes') ? title + '\n\n' + text.slice(-3000) : '';
    if (consent.checked && latest) link.send(channel + '.smith', latest);
    // Flush the latest value regularly even when input never pauses.
    if (pending != null) return;
    pending = setTimeout(() => {
      pending = null;
      if (!stop.hidden && link.connected) link.send(channel, latest);
    }, 75);
  }
  window.addEventListener('remainderReady', () => {
    if (!stop.hidden && link.connected) link.send(channel + '.remainderReady', true);
  });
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

function installScreenOptions(receiver) {
  const sheet = $('#screenOptions'), hold = $('#holdInfo'), opacity = $('#infoOpacity');
  const size = $('#infoSize'), position = $('#infoPosition');
  size.value = Math.round(parseFloat(getComputedStyle(receiver.firstElementChild).fontSize));
  const preview = $('#screenSample'), warning = $('#screenWarning');
  const file = $('#screenFile'), remove = $('#removeWallpaper');
  const key = 'default-apps.receiver';
  let wallpaper = '', timer, pointer;
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved) {
      hold.checked = saved.hold === true;
      opacity.value = saved.opacity;
      if (saved.size) size.value = saved.size;
      if ([...position.options].some(o => o.value === saved.position)) position.value = saved.position;
      if (saved.wallpaper?.startsWith('data:image/jpeg;base64,')) wallpaper = saved.wallpaper;
    }
  } catch { /* Use defaults when storage is unavailable. */ }

  function render() {
    receiver.classList.toggle('holdInfo', hold.checked);
    $('#opacityValue').textContent = opacity.value + '%';
    $('#sizeValue').textContent = size.value + ' px';
    remove.hidden = !wallpaper;
    for (const el of [receiver, preview]) {
      el.style.placeItems = position.value;
      el.style.textAlign = position.value.split(' ')[1];
      el.style.setProperty('--info-size', size.value + 'px');
      el.style.setProperty('--info-alpha', opacity.value / 100);
      el.style.backgroundImage = wallpaper ? 'url("' + wallpaper + '")' : 'none';
    }
  }
  function save() {
    render();
    try {
      localStorage.setItem(key, JSON.stringify({hold:hold.checked, opacity:opacity.value, size:size.value, position:position.value, wallpaper}));
      warning.textContent = '';
    } catch {
      warning.textContent = 'Storage full or unavailable. Changes apply only to this session.';
    }
  }
  render();
  hold.onchange = position.onchange = size.onchange = opacity.onchange = save;
  size.oninput = opacity.oninput = render;
  $('#screenDone').onclick = () => sheet.close();
  $('#pickWallpaper').onclick = () => file.click();
  remove.onclick = () => { wallpaper = ''; save(); };
  file.onchange = async () => {
    const image = file.files[0];
    if (!image) return;
    file.value = '';
    const url = URL.createObjectURL(image);
    $('#pickWallpaper').disabled = remove.disabled = $('#screenDone').disabled = true;
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 1920 / Math.max(img.naturalWidth, img.naturalHeight));
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      wallpaper = canvas.toDataURL('image/jpeg', 0.82);
      save();
    } catch {
      warning.textContent = 'Could not open this image. Try a JPEG or PNG.';
    } finally {
      URL.revokeObjectURL(url);
      $('#pickWallpaper').disabled = remove.disabled = $('#screenDone').disabled = false;
    }
  };

  function conceal() {
    clearTimeout(timer);
    pointer = null;
    receiver.classList.remove('revealed');
  }
  installSettingsSwipe(() => !receiver.hidden && !sheet.open, () => {
    conceal();
    sheet.showModal();
  });
  receiver.addEventListener('pointerdown', e => {
    conceal();
    if (!hold.checked || !e.isPrimary || e.button !== 0 || e.target.closest('button')) return;
    pointer = e.pointerId;
    receiver.setPointerCapture(pointer);
    timer = setTimeout(() => receiver.classList.add('revealed'), 300);
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) {
    receiver.addEventListener(type, e => { if (pointer === e.pointerId) conceal(); });
  }
  receiver.addEventListener('endReceive', conceal);
  window.addEventListener('blur', conceal);
  document.addEventListener('visibilitychange', conceal);
}
