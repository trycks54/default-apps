'use strict';
{
  let canConfigure = false;
  let publish = () => {};
  const sheet = $('#preferences');
  const frame = $('#notes');
  const names = {calc:'Calculator', notes:'Notes', phone:'Phone', clock:'Clock', camera:'Camera'};
  const fields = $('#forceFields');
  const equals = $('#forceEquals');
  const volume = $('#forceVolume');
  const guide = $('#triggerGuide');
  const equalsGuide = guide.textContent;
  const outcome = $('#outcome'), pattern = $('#timeFormat'), cue = $('#timeCue');
  function preview() {
    const result = dateTimeTotal(pattern.value.trim());
    const error = 'Use valid format codes with at most 12 output digits.';
    pattern.setCustomValidity(result ? '' : error);
    $('#timePreview').textContent = result
      ? 'Preview · ' + result.target + ' · ' + result.date.toLocaleTimeString() : error;
  }
  function updateOutcome() {
    const timed = outcome.value === 'time';
    $('#fixedRow').hidden = $('#forceTarget').disabled = timed;
    $('#timeOptions').hidden = pattern.disabled = !timed;
    $('#cueRow').hidden = $('#cueOffsets').disabled = !timed || !cue.checked;
    preview();
  }
  outcome.onchange = cue.onchange = updateOutcome;
  pattern.oninput = preview;
  let previewTimer;
  sheet.addEventListener('close', () => clearInterval(previewTimer));
  function updateTrigger() {
    updateOutcome();
    $('#equalsOption').hidden = volume.checked;
    fields.disabled = active !== 'calc' || !(volume.checked || equals.checked);
    $('#countOption').hidden = $('#forceAfter').disabled = volume.checked;
    $('#volumeError').hidden = true;
    guide.textContent = volume.checked
      ? 'In Aura, press Volume Down on a subtotal or a complete expression. Or hold + until the clock hint appears, then tap the indicated sign.'
      : equals.checked ? equalsGuide : 'Choose a trigger to enable the remainder force.';
  }
  equals.onchange = updateTrigger;
  volume.onchange = () => {
    if (volume.checked) equals.checked = false;
    updateTrigger();
  };
  $('#cameraGrid').onchange = e => $('#grid').classList.toggle('off', !e.target.checked);
  function folders() {
    frame.contentWindow.postMessage({showFolders:$('#showFolders').checked}, '*');
  }
  $('#showFolders').onchange = folders;

  const prefix = 'default-apps.preferences.';
  function save(key, value) {
    if (!canConfigure) return;
    publish(key, value);
    try {
      localStorage.setItem(prefix + key, JSON.stringify(value));
      $('#storageWarning').hidden = true;
    } catch {
      $('#storageWarning').hidden = false;
    }
  }
  function load(key) {
    try { return JSON.parse(localStorage.getItem(prefix + key)); }
    catch { return null; }
  }
  function readPlan() {
    return volume.checked || equals.checked ? {
      pattern:outcome.value === 'time' ? pattern.value.trim() : '',
      cues:cue.checked ? $('#cueOffsets').value.split(';').map(Number) : [],
      volume:volume.checked, target:$('#forceTarget').valueAsNumber,
      after:Number($('#forceAfter').value), peek:$('#forcePeek').checked
    } : null;
  }
  const available = () => canConfigure && !!active && !transition && !sheet.open;
  installSettingsSwipe(available, openPreferences);
  window.addEventListener('message', e => {
    if (e.source === frame.contentWindow && e.data === 'notes:settings' && active === 'notes' && available()) openPreferences();
  });

  const mode = $('#watchMode');
  const slots = Array.from({length:10}, (_,i) => {
    const input = document.createElement('input');
    input.id = 'watchSlot' + (i+1);
    input.placeholder = input.ariaLabel = 'Force ' + (i+1);
    $('#watchNumbers').append(input);
    return input;
  });
  const modeButtons = sheet.querySelectorAll('#watchModes button');
  function renderWatchMode() {
    const total = mode.value === 'total';
    for (const button of modeButtons) button.setAttribute('aria-pressed', button.dataset.mode === mode.value);
    $('#watchHelp').textContent = total
      ? 'Enter the full lap duration in seconds, such as 12.34.'
      : 'Enter 00–99 to set the last two digits of each lap.';
    for (const input of slots) {
      input.inputMode = total ? 'decimal' : 'numeric';
      input.maxLength = total ? 8 : 2;
      input.pattern = total ? '[0-9]{1,5}([.][0-9]{1,2})?' : '[0-9]{1,2}';
      input.title = $('#watchHelp').textContent;
    }
  }
  for (const button of modeButtons) button.onclick = () => {
    mode.value = button.dataset.mode;
    renderWatchMode();
  };
  // Sync the library separately from the editable picker controls.
  const phoneField = $('#performanceNumber'), sharePhone = $('#sharePerformancePhone');
  const validPhone = value => typeof value === 'string' && /^\+?\d{7,15}$/.test(value);
  let phonePlan = load('phonePlan');
  if (!validPhone(phonePlan?.number)) phonePlan = {number:'', share:false};
  function setPhoneTarget(value) {
    const number = validPhone(value) ? value : '';
    if ($('#phone').dataset.performanceNumber !== number) $('#performanceCall').close();
    $('#phone').dataset.performanceNumber = number;
  }
  function savePhonePlan() {
    const number = phoneField.value.replace(/[\s().-]/g,'');
    if (phoneField.value.trim() && !validPhone(number)) {
      $('#phoneError').textContent = 'Enter 7–15 digits with an optional leading +.';
      return false;
    }
    const plan = {number, share:!!number && sharePhone.checked};
    try { localStorage.setItem(prefix+'phonePlan', JSON.stringify(plan)); }
    catch { $('#phoneError').textContent = 'Could not save this number.'; return false; }
    phonePlan = plan;
    setPhoneTarget(number);
    publish('performanceNumber',plan.share ? number : '');
    return true;
  }
  const settings = [...sheet.querySelectorAll('input,select')].filter(input => !input.closest('#forcePresets,#performancePhone,#notesLauncher'));
  const presetList = $('#presetList'), presetName = $('#presetName'), status = $('#presetStatus');
  const watchInputs = [$('#watchForce'), $('#watchDelay'), mode, ...slots];
  const storedPresets = load('stopwatchPresets');
  let presets = Array.isArray(storedPresets) ? storedPresets : [];
  // Presets are append-only and retain their slot when renamed.
  let activeIndex = load('watchActiveIndex');
  let watchSelection = load('watchSelection');
  function updateActivePreset(preferred = activeIndex) {
    const matches = preset => preset && watchInputs.every(input =>
      preset.values[input.id] === (input.type === 'checkbox' ? input.checked : input.value));
    activeIndex = Number.isInteger(preferred) && matches(presets[preferred])
      ? preferred : presets.findIndex(matches);
    $('#activePreset').textContent = presets[activeIndex]?.name || 'Custom';
  }
  function selectPreset() {
    const preset = presets[presetList.selectedIndex];
    presetName.value = preset?.name || '';
    for (const id of ['loadPreset','renamePreset','updatePreset']) $('#'+id).disabled = !preset;
    status.textContent = preset ? 'Load to use this preset. Update replaces its settings.' : 'Enter a name to save your current stopwatch settings.';
  }
  function listPresets(index) {
    presetList.replaceChildren(...presets.map(p => new Option(p.name)));
    if (!presets.length) presetList.add(new Option('No saved presets'));
    presetList.selectedIndex = index;
    selectPreset();
  }
  listPresets(0);
  presetList.onchange = selectPreset;
  presetName.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); presetName.blur(); } };
  function usePreset(preset) {
    for (const input of watchInputs) {
      if (input.type === 'checkbox') input.checked = preset.values[input.id];
      else input.value = preset.values[input.id];
    }
    renderWatchMode();
    updateActivePreset(presets.indexOf(preset));
  }
  $('#loadPreset').onclick = () => {
    usePreset(presets[presetList.selectedIndex]);
    status.textContent = 'Loaded. Tap Done to save and sync to App Clip.';
  };
  function writePreset(action) {
    const index = action === 'save' ? presets.length : presetList.selectedIndex;
    const name = action === 'update' ? presets[index].name : presetName.value.trim();
    if (!name || presets.some((p,i) => i !== index && p.name.toLowerCase() === name.toLowerCase())) {
      status.textContent = name ? 'That name is already in use.' : 'Enter a preset name.';
      presetName.focus();
      return;
    }
    if (action !== 'rename' && !watchInputs.every(input => input.reportValidity())) return;
    const values = action === 'rename' ? presets[index].values :
      Object.fromEntries(watchInputs.map(input => [input.id, input.type === 'checkbox' ? input.checked : input.value]));
    const next = presets.slice();
    next[index] = {name, values};
    try { localStorage.setItem(prefix + 'stopwatchPresets', JSON.stringify(next)); }
    catch { status.textContent = 'Unable to save. Check browser storage.'; return; }
    presets = next;
    updateActivePreset(action === 'rename' ? activeIndex : index);
    publish('stopwatchPresets', presets);
    listPresets(index);
    status.textContent = action === 'rename' ? 'Preset renamed.' : 'Preset saved.';
  }
  for (const action of ['save','rename','update']) $('#'+action+'Preset').onclick = () => writePreset(action);
  for (const input of settings) {
    const saved = load(input.id);
    if (input.type === 'checkbox') {
      if (typeof saved === 'boolean') input.checked = saved;
    } else if (typeof saved === 'string') {
      input.value = saved;
      if (!input.validity.valid) input.value = '';
    }
    if (!input.closest('[data-app="calc"]') && !input.id.startsWith('watch')) {
      input.addEventListener('change', () => save(input.id, input.checked));
    }
  }
  renderWatchMode();
  updateActivePreset();
  if (activeIndex >= 0) listPresets(activeIndex);
  updateFields();
  if (load('forceEquals') === null && !volume.checked) equals.checked = load('forceEnabled') === true;
  if (outcome.value === 'time' ? !dateTimeTotal(pattern.value.trim()) : !$('#forceTarget').value) volume.checked = equals.checked = false;
  forcePlan = readPlan();

  // Apply restored controls after each app has installed its handlers.
  frame.addEventListener('load', folders);
  folders();
  $('#world24').onchange();
  $('#grid').classList.toggle('off', !$('#cameraGrid').checked);
  $('#portrait').addEventListener('click', () => {
    $('#cameraGrid').checked = !$('#grid').classList.contains('off');
    save('cameraGrid', $('#cameraGrid').checked);
  });
  if (load('grouping') === false) setGrouping(false);
  $('#grouping').addEventListener('click', () => save('grouping', grouping));

  function openPreferences() {
    if (!canConfigure) return;
    if (active === 'phone') {
      phoneField.value = phonePlan.number;
      sharePhone.checked = phonePlan.share;
      $('#phoneError').textContent = '';
    }
    if (active === 'notes') {
      $('#notesBackURL').value = load('notesBack') || '';
      $('#notesBackError').textContent = '';
    }
    $('#prefTitle').textContent = names[active] + ' Settings';
    for (const panel of sheet.querySelectorAll('[data-app]')) panel.hidden = panel.dataset.app !== active;
    $('#cameraGrid').checked = !$('#grid').classList.contains('off');
    volume.checked = !!forcePlan?.volume;
    equals.checked = !!forcePlan && !forcePlan.volume;
    if (forcePlan) {
      outcome.value = forcePlan.pattern ? 'time' : 'fixed';
      if (forcePlan.pattern) pattern.value = forcePlan.pattern;
      else $('#forceTarget').value = forcePlan.target;
      $('#forceAfter').value = forcePlan.after || '';
      $('#forcePeek').checked = forcePlan.peek;
    }
    updateTrigger();
    clearInterval(previewTimer);
    if (active === 'calc') previewTimer = setInterval(preview,1000);
    sheet.showModal();
  }
  function applyCalculatorSettings() {
    forcePlan = readPlan();
    for (const input of sheet.querySelectorAll('[data-app="calc"] :is(input,select)')) {
      save(input.id, input.type === 'checkbox' ? input.checked : input.value);
    }
    if (forcePlan || remainder) calculate('AC');
    else resetRemainder();
    syncVolumeTrigger();
  }
  function saveWatch() {
    updateActivePreset();
    save('watchActiveIndex', activeIndex);
    for (const input of watchInputs) {
      save(input.id, input.type === 'checkbox' ? input.checked : input.value);
    }
    watchSelection = Date.now();
    save('watchSelection', watchSelection);
  }
  const picker = $('#presetPicker');
  let localWatch = false, lastHostWatch;
  function showChoices() {
    const choices = $('#presetChoices');
    choices.replaceChildren();
    if (!presets.length) choices.textContent = 'Save a preset in Aura Browser’s Clock settings first.';
    for (const [index,preset] of presets.entries()) {
      const button = document.createElement('button');
      button.textContent = preset.name;
      button.setAttribute('aria-pressed',String(index === activeIndex));
      button.onclick = () => {
        usePreset(preset);
        listPresets(index);
        if (canConfigure) {
          saveWatch();
        }
        else {
          localWatch = true;
          cacheClipPreferences();
        }
        picker.dispatchEvent(new Event('presetSelected'));
        picker.close();
      };
      choices.append(button);
    }
  }
  picker.addEventListener('showChoices', showChoices);
  sheet.querySelector('form').onsubmit = e => {
    e.preventDefault();
    if (active === 'notes' && canConfigure) {
      const value = $('#notesBackURL').value.trim();
      if (value && !launchURL({mode:'link', value})) {
        $('#notesBackError').textContent = 'Enter an app URL such as whatsapp:// or leave it blank.';
        return;
      }
      try { localStorage.setItem(prefix + 'notesBack', JSON.stringify(value)); }
      catch {
        $('#notesBackError').textContent = 'Could not save the URL on this device.';
        return;
      }
    }
    if (active === 'phone' && !savePhonePlan()) return;
    const before = JSON.stringify(forcePlan);
    if (active === 'calc') applyCalculatorSettings();
    if (active === 'clock') saveWatch();
    sheet.close();
    if (active === 'calc' && forcePlan && before !== JSON.stringify(forcePlan)) confirmForce();
  };

  let supportsVolume = false;
  let localOverride = false, lastHostForce;
  const forceControls = [volume, equals, ...fields.querySelectorAll('input,select')];
  const general = $('#generalSettings');
  const launcher = $('#launcher'), photos = $('#openPhotos');
  const launchMode = $('#launchMode'), destination = $('#launchValue');
  const appPresets = new Map([
    ['maps://', 'Apple Maps'], ['comgooglemaps://', 'Google Maps'],
    ['googlephotos://', 'Google Photos'], ['instagram://app', 'Instagram'],
    ['spotify://', 'Spotify'], ['tg://', 'Telegram'], ['whatsapp://', 'WhatsApp'],
    ['youtube://', 'YouTube']
  ]);
  let assignment = load('photosLauncher');
  function launchURL(setting) {
    const value = setting?.value;
    if (typeof value !== 'string' || !value.trim()) return '';
    if (setting.mode === 'shortcut') return 'shortcuts://run-shortcut?name=' + encodeURIComponent(value);
    if (setting.mode !== 'link' || !/^[a-z][a-z0-9+.-]*:\/\//i.test(value) || /\s/.test(value)) return '';
    try {
      const url = new URL(value);
      if (/^(javascript|data|file|blob|about|http|vbscript|intent|filesystem):$/.test(url.protocol)) return '';
      return url.href;
    } catch { return ''; }
  }
  function updateLauncher() {
    const preset = appPresets.has(launchMode.value);
    const shortcut = launchMode.value === 'shortcut';
    $('#launchField').hidden = preset || launchMode.value === 'off';
    $('#launchField span').textContent = shortcut ? 'Shortcut name' : 'App URL';
    destination.placeholder = shortcut ? 'Open My App' : 'whatsapp://';
    $('#launchHelp').textContent = preset || launchMode.value === 'off' ?
      'Common apps are presets. Choose one installed on your iPhone. For other apps, use Apple Shortcut or App link.' :
      shortcut ? 'In Shortcuts, create a shortcut with the Open App action. Choose the app, then enter the exact shortcut name here.' :
      'Enter a trusted app URL or HTTPS universal link. HTTPS links may open a website.';
    launcher.querySelector('small').textContent = '';
  }
  launchMode.onchange = () => {
    const current = shortcutEditor ? shortcutEditor.target : assignment;
    destination.value = current?.mode === launchMode.value ? current.value : '';
    updateLauncher();
  };
  let shortcutEditor;
  function openLauncher(editor) {
    shortcutEditor = editor;
    const assignment = editor ? editor.target : load('photosLauncher');
    $('#shortcutNameRow').hidden = !editor;
    $('#shortcutName').value = editor?.name || '';
    $('#launchLabel').textContent = editor ? 'Open' : 'Photos icon';
    $('#launcherTitle').textContent = editor ? 'App Shortcut' : 'App Launcher';
    launchMode.options[0].textContent = editor ? 'Choose an app' : 'Off';
    launchMode.value = launchURL(assignment) ? assignment.mode : 'off';
    if (assignment?.mode === 'link' && appPresets.has(assignment.value)) launchMode.value = assignment.value;
    launchMode.onchange();
    destination.value = assignment?.value || '';
    launcher.showModal();
  }
  $('#launcherSettings').onclick = () => openLauncher(null);
  launcher.querySelector('button[type=button]').onclick = () => launcher.close();
  launcher.querySelector('form').onsubmit = event => {
    event.preventDefault();
    const next = appPresets.has(launchMode.value)
      ? {mode:'link', value:launchMode.value}
      : {mode:launchMode.value, value:destination.value.trim()};
    const message = launcher.querySelector('small');
    if (next.mode !== 'off' && !launchURL(next)) {
      message.textContent = next.mode === 'shortcut' ? 'Enter a shortcut name.' : 'Enter an app link such as whatsapp:// or https://example.com.';
      return;
    }
    if (shortcutEditor) {
      const name = $('#shortcutName').value.trim() || appPresets.get(next.value) || (next.mode === 'shortcut' && next.value);
      if (!name || !launchURL(next)) {
        message.textContent = 'Choose an app and provide an icon name.';
        return;
      }
      shortcutEditor.save(name.slice(0,32), next);
      launcher.close();
      return;
    }
    try {
      // Launcher targets belong to this device and stay out of paired settings.
      if (next.mode === 'off') localStorage.removeItem(prefix+'photosLauncher');
      else localStorage.setItem(prefix+'photosLauncher', JSON.stringify(next));
    } catch {
      message.textContent = 'Could not save the assignment on this device.';
      return;
    }
    assignment = next;
    photos.hidden = !launchURL(next);
    launcher.close();
  };
  photos.onclick = () => {
    const url = launchURL(assignment);
    if (canConfigure && url) location.assign(url);
  };
  const unlock = $('#clipUnlock');
  let verifier = load('clipVerifier');
  async function derive(password, salt) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bytes = await crypto.subtle.deriveBits({
      name:'PBKDF2', hash:'SHA-256', salt:new Uint8Array(salt), iterations:600000
    }, key, 256);
    return btoa(String.fromCharCode(...new Uint8Array(bytes)));
  }
  for (const dialog of [general, unlock]) {
    dialog.querySelector('footer button[type=button]').onclick = () => dialog.close();
    dialog.onclose = () => {
      dialog.querySelector('form').reset();
      dialog.querySelector('small').textContent = '';
    };
  }
  installSettingsSwipe(() => canConfigure && !active && !transition && $('#receiver').hidden, () => {
    general.querySelector('small').textContent = verifier ? 'A password is set. Save to replace it.' : '';
    general.showModal();
  });
  general.querySelector('form').onsubmit = async event => {
    event.preventDefault();
    const [first, second] = general.querySelectorAll('input');
    const message = general.querySelector('small');
    if (!first.value.trim() || first.value !== second.value) {
      message.textContent = 'Enter the same nonblank password twice.';
      return;
    }
    const button = general.querySelector('[type=submit]');
    button.disabled = true;
    try {
      const salt = Array.from(crypto.getRandomValues(new Uint8Array(16)));
      const next = {salt, hash:await derive(first.value, salt)};
      if (!general.open) return;
      localStorage.setItem(prefix+'clipVerifier', JSON.stringify(next));
      verifier = next;
      publish('clipVerifier', verifier);
      general.close();
    } catch { message.textContent = 'Could not save the password on this device.'; }
    finally { button.disabled = false; }
  };
  function snapshot() {
    const performanceNumber = canConfigure ? (phonePlan.share ? phonePlan.number : '') : $('#phone').dataset.performanceNumber;
    const values = {performanceNumber, clipVerifier:verifier, grouping, stopwatchPresets:presets, watchActiveIndex:activeIndex, watchSelection};
    for (const input of settings) {
      values[input.id] = input.type === 'checkbox' ? input.checked : input.value;
    }
    return values;
  }
  function cacheClipPreferences() {
    try { localStorage.setItem(prefix + 'clip', JSON.stringify({...snapshot(), localWatch, lastHostWatch})); }
    catch { /* The active clip can still run without storage. */ }
  }
  // Only share committed preferences. Private app content stays on this device.
  function applyShared(values, cached = false) {
    if (!values || typeof values !== 'object') return;
    setPhoneTarget(values.performanceNumber);
    const incoming = values.clipVerifier;
    if (incoming && Array.isArray(incoming.salt) && incoming.salt.length === 16 && typeof incoming.hash === 'string') {
      verifier = incoming;
    }
    if (Array.isArray(values.stopwatchPresets)) {
      presets = values.stopwatchPresets.filter(p => typeof p?.name === 'string' && p.values &&
        watchInputs.every(input => typeof p.values[input.id] === (input.type === 'checkbox' ? 'boolean' : 'string')));
    }
    // A reconnect or an unrelated preference change shouldn't cancel a local routine.
    if (!cached) {
      const signature = JSON.stringify(forceControls.map(input => values[input.id]));
      if (lastHostForce && signature !== lastHostForce) localOverride = false;
      lastHostForce = signature;
      const watchSignature = JSON.stringify([values.watchSelection, ...watchInputs.map(input => values[input.id])]);
      if (lastHostWatch !== watchSignature) {
        localWatch = false;
        picker.dispatchEvent(new Event('presetSelected'));
      }
      lastHostWatch = watchSignature;
    }
    for (const input of settings) {
      if (localOverride && forceControls.includes(input)) continue;
      if (!cached && localWatch && watchInputs.includes(input)) continue;
      const next = values[input.id];
      if (input.type === 'checkbox') {
        if (typeof next === 'boolean') input.checked = next;
      } else if (typeof next === 'string') input.value = next;
    }
    renderWatchMode();
    if (cached) {
      localWatch = values.localWatch === true;
      lastHostWatch = values.lastHostWatch;
    }
    updateActivePreset(!cached && localWatch ? activeIndex : values.watchActiveIndex);
    if (picker.open) showChoices();
    updateFields();
    updateTrigger();
    const nextPlan = readPlan();
    const changed = JSON.stringify(nextPlan) !== JSON.stringify(forcePlan);
    if (remainder && changed) resetRemainder();
    forcePlan = nextPlan;
    if (!cached && changed && forcePlan && active === 'calc') confirmForce();
    syncVolumeTrigger();
    setGrouping(values.grouping !== false);
    $('#grid').classList.toggle('off', !$('#cameraGrid').checked);
    $('#world24').onchange();
    folders();
    if (!cached) cacheClipPreferences();
    $('#clipStatus').textContent = cached ? 'Using saved settings' : 'Synced with Aura Browser';
  }

  function setupFlashlight() {
    const light = $('#clipLight'), apps = $('#clipPicker');
    const toggle = $('#torchSwitch'), state = $('#torchState'), corner = $('#showApps');
    const returning = load('launched') === true;
    try { localStorage.setItem(prefix + 'launched', 'true'); } catch {}
    light.hidden = !returning;
    apps.hidden = returning;

    let on = false, hold, pending = Promise.resolve();
    function setLight(enabled) {
      toggle.disabled = true;
      pending = pending.then(async () => {
        try {
          on = await AuraKit.camera.torch(enabled);
          state.textContent = on === enabled ? (on ? 'On' : 'Off') : 'Flashlight unavailable';
        } catch {
          state.textContent = 'Flashlight unavailable';
        } finally {
          if (!on) AuraKit.camera.close();
          toggle.setAttribute('aria-checked', String(on));
          toggle.disabled = false;
        }
      });
    }
    toggle.onclick = () => setLight(!on);
    function cancel() {
      clearTimeout(hold);
    }
    unlock.querySelector('form').onsubmit = async event => {
      event.preventDefault();
      if (!verifier) return;
      const input = unlock.querySelector('input'), button = unlock.querySelector('[type=submit]');
      const message = unlock.querySelector('small');
      button.disabled = true;
      try {
        const hash = await derive(input.value, verifier.salt);
        if (!unlock.open) return;
        if (hash !== verifier.hash) {
          message.textContent = 'Invalid License Key';
          input.value = '';
          input.focus();
          return;
        }
        unlock.close();
        activateApps();
      } catch { message.textContent = 'Could not verify the password.'; }
      finally { button.disabled = false; }
    };
    function activateApps() {
      light.hidden = true;
      apps.hidden = false;
      AuraKit.haptics.success();
    }
    function begin() {
      cancel();
      hold = setTimeout(() => {
        cancel();
        if (on || toggle.disabled) setLight(false);
        if (verifier) unlock.showModal();
        else activateApps();
      },1000);
    }
    corner.onpointerdown = e => {
      if (!e.isPrimary || e.button !== 0) return;
      corner.setPointerCapture(e.pointerId);
      begin();
    };
    corner.onpointermove = e => {
      if (!corner.hasPointerCapture(e.pointerId)) return;
      const rect = corner.getBoundingClientRect();
      if (e.clientX < rect.left || e.clientY < rect.top) cancel();
    };
    corner.onpointerup = corner.onpointercancel = corner.onlostpointercapture = cancel;
    corner.oncontextmenu = e => e.preventDefault();
    corner.onkeydown = e => {
      if (!e.repeat && (e.key === 'Enter' || e.key === ' ')) begin();
    };
    corner.onkeyup = corner.onblur = cancel;
    function suspend() {
      cancel();
      if (unlock.open) unlock.close();
      if (!light.hidden && (on || toggle.disabled)) setLight(false);
    }
    document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); });
    window.addEventListener('pagehide', suspend);
    window.addEventListener('pageshow', e => {
      if (e.persisted) { light.hidden = false; apps.hidden = true; }
    });
  }

  function showPicker() {
    document.body.classList.add('clip');
    // iOS needs focus inside the original tap, after show() reveals the iframe.
    const notesButton = $(icons.notes);
    notesButton.disabled = true;
    frame.addEventListener('load', () => {
      if (frame.contentDocument?.getElementById('title')) notesButton.disabled = false;
    });
    let fallbackTimer;
    function hideFallback() {
      clearTimeout(fallbackTimer);
      frame.contentDocument?.getElementById('editor')?.classList.remove('screenKeys');
    }
    AuraKit.keyboard.on('show', hideFallback);
    notesButton.addEventListener('click', () => {
      hideFallback();
      const title = frame.contentDocument?.getElementById('title');
      if (active === 'notes' && title?.getClientRects().length) {
        const editor = title.closest('#editor');
        editor.classList.add('editing');
        title.focus({preventScroll:true});
        // Focus alone doesn't guarantee that the native keyboard appeared.
        fallbackTimer = setTimeout(() => {
          if (active !== 'notes' || AuraKit.keyboard.visible || !title.isConnected) return;
          if (!editor.classList.contains('editing')) return;
          editor.classList.add('screenKeys');
        }, 450);
      }
    });
    const historyButton = $('#calc [aria-label="Calculation history"][popovertarget="calcHistory"]');
    historyButton.style.webkitTouchCallout = 'none';
    historyButton.oncontextmenu = event => event.preventDefault();
    holdCalculatorButton(historyButton, () => !document.hidden, shrinkHome, 500);
    // Let taps and scrolling pass through the upper-left hold area.
    let clockHold;
    const cancelClockHold = () => { clockHold = null; };
    window.addEventListener('pointerdown', event => {
      cancelClockHold();
      if (active !== 'clock' || transition || !event.isPrimary || event.button !== 0 ||
          event.clientX > 104 || event.clientY > 96 || !$('#clock').contains(event.target) ||
          event.target.closest('button,input,select')) return;
      clockHold = event;
      setTimeout(() => {
        if (clockHold !== event || active !== 'clock' || document.hidden) return;
        cancelClockHold();
        shrinkHome();
      }, 500);
    }, true);
    window.addEventListener('pointermove', event => {
      if (clockHold && Math.hypot(event.clientX-clockHold.clientX, event.clientY-clockHold.clientY) > 22) cancelClockHold();
    }, true);
    for (const type of ['pointerup','pointercancel','blur','pagehide']) {
      window.addEventListener(type, cancelClockHold, true);
    }
    // Pick the tab before the opening animation, without resetting a running watch.
    $(icons.clock).addEventListener('click', () => {
      $('#clock nav [data-page="stopwatch"]').click();
    }, {capture:true});
    const list = $('#clipApps');
    for (const id of ['notes','calc','phone','camera','clock']) {
      const button = $(icons[id]);
      button.append(names[id]);
      list.append(button);
      if (id === 'camera') {
        const clipCamera = document.createElement('button');
        clipCamera.id = 'openCameraClip';
        clipCamera.textContent = 'Sven Camera';
        clipCamera.onclick = () => location.assign('camera-clip.html' + (location.search || '?v=remember1'));
        list.append(clipCamera);
      }
    }
    setupFlashlight();
    home.setAttribute('aria-label','Return to app picker');
  }

  AuraKit.ready().then(env => {
    // Select the initial Notes screen before the iframe can render the library.
    // Launch synchronously inside the original tap so iOS retains user activation.
    if (!env.appClip) frame.addEventListener('load', () => {
      frame.contentDocument?.addEventListener('click', event => {
        if (!canConfigure || active !== 'notes' || !event.target.closest('#back,#exit')) return;
        const url = launchURL({mode:'link', value:load('notesBack')});
        if (!url) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        frame.contentDocument.activeElement?.blur();
        location.assign(url);
      }, true);
    });
    frame.src = frame.dataset.src + (env.appClip ? '&mode=compose' : '');
    supportsVolume = !!env.caps?.volumeButtons;
    canConfigure = !env.appClip;
    if (canConfigure) setPhoneTarget(phonePlan.number);
    if (canConfigure) {
      for (const [url, name] of appPresets) $('#appPresets').append(new Option(name, url));
      photos.hidden = !launchURL(assignment);
    } else {
      photos.remove();
      launcher.remove();
      general.remove();
    }
    if (env.appClip) {
      showPicker();
      applyShared(load('clip'), true);
    }
    $('#homeScreen').style.visibility = '';
    if (!env.appClip) {
      enableReceiver();
      setupHomeEditor(openLauncher, launchURL);
    } else $('#homeEditor').remove();
    if (!env.available || !(env.browser || env.appClip)) return;
    const link = AuraKit.link({rememberRoom:false, urlParams:false});
    setupLive(link, env.appClip);
    if (env.appClip) prepareQuitPermission();
    installRemoteQuit(link, env);
    const channel = 'default-apps.preferences.v1';
    if (env.appClip) {
      link.onMessage(channel, values => applyShared(values));
      link.on('disconnect', () => { $('#clipStatus').textContent = 'Disconnected · Using last settings'; });
      const requestPreferences = () => link.send(channel + '.request', true);
      link.on('connect', requestPreferences);
      $(icons.clock).addEventListener('click', () => {
        if (link.connected) requestPreferences();
      });
      requestPreferences();
    } else {
      const values = snapshot();
      const send = () => link.send(channel, values);
      link.onMessage(channel + '.request', send);
      link.on('connect', send);
      let pending;
      publish = (key, value) => {
        values[key] = value;
        clearTimeout(pending);
        if (key === 'watchSelection' || key === 'clipVerifier') send();
        else pending = setTimeout(send, 50);
      };
    }
  });
  function onHold(key, allowed, run) {
    const button = $('#keys button[aria-label="' + key + '"]');
    holdCalculatorButton(button, allowed, run, 600);
  }
  function holdCalculatorButton(button, allowed, run, delay) {
    let timer, consumed = false;
    const cancel = () => clearTimeout(timer);
    window.addEventListener('pointerdown', cancel, true);
    window.addEventListener('blur', cancel);
    button.onpointerdown = e => {
      consumed = false;
      if (!e.isPrimary || e.button !== 0 || !allowed()) return;
      const initial = value;
      button.setPointerCapture(e.pointerId);
      button.onpointermove = move => {
        if (Math.hypot(move.clientX-e.clientX,move.clientY-e.clientY) > 22) cancel();
      };
      timer = setTimeout(() => {
        if (active !== 'calc' || transition || sheet.open || value !== initial || !allowed()) return;
        consumed = true;
        run();
      }, delay);
    };
    button.onpointerup = button.onpointercancel = button.onlostpointercapture = cancel;
    button.addEventListener('click', e => {
      if (consumed) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
      consumed = false;
    }, true);
  }
  function emptyDisplay() {
    return fresh && value === '0' && !equation && !repeat;
  }
  onHold('=', () => !operator && !remainder &&
    (emptyDisplay() || (!fresh && /^[1-9]\d{0,11}$/.test(value))), () => {
    const timed = emptyDisplay();
    outcome.value = timed ? 'time' : 'fixed';
    if (!timed) $('#forceTarget').value = value;
    else if (!dateTimeTotal(pattern.value.trim())) pattern.value = 'dMhmm+60';
    updateOutcome();
    volume.checked = !canConfigure || (forcePlan?.volume ?? supportsVolume);
    equals.checked = !volume.checked;
    if (!forcePlan) $('#forceAfter').value = '';
    applyCalculatorSettings();
    if (!canConfigure) {
      localOverride = true;
      cacheClipPreferences();
    }
    confirmForce();
  });
  onHold('+', () => (forcePlan?.volume || !canConfigure) && !remainder && value !== 'Error', () => {
    if (!forcePlan) useClipDefault();
    activateRemainder();
  });

  window.addEventListener('volumeTriggerUnavailable', () => {
    openPreferences();
    $('#volumeError').hidden = false;
  });

}

let noticeTimer;
function confirmForce(vibrate = true) {
  const notice = $('#forceNotice');
  notice.textContent = forcePlan.pattern ? 'Date/Time force active' : 'Total force active · ' + grouped(String(forcePlan.target));
  notice.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { notice.hidden = true; }, 1000);
  if (vibrate) AuraKit.haptics.preset('double');
}

// A standalone clip has no Settings sheet from which to choose an initial target.
function useClipDefault() {
  const format = $('#timeFormat').value.trim();
  forcePlan = {volume:true, pattern:dateTimeTotal(format) ? format : 'dMhmm+60',
    cues:[], peek:true, after:0};
  confirmForce(false);
}
