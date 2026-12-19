// The API key lives only in this browser session, never in paired settings.
function setupMysterSmith(link, channel) {
  const sheet = $('#smithSettings'), field = $('#smithKey'), status = $('#smithStatus');
  const open = $('#smithOpen'), notes = $('#notes');
  let key = '', request, queue = [], last = new Map();
  const timers = new Map();
  function syncNotes() {
    notes.contentWindow.postMessage({shareNotes:!!key}, location.origin);
  }
  notes.addEventListener('load', syncNotes);
  function stop() {
    key = '';
    field.value = '';
    request?.abort();
    request = null;
    timers.forEach(clearTimeout);
    timers.clear();
    queue = [];
    last.clear();
    syncNotes();
    open.textContent = 'MysterSmith · Off';
    status.textContent = 'Off';
  }
  open.onclick = () => sheet.showModal();
  $('#smithStop').onclick = stop;
  sheet.onclose = () => field.value = '';
  sheet.querySelector('form').onsubmit = event => {
    event.preventDefault();
    const next = field.value.trim();
    if (!next || /\s/.test(next)) return status.textContent = 'Enter a valid API key.';
    stop();
    key = next;
    open.textContent = 'MysterSmith · On';
    status.textContent = 'Waiting for new entries';
    syncNotes();
    sheet.close();
  };
  window.addEventListener('pagehide', stop);
  async function send() {
    if (!key || request || !queue.length) return;
    const {value} = queue.shift();
    const controller = request = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch('https://bsmagic.app/api/push/' + encodeURIComponent(key), {
        method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({value}),
        credentials:'omit', redirect:'error', referrerPolicy:'no-referrer', signal:controller.signal
      });
      const reply = await response.text();
      if (!response.ok || /"success"\s*:\s*false|invalid|unauthorized|denied/i.test(reply)) throw Error();
      if (request === controller) status.textContent = 'Last POST accepted · ' + new Date().toLocaleTimeString();
    } catch {
      if (request === controller) status.textContent = 'Send failed. Check your API key and connection.';
    } finally {
      clearTimeout(timeout);
      if (request === controller) { request = null; send(); }
    }
  }
  function entry(source, value) {
    if (!key || !value || value === last.get(source)) return;
    last.set(source, value);
    clearTimeout(timers.get(source));
    const complete = value.includes('Routine complete ·');
    function enqueue() {
      timers.delete(source);
      queue = queue.filter(item => item.source !== source || item.complete);
      queue.push({source,value,complete});
      send();
    }
    if (complete) enqueue();
    else timers.set(source, setTimeout(enqueue, 400));
  }
  window.addEventListener('calculatorEntry', ({detail}) => {
    if (active === 'calc' && detail.text) entry('calc', 'Calculator\n\n' + detail.text);
  });
  window.addEventListener('message', e => {
    if (active === 'notes' && e.source === notes.contentWindow && e.origin === location.origin &&
        typeof e.data?.draft === 'string' && e.data.draft.trim()) entry('notes','Notes\n\n' + e.data.draft);
  });
  function cancelClip(from) {
    const prefix = 'clip:' + from + ':';
    for (const source of last.keys()) {
      if (!source.startsWith(prefix)) continue;
      clearTimeout(timers.get(source));
      timers.delete(source);
      last.delete(source);
    }
    queue = queue.filter(item => !item.source.startsWith(prefix));
  }
  link.on('disconnect', ({id}) => cancelClip(id));
  link.onMessage(channel + '.smith', (value, from) => {
    if (value === null) return cancelClip(from);
    if (typeof value !== 'string' || value.length > 3100) return;
    const [title, ...parts] = value.split('\n\n');
    if (parts.join('').trim()) entry('clip:' + from + ':' + title, value);
  });
}
