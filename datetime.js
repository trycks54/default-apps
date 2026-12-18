'use strict';

// Resolve against local time once per activation, including calendar rollovers.
function dateTimeTotal(pattern, now = Date.now()) {
  const match = /^([dMyHhms0-9]+)(?:([+-]\d{1,8}))?$/.exec(pattern);
  if (!match) return null;
  const date = new Date(now + Number(match[2] || 0) * 1000);
  const hour = date.getHours();
  const fields = {d:date.getDate(), M:date.getMonth()+1, yyyy:date.getFullYear(),
    yy:date.getFullYear()%100, H:hour, h:hour%12 || 12, mm:date.getMinutes(), ss:date.getSeconds()};
  let digits = '', width = 0;
  for (const token of match[1].match(/d+|M+|y+|H+|h+|m+|s+|\d+/g)) {
    if (/^\d/.test(token)) {
      digits += token;
      width += token.length;
      continue;
    }
    const key = /^(dd|MM|HH|hh)$/.test(token) ? token[0] : token;
    if (!(key in fields)) return null;
    digits += String(fields[key]).padStart(token.length,'0');
    width += Math.max(2,token.length);
  }
  if (width > 12 || !/[dMyHhms]/.test(match[1])) return null;
  return {target:Number(digits), date};
}

let cueTimers = [];
function clearTimeCues() {
  cueTimers.forEach(clearTimeout);
  cueTimers = [];
}
function scheduleTimeCues(date, offsets) {
  clearTimeCues();
  const minute = Math.floor(date.getTime()/60000)*60000;
  for (const seconds of new Set(offsets)) {
    const delay = minute + seconds*1000 - Date.now();
    if (delay >= 0 && delay <= 2147483647) cueTimers.push(setTimeout(() => {
      if (active === 'calc' && !document.hidden) AuraKit.haptics.tap('medium');
    }, delay));
  }
}
