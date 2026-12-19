'use strict';

// Use a dedicated browser identifier. Aura link peer IDs change on reconnect.
function installRemoteQuit(link, env) {
  const identity = 'default-apps.quitBrowser.v1';
  if (!env.appClip) {
    let id;
    try { id = localStorage.getItem(identity); } catch {}
    if (!id) {
      id = crypto.randomUUID();
      try { localStorage.setItem(identity,id); } catch {}
    }
    const identify = () => link.send(identity,id).catch(() => {});
    link.onSync(identify);
    link.onMessage(identity + '.query', identify);
    return;
  }
  const permission = document.querySelector('#allowRemoteQuit');
  if (window !== window.top || !permission) return;
  const supported = env.caps?.quit && typeof window.Aura?.quit === 'function';
  permission.parentElement.hidden = !supported;
  let peer, browser, closing = false;
  function resetConnection() {
    peer = browser = null;
    permission.checked = supported && !!approvedBrowser();
  }
  function query() {
    if (supported && link.peers.size === 1) link.send(identity + '.query',true).catch(() => {});
  }
  link.on('disconnect', () => { approveNext = false; resetConnection(); query(); });
  link.onSync(query);
  link.onMessage(identity, (id, from) => {
    if (!supported || link.peers.size !== 1 || typeof id !== 'string' || id.length !== 36) return;
    const connected = link.peers.keys().next().value;
    if (from != null && connected !== from) return;
    peer = connected;
    browser = id;
    if (approveNext) remember(id);
    permission.checked = approvedBrowser() === id;
  });
  permission.onchange = () => {
    if (!permission.checked) remember(null);
    else if (browser && link.peers.size === 1 && link.peers.has(peer)) remember(browser);
    else { approveNext = true; query(); }
  };
  query();
  link.onMessage('default-apps.quit.v1', async (request, from) => {
    if (request !== true || document.hidden || closing || link.peers.size !== 1) return;
    if (from != null && !link.peers.has(from)) return;
    const reply = status => link.send('default-apps.quitStatus.v1', status).catch(() => {});
    if (!supported) return reply('unsupported');
    if (!permission.checked || !browser || !link.peers.has(peer) || approvedBrowser() !== browser)
      return reply('disabled');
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

// Both the picker and Sven Camera load this script before the link is ready.
const quitApprovalKey = 'default-apps.approvedQuitBrowser.v1';
let approveNext = false, temporaryApproval;
function approvedBrowser() {
  if (temporaryApproval !== undefined) return temporaryApproval;
  try { return localStorage.getItem(quitApprovalKey); } catch { return null; }
}
function remember(id) {
  approveNext = false;
  try {
    if (id) localStorage.setItem(quitApprovalKey,id);
    else localStorage.removeItem(quitApprovalKey);
    temporaryApproval = undefined;
  } catch { temporaryApproval = id; }
}
function prepareQuitPermission() {
  const permission = document.querySelector('#allowRemoteQuit');
  permission.checked = !!approvedBrowser();
  permission.onchange = () => {
    if (permission.checked) approveNext = true;
    else remember(null);
  };
}
