'use strict';
const $ = selector => document.querySelector(selector);
// AuraKit retries on interaction and when the page becomes visible again.
window.addEventListener('pageshow', () => AuraKit.keepScreenAwake(true));
window.addEventListener('pagehide', () => AuraKit.keepScreenAwake(false));
const camera = setupCamera();
const home = $('#homeButton');

const icons = {calc:'#openCalculator', camera:'#openCamera', notes:'#openNotes', phone:'#openPhone', clock:'#openClock'};
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let transition, active;
function show(app) {
  $('#preferences').close();
  transition?.cancel();
  transition = null;
  $('#homeScreen').inert = false;
  document.body.classList.remove('app-transition');
  $('#homeScreen').hidden = !!app;
  if (active === "notes" && !app) $("#notes").contentWindow.postMessage("notes:reset", "*");
  // The native keyboard accessory is controlled by the top-level Aura view.
  if (app === 'notes') {
    AuraKit.keyboard.none().catch(() => {});
    AuraKit.systemGestures.defer(['bottom']).catch(() => {});
  } else if (active === 'notes') {
    AuraKit.keyboard.restore().catch(() => {});
    AuraKit.systemGestures.reset().catch(() => {});
  }
  if (app === 'calc') calculate('AC');
  if (active === 'calc' && !app) { clearTimeCues(); resetRemainder(); }
  if (active === 'calc') document.querySelectorAll('#calc :popover-open').forEach(el => el.hidePopover());
  active = app;
  syncVolumeTrigger();
  for (const id of Object.keys(icons)) $('#' + id).hidden = id !== app;
  home.hidden = !app;
  document.body.classList.toggle('app-open', !!app);
  if (app === 'camera') camera.open();
  else camera.close();
}

for (const [app, selector] of Object.entries(icons)) {
  $(selector).onclick = () => {
    show(app);
    if (!reduced.matches) animateApp(true);
  };
}
home.onclick = event => { if (event.detail === 0) show(); };
window.onpagehide = () => show();

function swipe(element, direction, action, tap) {
  let start;
  element.onpointerdown = event => {
    if (!event.isPrimary) { start = null; return; }
    start = event.clientY;
    element.setPointerCapture(event.pointerId);
  };
  element.onpointerup = event => {
    if (!event.isPrimary || start == null) return;
    const distance = event.clientY - start;
    if (distance * direction > 40) action();
    else if (Math.abs(distance) < 8) tap?.();
  };
}
function shrinkHome() {
  if (transition || home.hidden) return;
  if (reduced.matches) return show();
  if (active === 'calc') stopVolumeTrigger();
  if (active === 'notes') AuraKit.keyboard.hide().catch(() => {});
  animateApp(false);
}

function animateApp(opening) {

  const panel = $('#' + active);
  const screen = $('#homeScreen');
  screen.inert = true;
  screen.hidden = false;
  home.hidden = true;
  document.body.classList.add('app-transition');

  const icon = $(icons[active]).getBoundingClientRect();
  const {left, top, width, height} = panel.getBoundingClientRect();
  const dx = icon.left + icon.width / 2 - left - width / 2;
  const dy = icon.top + icon.height / 2 - top - height / 2;
  const inset = Math.max(0, (height - width) / 2);
  const full = {transform:'translate(0,0) scale(1)', clipPath:'inset(0px 0px round 0px)', opacity:1};
  const small = {transform:`translate(${dx}px,${dy}px) scale(${icon.width / width})`,
    clipPath:`inset(${inset}px 0px round ${width * .23}px)`, opacity:0};
  const frames = opening ? [small, {opacity:1, offset:.22}, full] : [
    full,
    {transform:'translate(0,-24px) scale(.91)', clipPath:'inset(0px 0px round 46px)', opacity:1, offset:.17},
    {opacity:1, offset:.77}, small
  ];
  const animation = transition = panel.animate(frames, {
    duration:430, fill:'both',
    easing:opening ? 'cubic-bezier(.22,.78,.24,1)' : 'cubic-bezier(.28,.68,.28,1)'
  });
  animation.onfinish = () => {
    if (transition !== animation) return;
    if (!opening) return show();
    screen.hidden = true;
    screen.inert = false;
    home.hidden = false;
    document.body.classList.remove('app-transition');
    animation.cancel();
    transition = null;
  };
}

