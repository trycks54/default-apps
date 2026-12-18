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

// Track both fingers independently so a pinch or a single scrolling finger cannot open settings.
function installSettingsSwipe(enabled, openPreferences) {
  let starts;
  document.addEventListener('touchstart', e => {
    starts = null;
    if (!enabled() || e.touches.length !== 2 || document.querySelector('dialog[open]')) return;
    starts = new Map(Array.from(e.touches, t => [t.identifier, [t.clientX,t.clientY]]));
    if (e.cancelable) e.preventDefault();
  }, {capture:true, passive:false});
  document.addEventListener('touchmove', e => {
    if (!starts || e.touches.length !== 2) return;
    if (e.cancelable) e.preventDefault();
    if (Array.from(e.touches).every(t => {
      const [x,y] = starts.get(t.identifier);
      return t.clientY-y > Math.max(60,Math.abs(t.clientX-x));
    })) {
      starts = null;
      if (enabled()) openPreferences();
    }
  }, {capture:true, passive:false});
  for (const type of ['touchend','touchcancel']) document.addEventListener(type, () => { starts = null; }, true);
}
