'use strict';

// Authorize only this session. Never pass the browser override or invoke
// the Bluetooth fallback on native versions without quit support.
function installRemoteQuit(link, env) {
  const permission = document.querySelector('#allowRemoteQuit');
  if (!env.appClip || window !== window.top || !permission) return;
  const supported = env.caps?.quit && typeof window.Aura?.quit === 'function';
  if (!supported) permission.checked = false;
  permission.parentElement.hidden = !supported;
  const revoke = () => { permission.checked = false; };
  window.addEventListener('pagehide', revoke);
  link.on('disconnect', revoke);
  let closing = false;
  link.onMessage('default-apps.quit.v1', async (request, from) => {
    if (request !== true || document.hidden || closing || link.peers.size !== 1) return;
    if (from != null && !link.peers.has(from)) return;
    const reply = status => link.send('default-apps.quitStatus.v1', status).catch(() => {});
    if (!supported) return reply('unsupported');
    if (!permission.checked) return reply('disabled');
    closing = true;
    try {
      await window.Aura.quit({});
    } catch {
      // Successful native termination never returns.
    }
    closing = false;
    reply('failed');
  });
}