installHomeSwipe(() => !!active && !transition && !$('#preferences').open, shrinkHome);
home.onpointerdown = e => {
  if (e.isPrimary) home.setPointerCapture(e.pointerId);
};

swipe($('#still'), 1, () => $('#photoBack').click(),
  () => document.body.classList.toggle('photo-clean'));

const operations = {
  '+': (a,b) => a+b, '−': (a,b) => a-b,
  '×': (a,b) => a*b, '÷': (a,b) => a/b
};
let value = '0', accumulator, operator, repeat, fresh = true;
let equation = '', grouping = true;
const historyKey = 'default-apps.calculator.history';
let records = [];
try {
  const saved = JSON.parse(localStorage.getItem(historyKey));
  if (Array.isArray(saved)) records = saved.filter(r => typeof r?.equation === 'string' &&
    typeof r.value === 'string' && Number.isFinite(r.date)).slice(0,50);
} catch { /* Keep history in memory when device storage is unavailable. */ }
function updateHistorySettings(confirming = false) {
  const count = records.length;
  $('#historyCount').textContent = count ? count + (count === 1 ? ' calculation' : ' calculations') : 'No calculations in History';
  $('#deleteHistory').disabled = !count;
  $('#deleteHistory').hidden = confirming;
  $('#confirmHistory').hidden = !confirming;
}
updateHistorySettings();
$('#preferences').addEventListener('close', () => updateHistorySettings());
$('#deleteHistory').onclick = () => updateHistorySettings(true);
$('#cancelHistory').onclick = () => updateHistorySettings();

