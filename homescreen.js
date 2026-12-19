'use strict';

function setupHomeEditor(openLauncher, launchURL) {
  const key = 'default-apps.homeLayout.v1';
  const homeScreen = $('#homeScreen'), editor = $('#homeEditor'), preview = $('#homePreview');
  const layout = document.createElement('div');
  layout.className = 'homeLayout';
  layout.id = 'personalHome';
  homeScreen.prepend(layout);
  // The original artwork is a 1290 × 2796 screenshot. Coordinates below
  // use its 249-wide reference grid, including the four dock positions.
  const names = ['GCash','Blackmagic Cam','Notes','Calculator','Facebook','Photos',
    'Instagram','YouTube','Messenger','Music','Clock','Messages','Phone','Brave','Gmail','Camera'];
  const controls = {2:'openNotes',3:'openCalculator',5:'openPhotos',10:'openClock',12:'openPhone',15:'openCamera'};
  const positions = [0,1,4,5,8,9,12,13,16,17,20,21,24,25,26,27];
  function defaults() {
    const slots = Array(28).fill(null);
    positions.forEach((slot,id) => slots[slot] = {id,name:names[id]});
    return {slots};
  }
  let saved, draft, selected, busy = false;
  try {
    const data = JSON.parse(localStorage.getItem(key));
    if (data?.slots?.length === 28 && Array.isArray(data.slots)) saved = data;
  } catch {}
  const left = slot => 7.8 + slot%4 * 22.85;
  const top = slot => slot >= 24 ? 88.9 : 9 + Math.floor(slot/4)*11.4;
  function position(node, slot) {
    node.style.left = left(slot) + '%';
    node.style.top = top(slot) + '%';
  }
  function paint(container, data, editing) {
    container.replaceChildren();
    container.style.backgroundImage = data.wallpaper ? 'url("'+data.wallpaper+'")' : '';
    data.slots.forEach((item,slot) => {
      const control = controls[item?.id];
      const tile = document.createElement(editing || item?.target ? 'button' : 'div');
      tile.className = 'homeTile';
      tile.dataset.slot = slot;
      position(tile,slot);
      if (editing) {
        tile.setAttribute('aria-label',item?.name || 'Empty position '+(slot+1));
        tile.setAttribute('aria-pressed',String(selected === slot));
        tile.onclick = () => select(slot);
      }
      if (!item) {
        if (editing) container.append(tile);
        return;
      }
      const art = document.createElement('span');
      if (item.image) art.style.backgroundImage = 'url("'+item.image+'")';
      else if (item.target) {
        art.textContent = Array.from(item.name)[0].toUpperCase();
        art.className = 'initial';
      } else {
        const dock = item.id >= 12;
        const x = 19.5 + item.id%(dock ? 4 : 2)*56.9;
        const y = dock ? 481.5 : 49 + Math.floor(item.id/2)*61.6;
        // Mask notification badges baked into the original screenshot.
        const mask = [11,12,14].includes(item.id) ? 'radial-gradient(circle at 100% 0,#202022 29%,transparent 32%),' : '';
        art.style.background = mask + 'url(home.png?v=clock1) '+(100*x/210)+'% '+(100*y/501)+'% / 638.46% 1384.62%';
      }
      const label = document.createElement('b');
      label.textContent = item.name;
      tile.append(art,label);
      if (slot >= 24) label.hidden = true;
      if (!editing && control) {
        const button = $('#'+control);
        position(button,slot);
        button.classList.add('placedIcon');
        button.classList.toggle('customArt',!!item.image);
      }
      if (!editing && item.target) {
        tile.setAttribute('aria-label',item.name);
        tile.onclick = () => {
          const url = launchURL(item.target);
          if (url) location.assign(url);
        };
      }
      container.append(tile);
    });
  }
  function render(data = saved) {
    document.body.classList.toggle('personalized',!!data);
    layout.hidden = !data;
    if (data) paint(layout,data,false);
    else {
      layout.replaceChildren();
      layout.style.backgroundImage = '';
      for (const button of homeScreen.querySelectorAll('.placedIcon')) {
        button.classList.remove('placedIcon','customArt');
        button.style.removeProperty('left');
        button.style.removeProperty('top');
      }
    }
  }
  function commitLayout(data) {
    const next = JSON.stringify(data);
    if (next === JSON.stringify(defaults())) {
      localStorage.removeItem(key);
      saved = null;
    } else {
      localStorage.setItem(key,next);
      saved = data;
    }
    render();
  }

  // Hit-test the original flat artwork as well as customized layouts.
  function slotAt(box, x, y, dropping) {
    const px = 100*(x-box.left)/box.width, py = 100*(y-box.top)/box.height;
    for (let slot=0; slot<28; slot++) {
      const dx = Math.abs(px-left(slot)-7.9), dy = Math.abs(py-top(slot)-4.6);
      if (dx <= (dropping ? 11.425 : 8.5) && dy <= (dropping ? 5.7 : 5)) return slot;
    }
    return -1;
  }
  let drag, suppressTap = false;
  function finish(move) {
    const current = drag;
    if (!current) return;
    drag = null;
    clearTimeout(current.timer);
    if (!current.tile) return;
    suppressTap = true;
    homeScreen.classList.remove('draggingIcons');
    const {from,to,data} = current;
    if (move && to >= 0 && from !== to) {
      const slots = data.slots;
      [slots[from],slots[to]] = [slots[to],slots[from]];
      try {
        commitLayout(data);
        return;
      } catch {
        alert('Could not save the icon layout. Check browser storage.');
      }
    }
    render();
  }
  homeScreen.addEventListener('pointerdown', event => {
    suppressTap = false;
    if (!event.isPrimary || drag) return finish(false);
    if (event.button !== 0 || event.target.closest('#openReceiver')) return;
    const box = homeScreen.getBoundingClientRect();
    const {clientX:x,clientY:y,pointerId:id} = event;
    const from = slotAt(box,x,y,false);
    const data = saved || defaults();
    if (!data.slots[from]) return;
    drag = {box,x,y,id,from,to:from};
    drag.timer = setTimeout(() => {
      if (homeScreen.hidden || homeScreen.inert || document.querySelector('dialog[open]')) return finish(false);
      homeScreen.setPointerCapture(id);
      drag.data = {...data, slots:data.slots.slice()};
      if (!saved) render(data);
      drag.tile = layout.querySelector('[data-slot="'+from+'"]');
      drag.tile.classList.add('lifted');
      homeScreen.classList.add('draggingIcons');
    },500);
  });
  window.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX-drag.x, dy = event.clientY-drag.y;
    if (!drag.tile) {
      if (Math.hypot(dx,dy)>10) finish(false);
      return;
    }
    const {tile,box,from} = drag;
    tile.style.transform = 'translate('+dx+'px,'+dy+'px) scale(1.12)';
    const to = slotAt(box,event.clientX,event.clientY,true);
    if (to === drag.to) return;
    const previous = layout.querySelector('.displaced');
    if (previous) {
      position(previous,drag.to);
      previous.classList.remove('displaced');
    }
    drag.to = to;
    const target = layout.querySelector('[data-slot="'+to+'"]');
    if (target && target !== tile) {
      target.classList.add('displaced');
      position(target,from);
    }
  });
  window.addEventListener('pointerup', e => { if (drag?.id === e.pointerId) finish(true); });
  window.addEventListener('pointercancel', e => { if (drag?.id === e.pointerId) finish(false); });
  window.addEventListener('blur', () => finish(false));
  homeScreen.addEventListener('contextmenu', e => e.preventDefault());
  homeScreen.addEventListener('click', event => {
    if (!suppressTap || !event.detail) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    suppressTap = false;
  },true);

  function refresh() {
    paint(preview,draft,true);
    const item = draft.slots[selected];
    $('#iconActions').hidden = !item;
    $('#selectedName').textContent = item?.name || '';
    $('#editShortcut').hidden = $('#deleteShortcut').hidden = !item?.target;
    $('#clearIcon').disabled = !item?.image;
    $('#clearWallpaper').disabled = !draft.wallpaper;
    $('#addHomeIcon').disabled = !draft.slots.includes(null);
    $('#editHint').textContent = item ? 'Tap a position to move or swap, or change the icon below.' :
      'Select an icon, then tap another position to move or swap.';
    $('#editMessage').textContent = '';
  }
  function select(slot) {
    if (busy) return;
    const slots = draft.slots;
    if (slots[selected]) {
      [slots[selected],slots[slot]] = [slots[slot],slots[selected]];
      selected = null;
    } else selected = slot;
    refresh();
  }
  $('#editHome').onclick = () => {
    draft = saved ? structuredClone(saved) : defaults();
    selected = null;
    refresh();
    editor.showModal();
    editor.scrollTop = 0;
  };
  $('#cancelHome').onclick = () => editor.close();
  $('#saveHome').onclick = () => {
    if (busy) return;
    try {
      commitLayout(draft);
      editor.close();
    } catch {
      $('#editMessage').textContent = 'Could not save. Try a smaller image or free up browser storage.';
    }
  };
  $('#resetHome').onclick = () => { draft = defaults(); selected = null; refresh(); };
  $('#clearWallpaper').onclick = () => { delete draft.wallpaper; refresh(); };
  $('#clearIcon').onclick = () => { delete draft.slots[selected].image; refresh(); };
  $('#deleteShortcut').onclick = () => { draft.slots[selected] = null; selected = null; refresh(); };
  function shortcut(slot) {
    const item = draft.slots[slot];
    openLauncher({...item, save(name,target) {
      draft.slots[slot] = {...item,name,target};
      selected = slot;
      refresh();
    }});
  }
  $('#addHomeIcon').onclick = () => shortcut(selected != null && !draft.slots[selected] ? selected : draft.slots.indexOf(null));
  $('#editShortcut').onclick = () => shortcut(selected);
  function pickImage(wallpaper) {
    const input = $('#homeImage'), owner = draft, target = wallpaper ? draft : draft.slots[selected];
    input.value = '';
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      busy = $('#saveHome').disabled = true;
      try {
        const image = new Image();
        image.src = url;
        await image.decode();
        const canvas = document.createElement('canvas');
        const scale = Math.min(1,(wallpaper ? 1800 : 240)/Math.max(image.width,image.height));
        canvas.width = Math.max(1,Math.round(image.width*scale));
        canvas.height = Math.max(1,Math.round(image.height*scale));
        canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
        target[wallpaper ? 'wallpaper' : 'image'] = canvas.toDataURL(wallpaper ? 'image/jpeg' : 'image/png',.84);
        if (draft === owner) refresh();
      } catch {
        $('#editMessage').textContent = 'Unable to read that image. Try a JPEG or PNG.';
      } finally {
        URL.revokeObjectURL(url);
        busy = $('#saveHome').disabled = false;
      }
    };
    input.click();
  }
  $('#pickHomeWallpaper').onclick = () => pickImage(true);
  $('#pickIcon').onclick = () => pickImage(false);
  render();
}
