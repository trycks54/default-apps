'use strict';
const $ = selector => document.querySelector(selector);
const camera = setupCamera();
const home = $('#homeButton');

const icons = {calc:'#openCalculator', camera:'#openCamera', notes:'#openNotes', phone:'#openPhone'};
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let transition, active;
function show(app) {
  transition?.cancel();
  transition = null;
  $('#homeScreen').inert = false;
  document.body.classList.remove('app-transition');
  $('#homeScreen').hidden = !!app;
  if (active === "notes" && !app) $("#notes").contentWindow.postMessage("notes:reset", "*");
  // The native keyboard accessory is controlled by the top-level Aura view.
  if (app === 'notes') AuraKit.keyboard.none().catch(() => {});
  else if (active === 'notes') AuraKit.keyboard.restore().catch(() => {});
  active = app;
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
    start = event.clientY;
    element.setPointerCapture(event.pointerId);
  };
  element.onpointerup = event => {
    const distance = event.clientY - start;
    if (distance * direction > 40) action();
    else if (Math.abs(distance) < 8) tap?.();
  };
}
function shrinkHome() {
  if (transition || home.hidden) return;
  if (reduced.matches) return show();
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

// Keep the lower toolbar swipeable without intercepting its taps.
function beginSwipe(e){
  if(!e.isPrimary) return;
    if (e.currentTarget === home) home.setPointerCapture(e.pointerId);
  const track=move=>{
    if(move.pointerId!==e.pointerId) return;
    const rise=e.clientY-move.clientY;
    if(rise>24 && rise>Math.abs(move.clientX-e.clientX)){
      stop();
      shrinkHome();
    }
  };
  function stop(){
    window.removeEventListener('pointermove',track);
    window.removeEventListener('pointerup',stop);
    window.removeEventListener('pointercancel',stop);
  }
  window.addEventListener('pointermove',track);
  window.addEventListener('pointerup',stop);
  window.addEventListener('pointercancel',stop);
}
home.onpointerdown=beginSwipe;
$('.bottombar').addEventListener('pointerdown',beginSwipe);

swipe($('#still'), 1, () => $('#photoBack').click(),
  () => document.body.classList.toggle('photo-clean'));

const operations = {
  '+': (a,b) => a+b, '−': (a,b) => a-b,
  '×': (a,b) => a*b, '÷': (a,b) => a/b
};
let value = '0', accumulator, operator, repeat, fresh = true;
function format(n) {
  return Number.isFinite(n) ? String(Number(n.toPrecision(12))) : 'Error';
}
function press(key) {
  if (key === 'AC' || value === 'Error') {
    value = '0';
    operator = repeat = null;
    fresh = true;
    if (!/[0-9.]/.test(key)) return;
  }
  if (/[0-9.]/.test(key)) {
    if (fresh) value = '0';
    repeat = null;
    fresh = false;
    if (key === '.') {
      if (!value.includes('.') && !value.includes('e')) value += '.';
    } else if (value.length < 12) {
      value = value === '0' ? key : value + key;
    }
  } else if (key === '±' || key === '%') {
    const relative = operator === '+' || operator === '−';
    value = format(key === '±' ? -Number(value) : Number(value) * (relative ? accumulator : 1) / 100);
    fresh = false;
    repeat = null;
  } else if (key === '=') {
    if (operator) repeat = {operator, operand: Number(value)};
    if (repeat) value = format(operations[repeat.operator](operator ? accumulator : Number(value), repeat.operand));
    operator = null;
    fresh = true;
  } else {
    if (operator && !fresh) value = format(operations[operator](accumulator, Number(value)));
    accumulator = Number(value);
    operator = key;
    repeat = null;
    fresh = true;
  }
}
for (const key of 'AC ± % ÷ 7 8 9 × 4 5 6 − 1 2 3 + 0 . ='.split(' ')) {
  const button = document.createElement('button');
  button.textContent = key;
  button.onclick = () => {
    press(key);
    const output = $('output');
    output.textContent = value;
    output.style.fontSize = '';
    while (output.scrollWidth > output.clientWidth && parseFloat(getComputedStyle(output).fontSize) > 10)
      output.style.fontSize = (parseFloat(getComputedStyle(output).fontSize)-2)+'px';
    for (const item of $('#keys').children)
      item.classList.toggle('selected', fresh && operator === item.textContent);
  };
  $('#keys').append(button);
}

// Aura reports keyboard geometry in the top-level web view.
AuraKit.keyboard.watch().catch(() => {});
window.addEventListener('message', event => {
  if (event.source === $('#notes').contentWindow && event.data === 'notes:home' && active === 'notes') shrinkHome();
});