function saveHistory() {
  updateHistorySettings();
  try {
    if (records.length) localStorage.setItem(historyKey,JSON.stringify(records));
    else localStorage.removeItem(historyKey);
  }
  catch { /* In-memory calculations still work. */ }
}
const operationsIcons = {
  '⌫':'M10 3H20Q22 3 22 5V19Q22 21 20 21H10Q8 21 7 20L1 13Q0 12 1 11L7 4Q8 3 10 3ZM10 8L18 16M18 8L10 16',
  '±':'M5 22L19 2M2 7H8M5 4V10M16 18H22',
  '÷':'M3 12H21M11.3 5.5a.7 .7 0 1 0 1.4 0a.7 .7 0 1 0-1.4 0M11.3 18.5a.7 .7 0 1 0 1.4 0a.7 .7 0 1 0-1.4 0',
  '×':'M5 5L19 19M19 5L5 19','−':'M3 12H21','+':'M3 12H21M12 3V21','=':'M5 8H19M5 16H19'
};
function grouped(raw) {
  if (!grouping || raw.includes('e')) return raw;
  return raw.replace(/^(-?)([0-9]+)/, (_, sign, digits) =>
    sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ','));
}
function format(n) {
  return Number.isFinite(n) ? String(Number(n.toPrecision(12))) : 'Error';
}
// First equals establishes the subtotal. The final equals uses the normal calculator.
let forcePlan = null, entered = 0, remainder = null;
// A native watch can finish starting after Calculator has already closed.
let volumeWatch;
function stopVolumeTrigger() {
  const previous = volumeWatch;
  volumeWatch = null;
  previous?.handle?.stop();
}
function activateRemainder() {
  if (active !== 'calc' || !forcePlan || transition || remainder || value === 'Error' ||
      document.querySelector('dialog[open], #calc :popover-open')) return;
  // A trailing operator has already committed the subtotal. Don't repeat it.
  const pending = operator && fresh;
  if (pending) value = String(accumulator);
  else if (operator) calculate('=', true);
  if (value === 'Error') return;
  if (!remainder) prepareRemainder();
  if (!remainder) return;
  if (pending) {
    if (operator === remainder.sign) {
      beginRemainderEntry();
    } else {
      operator = null;
    }
    drawCalc();
  }
  reportCalculation();
}
async function syncVolumeTrigger() {
  if (active !== 'calc' || (!forcePlan?.volume && !AuraKit.isAppClip)) return stopVolumeTrigger();
  if (volumeWatch) return;
  const watch = volumeWatch = {};
  try {
    watch.handle = await AuraKit.volumeButtons.onDown(() => {
      if (watch !== volumeWatch) return;
      if (AuraKit.isAppClip && !forcePlan) useClipDefault();
      activateRemainder();
    }, {keepVolume:true});
    if (watch !== volumeWatch) watch.handle.stop();
  } catch {
    if (watch !== volumeWatch) return;
    volumeWatch = null;
    window.dispatchEvent(new Event('volumeTriggerUnavailable'));
  }
}
function resetRemainder() {
  entered = 0;
  remainder = null;
  $('#calc').style.cursor = '';
  delete $('#appTime').dataset.hint;
  $('#appTime').textContent = $('#statusTime').textContent;
}
function updateHint() {
  if (!forcePlan.peek) return;
  const left = remainder.parts.length - remainder.index;
  const hour = new Date().getHours() % 12 || 12;
  const hint = hour + (remainder.sign === '+' ? ';' : '.') + String(left).padStart(2,'0');
  $('#appTime').dataset.hint = hint;
  $('#appTime').textContent = hint;
}
function beginRemainderEntry() {
  remainder.entering = true;
  $('#calc').style.cursor = 'pointer';
}
function notifyRemainder() {
  if (AuraKit.isBrowser) AuraKit.haptics.buzz(0.85);
}
function prepareRemainder() {
  const timed = forcePlan.pattern && dateTimeTotal(forcePlan.pattern);
  const target = timed ? timed.target : forcePlan.target;
  const subtotal = Number(value);
  const sign = subtotal > target ? '−' : '+';
  const amount = format(Math.abs(target - subtotal));
  // Never substitute a result when the difference exceeds display precision.
  if (amount.includes('e') || format(operations[sign](subtotal,Number(amount))) !== String(target)) return;
  if (timed) scheduleTimeCues(timed.date, forcePlan.cues);
  remainder = {subtotal, sign, parts:amount.match(/\.?\d/g), index:0, entering:false};
  updateHint();
  if (AuraKit.isAppClip) window.dispatchEvent(new Event('remainderReady'));
  else notifyRemainder();
}
document.addEventListener('click', event => {
  if (active !== 'calc' || !remainder?.entering || $('#preferences').open || transition) return;
  if (event.target.closest('#stopLive')) return;
  if (remainder.index === remainder.parts.length && event.target.closest('button[aria-label="="]')) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (remainder.index === remainder.parts.length) return;
  value = remainder.parts.slice(0,++remainder.index).join('');
  fresh = false;
  updateHint();
  drawCalc();
  reportCalculation();
}, true);

const zodiac = $('#zodiac');
const signPeek = $('#signPeek');
const display = $('#calc output');
const fieldTypes = Array.from({length:10}, (_, index) => {
  const label = document.createElement('label');
  label.textContent = 'Field ' + (index + 1);
  const select = document.createElement('select');
  select.id = 'calcField' + (index + 1);
  select.add(new Option('—', ''));
  select.add(new Option('Number', 'number'));
  select.add(new Option('Zodiac (MMDD)', 'zodiac'));
  label.htmlFor = select.id;
  const control = document.createElement('span');
  control.append(select);
  const name = document.createElement('input');
  name.type = 'text';
  name.id = 'fieldName' + (index + 1);
  name.placeholder = 'Number';
  name.maxLength = 24;
  name.setAttribute('aria-label', 'Field ' + (index + 1) + ' name');
  const row = document.createElement('div');
  row.append(label, control);
  control.append(name);
  $('#fieldList').append(row);
  return select;
});
function updateFields() {
  fieldTypes.forEach((field, i) => {
    $('#fieldName' + (i+1)).hidden = field.value !== 'number';
  });
  const configured = fieldTypes.filter(field => field.value);
  $('#anyDate').hidden = configured.length > 0;
  $('#fieldOptions summary').textContent = configured.length
    ? 'Configure fields (' + configured.length + ')' : 'Configure fields';
}
for (const field of fieldTypes) field.onchange = updateFields;

