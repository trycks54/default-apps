// Observe the bottom of the viewport without laying a transparent button over controls.
function installHomeSwipe(enabled, minimize) {
  let start;
  const inBand = y => innerHeight - y <= Math.min(160, innerHeight * .18);
  const rising = (x,y) => start.y - y > Math.abs(x - start.x);
  window.addEventListener('pointerdown', e => {
    if (!e.isPrimary) { start = null; return; }
    start = enabled() && inBand(e.clientY) && !e.target.closest('dialog,[popover],canvas')
      ? {id:e.pointerId, x:e.clientX, y:e.clientY} : null;
  }, true);

  // Notes has a scrollable document in its own frame. Reserve only upward drags.
  if (window !== parent) {
    window.addEventListener('touchmove', e => {
      if (!start || e.touches.length !== 1) return;
      const touch = e.touches[0];
      if (rising(touch.clientX,touch.clientY) && e.cancelable) e.preventDefault();
    }, {passive:false, capture:true});
  }
  window.addEventListener('pointermove', e => {
    if (start?.id !== e.pointerId || !rising(e.clientX,e.clientY) || start.y - e.clientY <= 24) return;
    start = null;
    // Route release away from the original key so a swipe cannot activate it.
    if (document.body.hasPointerCapture(e.pointerId) || e.buttons)
      document.body.setPointerCapture(e.pointerId);
    minimize();
  }, true);
  function stop(e) {
    if (start?.id === e.pointerId) start = null;
  }
  window.addEventListener('pointerup', stop, true);
  window.addEventListener('pointercancel', stop, true);
}

// Some web views dispatch only pointer events. Both paths share one activation.
function installSettingsSwipe(enabled, openPreferences) {
  let opened = false;
  function track(kind) {
    const points = new Map();
    const touch = kind === 'touch';
    function handle(event) {
      if (!touch && event.pointerType !== 'touch') return;
      const start = event.type === (touch ? 'touchstart' : 'pointerdown');
      const end = event.type === (touch ? 'touchend' : 'pointerup');
      const cancel = event.type.endsWith('cancel');
      const changed = touch ? Array.from(event.changedTouches) : [event];
      const id = point => touch ? point.identifier : point.pointerId;
      if (start && (touch ? event.touches.length === 1 : event.isPrimary)) {
        points.clear();
        opened = false;
      }
      if (cancel || (start && (!enabled() || document.querySelector('dialog[open]')))) {
        points.clear();
        return;
      }
      for (const point of changed) {
        const key = id(point);
        if (start) points.set(key, {x:point.clientX, y:point.clientY});
        const origin = points.get(key);
        if (origin) {
          origin.dx = point.clientX - origin.x;
          origin.dy = point.clientY - origin.y;
        }
      }
      if (points.size === 2 && !opened && enabled()) {
        if (touch && event.cancelable) event.preventDefault();
        const [a,b] = points.values();
        const down = (a.dy + b.dy) / 2;
        if (down >= 36 && Math.min(a.dy,b.dy) >= 12 &&
            down > (Math.abs(a.dx) + Math.abs(b.dx)) / 2) {
          opened = true;
          openPreferences();
        }
      }
      if (end) for (const point of changed) points.delete(id(point));
    }
    for (const suffix of touch ? ['start','move','end','cancel'] : ['down','move','up','cancel']) {
      window.addEventListener(kind + suffix, handle, {capture:true, passive:!touch});
    }
    window.addEventListener('blur', () => points.clear());
  }
  track('touch');
  track('pointer');
}
