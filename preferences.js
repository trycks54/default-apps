'use strict';
{
  const sheet = $('#preferences');
  const frame = $('#notes');
  const names = {calc:'Calculator', notes:'Notes', phone:'Phone', clock:'Clock', camera:'Camera'};
  const fields = $('#forceFields');
  const enabled = $('#forceEnabled');
  enabled.onchange = () => { fields.disabled = !enabled.checked; };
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
    fields.disabled = active !== 'calc' || !enabled.checked;
    if (forcePlan) {
      $('#forceTarget').value = forcePlan.target;
      $('#forceAfter').value = forcePlan.after || '';
      $('#forcePeek').checked = forcePlan.peek;
    }
    sheet.showModal();
  }
  sheet.querySelector('form').onsubmit = e => {
    e.preventDefault();
    if (active === 'calc') {
      forcePlan = enabled.checked ? {target:$('#forceTarget').valueAsNumber, after:Number($('#forceAfter').value), peek:$('#forcePeek').checked} : null;
      if (forcePlan || remainder) calculate('AC');
      else resetRemainder();
    }
    sheet.close();
  };

  const available = () => !!active && !transition && !sheet.open;
  installSettingsSwipe(available, openPreferences);
  window.addEventListener('message', e => {
    if (e.source === frame.contentWindow && e.data === 'notes:settings' && active === 'notes' && available()) openPreferences();
  });
}