// Keep typed operands separate from running totals, repeated equals and forced digits.
const operands = [];
let slot = 0, typing = false;
function fieldType(index) {
  if (!$('#anyDate').hidden && zodiac.checked) return 'zodiac';
  return fieldTypes[index]?.value;
}
const performanceKey = 'default-apps.calculator.performances';
let routines = [], currentRoutine = null;
try {
  const saved = JSON.parse(localStorage.getItem(performanceKey));
  if (Array.isArray(saved)) routines = saved.filter(r => r && typeof r.fields === 'string' && Number.isFinite(r.date));
} catch { /* Continue in memory. */ }

function saveClipPerformance(record) {
  if (!record || typeof record.id !== 'string' || !/^[a-f0-9]{32}$/i.test(record.id) ||
      !Number.isFinite(record.date) || typeof record.fields !== 'string' || record.fields.length > 3000 ||
      typeof record.total !== 'string' || !record.total || !Number.isFinite(Number(record.total))) return;
  const {id, date, fields, total} = record;
  const previous = routines.findIndex(item => item.clipId === id);
  if (previous >= 0) routines.splice(previous, 1);
  routines.unshift({clipId:id, date, fields, total});
  savePerformances();
}

function renderPerformances() {
  const list = $('#performances');
  list.replaceChildren();
  if (!routines.length) list.textContent = 'No performances yet';
  for (const routine of routines) {
    const entry = document.createElement('details');
    const title = document.createElement('summary');
    const info = document.createElement('p');
    const remove = document.createElement('button');
    title.textContent = (routine.clipId ? 'App Clip · ' : '') + new Date(routine.date).toLocaleString() + ' · ' + grouped(routine.total);
    info.textContent = routine.fields;
    remove.type = 'button';
    remove.textContent = 'Delete performance';
    remove.onclick = () => {
      if (!confirm('Delete this performance?')) return;
      routines.splice(routines.indexOf(routine), 1);
      if (currentRoutine === routine) currentRoutine = null;
      savePerformances();
    };
    entry.append(title, info, remove);
    list.append(entry);
  }
}
function savePerformances() {
  try {
    localStorage.setItem(performanceKey, JSON.stringify(routines));
    $('#performanceWarning').hidden = true;
  } catch {
    $('#performanceWarning').hidden = false;
  }
  renderPerformances();
}
renderPerformances();

