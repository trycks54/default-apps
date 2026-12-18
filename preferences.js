'use strict';
{
  const sheet = $('#preferences');
  const frame = $('#notes');
  const names = {calc:'Calculator', notes:'Notes', phone:'Phone', clock:'Clock', camera:'Camera'};
  const fields = $('#forceFields');
  const enabled = $('#forceEnabled');
  const volume = $('#forceVolume');
  const guide = $('#triggerGuide');
  const equalsGuide = guide.textContent;
  function updateTrigger() {
    fields.disabled = active !== 'calc' || !enabled.checked;
    $('#countOption').hidden = $('#forceAfter').disabled = volume.checked;
    $('#volumeError').hidden = true;
    guide.textContent = volume.checked && enabled.checked
      ? 'In Aura, press Volume Down on a subtotal or a complete expression. Until then, = works normally.'
      : equalsGuide;
  }
  enabled.onchange = volume.onchange = updateTrigger;
  $('#cameraGrid').onchange = e => $('#grid').classList.toggle('off', !e.target.checked);
  function folders() {
    frame.contentWindow.postMessage({showFolders:$('#showFolders').checked}, '*');
  }
  $('#showFolders').onchange = folders;

  function openPreferences() {
    $('#prefTitle').textContent = names[active] + ' Settings';
    for (const panel of sheet.querySelectorAll('[data-app]')) panel.hidden = panel.dataset.app !== active;
    $('#cameraGrid').checked = !$('#grid').classList.contains('off');
    enabled.checked = !!forcePlan;
    if (forcePlan) {
      volume.checked = forcePlan.volume;
      $('#forceTarget').value = forcePlan.target;
      $('#forceAfter').value = forcePlan.after || '';
      $('#forcePeek').checked = forcePlan.peek;
    }
    updateTrigger();
    sheet.showModal();
  }
  sheet.querySelector('form').onsubmit = e => {
    e.preventDefault();
    if (active === 'calc') {
      forcePlan = enabled.checked ? {volume:volume.checked, target:$('#forceTarget').valueAsNumber, after:Number($('#forceAfter').value), peek:$('#forcePeek').checked} : null;
      if (forcePlan || remainder) calculate('AC');
      else resetRemainder();
      syncVolumeTrigger();
    }
    sheet.close();
  };

  window.addEventListener('volumeTriggerUnavailable', () => {
    openPreferences();
    $('#volumeError').hidden = false;
  });

  const available = () => !!active && !transition && !sheet.open;
  installSettingsSwipe(available, openPreferences);
  window.addEventListener('message', e => {
    if (e.source === frame.contentWindow && e.data === 'notes:settings' && active === 'notes' && available()) openPreferences();
  });
}
