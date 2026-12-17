'use strict';
{
  const number = document.querySelector('#number');
  const call = document.querySelector('#call');
  const erase = document.querySelector('#erase');
  function update() {
    const digits = number.value.replace(/[^0-9+*#]/g, '').replace(/(?!^)\+/g, '');
    if (digits !== number.value) number.value = digits;
    erase.hidden = !digits;
    if (/\d/.test(digits)) call.href = 'tel:' + digits.replaceAll('#', '%23');
    else call.removeAttribute('href');
    const length = Math.max(1, digits.length);
    number.style.fontSize = `min(${Math.min(10, 150 / length)}vw, 5dvh, ${780 / length}px)`;
  }
  number.oninput = update;
  erase.onclick = () => {
    number.value = number.value.slice(0, -1);
    update();
  };
  const letters = ['', 'ABC', 'DEF', 'GHI', 'JKL', 'MNO', 'PQRS', 'TUV', 'WXYZ', '', '+', ''];
  [...'123456789*0#'].forEach((key, i) => {
    const button = document.createElement('button');
    button.innerHTML = key + '<small>' + letters[i] + '</small>';
    button.setAttribute('aria-label', key);
    let down;
    button.onpointerdown = () => { down = performance.now(); };
    button.onclick = event => {
      if (number.value.length >= number.maxLength) return;
      const plus = key === '0' && !number.value && event.detail && performance.now() - down >= 500;
      number.value += plus ? '+' : key;
      update();
      AuraKit.haptics.tap();
    };
    document.querySelector('#dial').append(button);
  });
}