function trackEntry(key) {
  if (key === 'AC' || value === 'Error' || (fresh && !operator && /[0-9.]/.test(key))) {
    currentRoutine = null;
    operands.length = 0;
    slot = 0;
    typing = false;
  }
  if (remainder?.entering) return;
  if (/[0-9.]/.test(key)) {
    typing = true;
  } else if (key === 'C') {
    operands.length = Math.min(slot, operands.length);
    typing = false;
  } else if (key === '⌫') {
    if (fresh && operator && slot === 1) {
      slot = 0;
      typing = true;
    }
  } else if (operations[key] || key === '=') {
    if (typing) slot++;
    typing = false;
  }
}
function peekFields(all = false) {
  const lines = [];
  for (let i = 0; i < operands.length; i++) {
    const type = fieldType(i);
    if (!operands[i] || (!all && !type)) continue;
    if (all) {
      const name = type === 'number' && $('#fieldName' + (i+1)).value.trim();
      const sign = type === 'zodiac' && zodiacSign(operands[i]);
      lines.push([name || 'Field ' + (i+1), operands[i], sign].filter(Boolean).join(' · '));
      continue;
    }
    const text = type === 'zodiac' ? zodiacSign(operands[i]) : operands[i];
    if (text) lines.push({number:i+1, name:type === 'number' ? $('#fieldName' + (i+1)).value.trim() : '', text});
  }
  if (all) return lines.join('\n');
  if (!$('#anyDate').hidden) return zodiac.checked ? zodiacSign(operands.at(-1) || '') : '';
  return lines.map(({number, name, text}) => {
    const label = name || (lines.length > 1 ? number : '');
    return label ? label + ' · ' + text : text;
  }).join('   ');
}
function zodiacSign(digits) {
  if (digits.length === 3) digits = '0' + digits;
  if (!/^\d{4}$/.test(digits)) return '';
  const month = Number(digits.slice(0,2)), day = Number(digits.slice(2));
  const days = [31,29,31,30,31,30,31,31,30,31,30,31];
  if (!days[month-1] || day < 1 || day > days[month-1]) return 'Invalid date';
  const starts = [20,19,21,20,21,21,23,23,23,23,22,22];
  const signs = ['Capricorn','Aquarius','Pisces','Aries','Taurus','Gemini',
    'Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius'];
  return signs[(day < starts[month-1] ? month-1 : month) % 12];
}
function hideSign() { signPeek.hidden = true; }
for (const area of [display, $('#fieldPeekArea')]) {
  area.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return;
    const all = area !== display;
    if (!all && remainder?.entering) return;
    const info = all ? peekFields(true) || routines[0]?.fields : peekFields();
    if (!info) return;
    area.setPointerCapture(e.pointerId);
    signPeek.textContent = info;
    signPeek.hidden = false;
  };
  area.onpointerup = area.onpointercancel = area.onlostpointercapture = hideSign;
}
window.addEventListener('blur',hideSign);
zodiac.onchange = hideSign;

function press(key) {
  if (key === 'AC') clearTimeCues();
  hideSign();
  if (key === '0' && fresh && !operator && value === '0' && !equation) return;
  const finishingForce = remainder?.entering;
  const completing = key === '=' && (typing || finishingForce || !currentRoutine);
  trackEntry(key);
  applyKey(key);
  if (completing && value !== 'Error') {
    const fields = peekFields(true);
    if (fields) {
      // A subtotal and its forced finish belong to the same routine.
      if (!currentRoutine) {
        currentRoutine = {fields, date:Date.now(), id:Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,'0')).join('')};
        routines.unshift(currentRoutine);
      }
      if (!finishingForce) currentRoutine.fields = fields;
      currentRoutine.total = value;
      savePerformances();
    }
  }
  if (typing && slot < fieldTypes.length) operands[slot] = fresh ? '' : value;
}

