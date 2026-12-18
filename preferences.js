'use strict';
{
  const sheet = $('#preferences');
  const frame = $('#notes');
  const names = {calc:'Calculator', notes:'Notes', phone:'Phone', clock:'Clock', camera:'Camera'};
  const fields = $('#forceFields');
  const equals = $('#forceEquals');
  const volume = $('#forceVolume');
  const guide = $('#triggerGuide');
  const equalsGuide = guide.textContent;
  function updateTrigger() {
    $('#equalsOption').hidden = volume.checked;
    fields.disabled = active !== 'calc' || !(volume.checked || equals.checked);
    $('#countOption').hidden = $('#forceAfter').disabled = volume.checked;
    $('#volumeError').hidden = true;
    guide.textContent = volume.checked
      ? 'In Aura, press Volume Down on a subtotal or a complete expression. The trigger stays ready after each use.'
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
      volume:volume.checked, target:$('#forceTarget').valueAsNumber,
      after:Number($('#forceAfter').value), peek:$('#forcePeek').checked
    } : null;
  }
  const available = () => !!active && !transition && !sheet.open;
  installSettingsSwipe(available, openPreferences);
  window.addEventListener('message', e => {
    if (e.source === frame.contentWindow && e.data === 'notes:settings' && active === 'notes' && available()) openPreferences();
  });

  const settings = [...sheet.querySelectorAll('input,select')];
  for (const input of settings) {
    const saved = load(input.id);
    if (input.type === 'checkbox') {
      if (typeof saved === 'boolean') input.checked = saved;
    } else if (typeof saved === 'string') {
      input.value = saved;
      if (!input.validity.valid) input.value = '';
    }
    if (!input.closest('[data-app="calc"]')) {
      input.addEventListener('change', () => save(input.id, input.checked));
    }
  }
  updateFields();
  if (load('forceEquals') === null && !volume.checked) equals.checked = load('forceEnabled') === true;
  if (!$('#forceTarget').value) volume.checked = equals.checked = false;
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
    $('#prefTitle').textContent = names[active] + ' Settings';
    for (const panel of sheet.querySelectorAll('[data-app]')) panel.hidden = panel.dataset.app !== active;
    $('#cameraGrid').checked = !$('#grid').classList.contains('off');
    volume.checked = !!forcePlan?.volume;
    equals.checked = !!forcePlan && !forcePlan.volume;
    if (forcePlan) {
      $('#forceTarget').value = forcePlan.target;
      $('#forceAfter').value = forcePlan.after || '';
      $('#forcePeek').checked = forcePlan.peek;
    }
    updateTrigger();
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
  sheet.querySelector('form').onsubmit = e => {
    e.preventDefault();
    if (active === 'calc') applyCalculatorSettings();
    sheet.close();
  };

  let supportsVolume = false;
  AuraKit.ready().then(env => { supportsVolume = !!env.caps?.volumeButtons; });
  const equalKey = $('#keys button[aria-label="="]');
  let hold, consumed = false;
  function cancelHold() {
    clearTimeout(hold?.timer);
    hold = null;
  }
  window.addEventListener('pointerdown', cancelHold, true);
  window.addEventListener('blur', cancelHold);
  equalKey.onpointerdown = e => {
    consumed = false;
    if (!e.isPrimary || e.button !== 0 || operator || fresh || remainder || !/^[1-9]\d{0,11}$/.test(value)) return;
    const target = value;
    equalKey.setPointerCapture(e.pointerId);
    hold = {x:e.clientX, y:e.clientY, timer:setTimeout(() => {
      hold = null;
      if (active !== 'calc' || transition || sheet.open || value !== target || operator || remainder) return;
      consumed = true;
      $('#forceTarget').value = target;
      volume.checked = forcePlan?.volume ?? supportsVolume;
      equals.checked = !volume.checked;
      if (!forcePlan) $('#forceAfter').value = '';
      applyCalculatorSettings();
      AuraKit.haptics.tap('light');
    }, 600)};
  };
  equalKey.onpointermove = e => {
    if (hold && Math.hypot(e.clientX-hold.x,e.clientY-hold.y) > 12) cancelHold();
  };
  equalKey.onpointerup = equalKey.onpointercancel = equalKey.onlostpointercapture = cancelHold;
  equalKey.addEventListener('click', e => {
    if (consumed && e.detail) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    consumed = false;
  }, true);

  window.addEventListener('volumeTriggerUnavailable', () => {
    openPreferences();
    $('#volumeError').hidden = false;
  });

}
