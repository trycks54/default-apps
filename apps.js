'use strict';
const $ = selector => document.querySelector(selector);
const camera = setupCamera();
const home = $('#homeButton');

function show(app) {
  $('#homeScreen').hidden = !!app;
  $('#calc').hidden = app !== 'calc';
  $('#camera').hidden = app !== 'camera';
  home.hidden = !app;
  document.body.classList.toggle('app-open', !!app);
  if (app === 'camera') camera.open();
  else camera.close();
}

$('#openCalculator').onclick = () => show('calc');
$('#openCamera').onclick = () => show('camera');
home.onclick = () => show();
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
swipe(home, -1, () => show());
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