function applyKey(key) {
  if (remainder && !remainder.entering && key === remainder.sign) {
    beginRemainderEntry();
  } else if (remainder || key === 'AC' || value === 'Error') {
    resetRemainder();
  }
  if (key === 'AC' || value === 'Error') {
    value = '0';
    equation = '';
    operator = repeat = null;
    fresh = true;
    if (!/[0-9.]/.test(key)) return;
  }
  if (key === 'C') {
    value = '0';
    fresh = true;
    return;
  }
  if (key === '⌫') {
    if (fresh && operator) {
      entered = Math.max(0,entered-1);
      value = String(accumulator);
      operator = null;
    } else if (!value.includes('e')) {
      value = value.slice(0,-1);
      if (!value || value === '-') value = '0';
    } else value = '0';
    equation = '';
    repeat = null;
    fresh = value === '0';
    return;
  }
  if (key !== '=') equation = '';
  if (/[0-9.]/.test(key)) {
    if (fresh) value = '0';
    repeat = null;
    fresh = false;
    if (key === '.') {
      if (!value.includes('.') && !value.includes('e')) value += '.';
    } else if (value.length < 12 && !value.includes('e')) {
      value = value === '0' ? key : value + key;
    }
  } else if (key === '±' || key === '%') {
    const relative = operator === '+' || operator === '−';
    value = format(key === '±' ? -Number(value) : Number(value) * (relative ? accumulator : 1) / 100);
    fresh = false;
    repeat = null;
  } else if (key === '=') {
    const count = entered + (fresh ? 0 : 1);
    entered = 0;
    if (operator) repeat = {operator, operand: Number(value)};
    if (repeat) {
      const left = operator ? accumulator : Number(value);
      const right = repeat.operand;
      equation = String(left) + repeat.operator + (right < 0 ? '(' + right + ')' : right);
      value = format(operations[repeat.operator](left, right));
      if (value !== 'Error') {
        records.unshift({equation,value,date:Date.now()});
        records.length = Math.min(records.length,50);
        saveHistory();
      }
    }
    operator = null;
    fresh = true;
    if (forcePlan && !forcePlan.volume && count && (!forcePlan.after || count === forcePlan.after)) prepareRemainder();
  } else {
    if (operator && !fresh) value = format(operations[operator](accumulator, Number(value)));
    if (value === 'Error') return;
    accumulator = Number(value);
    if (forcePlan && !fresh && !remainder) entered++;
    operator = key;
    repeat = null;
    fresh = true;
  }
}
function fitLine(el, text) {
  el.textContent = text;
  el.style.fontSize = '';
  if (el.clientWidth && el.scrollWidth > el.clientWidth)
    el.style.fontSize = Math.floor(parseFloat(getComputedStyle(el).fontSize)*el.clientWidth/el.scrollWidth)+'px';
}
function drawCalc() {
  const pending = operator && value !== 'Error';
  const prefix = pending ? grouped(String(accumulator)) + operator : '';
  fitLine($('#expression'), groupedEquation(equation));
  const literal = typing && fieldType(slot) === 'zodiac' && /^\d{1,4}$/.test(value);
  const operand = literal ? value : pending && value.startsWith('-') ? '(' + grouped(value) + ')' : grouped(value);
  fitLine($('#calc output'), prefix + (pending && fresh ? '' : operand));
  $('#keys').children[1].textContent = fresh || value === 'Error' ? 'AC' : 'C';
}
function calculate(key, subtotalOnly = false) {
  const finished = key === '=' && remainder?.entering ? remainder : null;
  press(key);
  drawCalc();
  if (!subtotalOnly) reportCalculation(key, finished);
}
function reportCalculation(key, finished) {
  if (active !== 'calc') return;
  const complete = key === '=' && !remainder && currentRoutine && value !== 'Error';
  const lines = complete ? [
    'Routine complete · ' + new Date().toLocaleTimeString(),
    currentRoutine.fields,
    finished && 'Subtotal · ' + grouped(String(finished.subtotal)),
    finished ? 'Remainder · ' + finished.sign + grouped(finished.parts.join('')) : groupedEquation(equation),
    'Total · ' + grouped(value)
  ] : [
    peekFields(true),
    groupedEquation(equation),
    $('#calc output').textContent,
    remainder && 'Remainder · ' + remainder.sign + remainder.parts.join('')
  ];
  window.dispatchEvent(new CustomEvent('calculatorEntry', {detail:{
    text:key === 'AC' ? '' : lines.filter(Boolean).join('\n'),
    complete:!!complete,
    performance:complete ? {
      id:currentRoutine.id, date:currentRoutine.date, total:value,
      fields:lines.slice(1,-1).filter(Boolean).join('\n')
    } : null
  }}));
}
for (const key of '⌫ AC % ÷ 7 8 9 × 4 5 6 − 1 2 3 + ± 0 . ='.split(' ')) {
  const button = document.createElement('button');
  if (operationsIcons[key]) {
    button.setAttribute('aria-label', key === '⌫' ? 'Backspace' : key);
    button.innerHTML = '<svg viewBox="0 0 24 24"><path d="'+operationsIcons[key]+'"/></svg>';
  } else button.textContent = key;
  button.onclick = () => calculate(key === 'AC' ? button.textContent : key);
  $('#keys').append(button);
}
function setGrouping(on) {
  grouping = on;
  $('#grouping').textContent = 'Thousands separators' + (grouping ? ' ✓' : '');
  drawCalc();
}
$('#grouping').onclick = () => {
  setGrouping(!grouping);
  $('#calcOptions').hidePopover();
};
function groupedEquation(text) {
  return text.replace(/-?\d+(?:\.\d*)?(?:e[+-]?\d+)?/g, grouped);
}
const historySheet = $('#calcHistory');
historySheet.innerHTML = `
    <div id="historyBar">
      <button id="editHistory">Edit</button>
      <button id="clearHistory" hidden>Clear All</button>
      <button id="closeHistory" aria-label="Close history" popovertarget="calcHistory" popovertargetaction="hide"><svg viewBox="0 0 24 24"><path d="M5 5L19 19M19 5L5 19"/></svg></button>
    </div>
    <div id="entries"></div>
`;
let editingHistory = false;
function renderHistory() {
  const entries = $('#entries');
  const today = new Date(), yesterday = new Date();
  yesterday.setDate(today.getDate()-1);
  if (!records.length) editingHistory = false;
  $('#editHistory').textContent = editingHistory ? 'Done' : 'Edit';
  $('#editHistory').disabled = !records.length;
  $('#clearHistory').hidden = !editingHistory;
  entries.classList.toggle('editing', editingHistory);
  entries.replaceChildren();
  if (!records.length) {
    const empty = document.createElement('p');
    empty.textContent = 'No calculations yet';
    entries.append(empty);
  }
  let previous;
  for (const record of records) {
    const date = new Date(record.date);
    const day = date.toDateString();
    if (day !== previous) {
      const heading = document.createElement('h2');
      heading.textContent = day === today.toDateString() ? 'Today' :
        day === yesterday.toDateString() ? 'Yesterday' : date.toLocaleDateString(undefined,{dateStyle:'medium'});
      entries.append(heading);
      previous = day;
    }
    const row = document.createElement('button');
    const lines = document.createElement('span');
    const expression = document.createElement('small');
    expression.textContent = groupedEquation(record.equation);
    lines.append(expression,grouped(record.value));
    row.append(lines);
    if (editingHistory) row.setAttribute('aria-label','Delete ' + record.equation);
    row.onclick = () => {
      if (editingHistory) {
        records.splice(records.indexOf(record),1);
        saveHistory();
        renderHistory();
        return;
      }
      press('AC');
      ({value,equation} = record);
      drawCalc();
      historySheet.hidePopover();
    };
    entries.append(row);
  }
}
historySheet.onbeforetoggle = e => {
  if (e.newState !== 'open') return;
  editingHistory = false;
  renderHistory();
  $('#entries').scrollTop = 0;
};
$('#editHistory').onclick = () => { editingHistory = !editingHistory; renderHistory(); };
function clearCalculationHistory() {
  records.length = 0;
  saveHistory();
  renderHistory();
}
$('#confirmDeleteHistory').onclick = clearCalculationHistory;
$('#clearHistory').onclick = () => {
  if (confirm('Clear all calculation history?')) clearCalculationHistory();
};
const historyBar = $('#historyBar');
historyBar.onpointerdown = e => {
  if (!e.isPrimary || e.target.closest('button')) return;
  const start = e.clientY;
  let offset = 0;
  historyBar.setPointerCapture(e.pointerId);
  historyBar.onpointermove = move => {
    if (move.pointerId !== e.pointerId) return;
    offset = Math.max(0,move.clientY-start);
    historySheet.style.translate = '0 '+offset+'px';
  };
  historyBar.onlostpointercapture = () => {
    historyBar.onpointermove = null;
    if (offset > 70) historySheet.hidePopover();
    historySheet.style.translate = '';
  };
};
window.addEventListener('resize', () => { if (active === 'calc') drawCalc(); });

// Aura reports keyboard geometry in the top-level web view.
AuraKit.keyboard.watch().catch(() => {});
window.addEventListener('message', event => {
  if (event.source === $('#notes').contentWindow && event.data === 'notes:home' && active === 'notes') shrinkHome();
});
