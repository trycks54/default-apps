'use strict'
Object.assign(paths,{
 mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8',
 check:'M9 6a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M4 6l1 1 2-3M9 18a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M13 6h9m-9 12h9',
 clip:'M20 11 10 21a5.5 5.5 0 0 1-8-8L13 2a4 4 0 0 1 6 6L9 18a2 2 0 0 1-3-3l8-8',
 draw:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M8 21l1.5-8h5l1.5 8M10 13l2-6 2 6',
 table:'M3 4h18q2 0 2 2v12q0 2-2 2H3q-2 0-2-2V6q0-2 2-2M1 10h22M1 15h22M12 4v16',
 done:'M4 13l6 7L20 4'
})
for(const id of ['lens','mic','new','back','share','done','check','clip','table','draw']) $(id).innerHTML=icon(id)
$('exit').innerHTML=icon('back')
$('compose').innerHTML=icon('new')
$('exit').onclick=()=>parent.postMessage('notes:home','*')

// Only initialize a new library. An existing empty array means the user cleared it.
function starterNotes(){
 return [
  ['Weekend plans','Visit the market',3],['xmas gift list','Wrapping paper',5],['Reading list','Short stories',7],
  ['A quick brown fox jumps over the lazy dog','Typing practice',11],['goat','',14],['apple','banana',19],
  ['Travel ideas','Canada',22],['bike','Check tire pressure',26],['New Note','',38]
 ].map(([title,body,days])=>({title,body,pin:false,date:Date.now()-days*86400000}))
}
function groupFor(n){
 const date=new Date(n.date),today=new Date()
 const midnight=d=>Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())
 const days=(midnight(today)-midnight(date))/86400000
 const group=days<=0?'Today':days===1?'Yesterday':days<=7?'Previous 7 Days':days<=30?'Previous 30 Days':
 date.toLocaleString('en-US',date.getFullYear()===today.getFullYear()?{month:'long'}:{month:'long',year:'numeric'})
 const label=date.toLocaleString('en-US',days<=0?{hour:'numeric',minute:'2-digit'}:days<7?{weekday:'long'}:{dateStyle:'short'})
 return [n.pin?'Pinned':alpha?'A–Z':group,label]
}
paths.folder='M2 6q0-2 2-2h5l3 2h8q2 0 2 2v10q0 2-2 2H4q-2 0-2-2zM2 9h20'
let openRow=null
function reveal(item){
 if(openRow){
  openRow.settle(false)
  openRow.lastChild.inert=true
  openRow.firstChild.setAttribute('aria-expanded','false')
 }
 openRow=item
 if(item){
  item.settle(true)
  item.lastChild.inert=false
  item.firstChild.setAttribute('aria-expanded','true')
 }
}
document.addEventListener('pointerdown',e=>{
 if(openRow&&!openRow.contains(e.target))reveal(null)
})
document.addEventListener('keydown',e=>{if(e.key==='Escape')reveal(null)})
function actionRow(row,n){
 const item=document.createElement('div')
 item.className='noteItem'
 const actions=document.createElement('div')
 actions.className='rowActions'
 actions.inert=true
 for(const [label,symbol,callback] of [
  ['Share','share',shareNote],['Move','folder',moveNote],['Delete','delete',deleteNote]
 ]){
  const button=document.createElement('button')
  button.innerHTML='<span>'+icon(symbol)+'</span>'+label
  button.onclick=()=>{reveal(null);callback(n)}
  actions.append(button)
 }
 item.append(row,actions)
 row.setAttribute('aria-expanded','false')
 row.onkeydown=e=>{
  if(e.key==='ArrowLeft'){reveal(item);actions.firstChild.focus()}
 }
 // The trailing action grows first as the finger uncovers each slot.
 let drag,swiped=false,progress=0,frame
 function paint(position){
  progress=position
  item.style.setProperty('--slide',position)
  item.classList.toggle('sliding',position>0)
 }
 item.settle=open=>{
  cancelAnimationFrame(frame)
  item.classList.toggle('revealed',open)
  const from=progress,target=open?1:0
  if(from===target||matchMedia('(prefers-reduced-motion: reduce)').matches)return paint(target)
  const start=performance.now()
  function step(now){
   const t=Math.min(1,(now-start)/340)
   if(t>=1||!item.isConnected)return paint(target)
   const spring=1-Math.exp(-6*t)*(Math.cos(8*t)+.75*Math.sin(8*t))
   paint(Math.max(0,from+(target-from)*spring))
   frame=requestAnimationFrame(step)
  }
  frame=requestAnimationFrame(step)
 }
 row.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return
  swiped=false
  drag={x:e.clientX,y:e.clientY,id:e.pointerId,width:actions.offsetWidth}
  row.setPointerCapture(e.pointerId)
 }
 row.onpointermove=e=>{
  if(e.pointerId!==drag?.id)return
  const dx=drag.x-e.clientX
  if(!swiped){
   if(Math.abs(dx)<6||Math.abs(dx)<=Math.abs(e.clientY-drag.y))return
   cancelAnimationFrame(frame)
   drag.offset=progress
   swiped=true
  }
  const next=Math.max(0,drag.offset+dx/drag.width)
  paint(next>1?1+.14*(1-Math.exp(1-next)):next)
 }
 row.onpointerup=row.onpointercancel=e=>{
  if(e.pointerId!==drag?.id)return
  if(swiped){
   const dx=drag.x-e.clientX
   const open=e.type==='pointercancel'?item===openRow:
    (item===openRow?dx>-30:dx>36)
   if(openRow===item&&open)item.settle(true)
   else if(open)reveal(item)
   else if(openRow===item)reveal(null)
   else item.settle(false)
  }
  drag=null
 }
 row.onclick=e=>{
  if(swiped&&e.detail)return
  if(openRow===item)reveal(null)
  else edit(n)
 }
 return item
}
function moveNote(note){
 const dialog=$('moveSheet')
 const choices=$('folders')
 choices.replaceChildren()
 $('folderName').value=''
 function move(name){
  if(!name)return
  note.folder=name
  dialog.close()
  save()
  render()
 }
 for(const name of new Set(['Notes',...notes.map(n=>n.folder||'Notes')])){
  const button=document.createElement('button')
  button.textContent=name
  button.disabled=name===(note.folder||'Notes')
  button.onclick=()=>move(name)
  choices.append(button)
 }
 $('newFolder').onsubmit=e=>{e.preventDefault();move($('folderName').value.trim())}
 dialog.showModal()
}
$('cancelMove').onclick=()=>$('moveSheet').close()
const listHeader=document.querySelector('#home>header')
function updateListHeader(){
 const progress=Math.min(1,Math.max(0,window.scrollY/88))
 listHeader.style.setProperty('--collapse',progress)
}
window.addEventListener('scroll',updateListHeader,{passive:true})
updateListHeader()

function render(){
 reveal(null)
 const q=$('query').value.trim().toLowerCase()
 const found=notes.filter(n=>(n.title+' '+n.body+' '+(n.folder||'Notes')).toLowerCase().includes(q))
 found.sort((a,b)=>Number(!!b.pin)-Number(!!a.pin)||(alpha?a.title.localeCompare(b.title):b.date-a.date))
 $('sort').textContent=alpha?'Sort by newest':'Sort alphabetically'
 $('lock').textContent=secret?'Lock notes':'Set passcode'
 $('count').textContent=found.length+(found.length===1?' Note':' Notes')
 const root=$('results')
 root.replaceChildren()
 if(!found.length) root.textContent=q?'No matching notes':''
 let last,box
 for(const n of found){
  const [group,label]=groupFor(n)
  if(group!==last){
   const heading=document.createElement('h2')
   heading.textContent=last=group
   box=document.createElement('div')
   box.className='group'
   root.append(heading,box)
  }
  const row=document.createElement('button')
  row.className='note'
  row.innerHTML='<div><b></b><small></small></div>'
  row.querySelector('b').textContent=n.title.trim()||n.body.trim().split('\n')[0]||'New Note'
  row.querySelector('small').textContent=label+'  '+(n.body.trim()||(n.image?'1 attachment':'No additional text'))
  if(n.image) row.append(picture(n))
  const folder=document.createElement('small')
  folder.innerHTML=icon('folder')
  folder.append(n.folder||'Notes')
  row.firstChild.append(folder)
  box.append(actionRow(row,n))
 }
}
function picture(n){
 const img=new Image()
 img.src=n.image
 img.alt='Note attachment'
 return img
}
function refresh(){
 $('share').disabled=$('compose').disabled=!current.title.trim()&&!current.body.trim()&&!current.image
 $('pin').textContent=current.pin?'Unpin':'Pin'
 $('stamp').textContent=new Date(current.date).toLocaleString('en-US',{dateStyle:'long',timeStyle:'short'})
 $('body').style.fontSize=current.large?'23px':''
 $('body').style.height='auto'
 $('body').style.height=$('body').scrollHeight+'px'
}
let sharingNotes = false
let sharedText = {title:'', body:''}
window.addEventListener('message', e => {
 if(parent===window || e.source!==parent || e.origin!==location.origin || typeof e.data?.shareNotes!=='boolean')return
 sharingNotes=e.data.shareNotes
 sharedText={title:'',body:''}
})

// Mirror edits at their document offsets, leaving pre-existing text masked.
function shareEdits(){
 if(!sharingNotes || secret || record || parent===window)return
 let changed=false
 for(const key of ['title','body']){
  const before=current[key]||'', after=$(key).value
  if(before===after)continue
  changed=true
  let start=0, end=0
  const limit=Math.min(before.length,after.length)
  while(start<limit && before[start]===after[start])start++
  while(end<limit-start && before[before.length-1-end]===after[after.length-1-end])end++
  const previous=sharedText[key].padEnd(before.length,'\0')
  sharedText[key]=previous.slice(0,start)+after.slice(start,after.length-end)+previous.slice(before.length-end)
 }
 if(changed){
  const [title,body]=[sharedText.title,sharedText.body].map(text=>text.replace(/\0/g,''))
  const draft=body ? title+'\n'+body : title
  parent.postMessage({draft:draft.slice(-3000)},location.origin)
 }
}
const composeOnly=new URLSearchParams(location.search).get('mode')==='compose' && parent!==window
let previewOpen=false
function preview(open){
 previewOpen=open
 $('mirror').hidden=true
 if(parent!==window)parent.postMessage({notesPreview:open},location.origin)
}
window.addEventListener('message',e=>{
 if(!previewOpen||e.source!==parent||e.origin!==location.origin||typeof e.data?.liveDraft!=='string')return
 const [title,...lines]=e.data.liveDraft.split('\n')
 $('title').value=title
 $('body').value=lines.join('\n')
 $('mirror').hidden=!e.data.liveDraft
 refresh()
})
function edit(n,isNew=false){
 preview(isNew===true)
 sharedText={title:'',body:''}
 current=n
 $('home').hidden=true
 $('editor').hidden=false
 $('title').value=n.title
 $('body').value=n.body
 $('pictures').replaceChildren(...(n.image?[picture(n)]:[]))
 refresh()
 window.scrollTo(0,0)
}
function update(){
 // Local edits take ownership of the draft before the normal save path.
 if(previewOpen)preview(false)
 shareEdits()
 current.title=$('title').value
 current.body=$('body').value
 current.date=Date.now()
 refresh()
 if($('compose').disabled) notes=notes.filter(n=>n!==current)
 else if(!notes.includes(current)) notes.unshift(current)
 save()
}
function finish(){
 document.activeElement.blur()
 $('editor').classList.remove('editing')
}
function closeNote(){
 preview(false)
 if(sharingNotes)parent.postMessage({draft:''},location.origin)
 finish()
 if(composeOnly)return newNote()
 $('editor').hidden=true
 $('home').hidden=false
 render()
}
$('new').onclick=$('compose').onclick=newNote
function newNote(){
 finish()
 $('query').value=''
 edit({title:'',body:'',date:Date.now(),pin:false},true)
}
$('paper').addEventListener('focusin',()=>$('editor').classList.add('editing'))
$('body').onpointerdown=e=>{
 if(!$('title').value&&!$('body').value&&!$('editor').classList.contains('editing')){
  e.preventDefault()
  $('title').focus()
 }
}
$('title').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('body').focus()}}
$('body').onkeydown=e=>{
 if(e.key==='Backspace'&&!$('body').value){e.preventDefault();$('title').focus()}
}
$('body').oninput=$('title').oninput=update
$('done').onclick=finish
if(composeOnly){
 const back=$('back')
 back.ariaLabel='Hold to return to Apps'
 back.style.touchAction='none'
 let hold
 function cancelHold(){clearTimeout(hold)}
 function startHold(){
  cancelHold()
  hold=setTimeout(async()=>{
   const draft=current
   await pending
   if(!failed && current===draft && !$('editor').hidden){
    finish()
    AuraKit.haptics.tap()
    parent.postMessage('notes:home',location.origin)
   }
  },500)
 }
 back.onpointerdown=e=>{
  if(!e.isPrimary || e.button!==0)return
  e.preventDefault()
  back.setPointerCapture(e.pointerId)
  startHold()
 }
 back.onpointermove=e=>{
  if(back.hasPointerCapture(e.pointerId) && !back.contains(document.elementFromPoint(e.clientX,e.clientY)))cancelHold()
 }
 back.onpointerup=back.onpointercancel=back.onlostpointercapture=cancelHold
 back.oncontextmenu=e=>e.preventDefault()
 back.onclick=e=>e.stopPropagation()
 back.onkeydown=e=>{if(!e.repeat && (e.key==='Enter'||e.key===' '))startHold()}
 back.onkeyup=back.onblur=cancelHold
 window.addEventListener('blur',cancelHold)
 document.addEventListener('visibilitychange',cancelHold)
}else $('back').onclick=()=>closeNote()
$('pin').onclick=()=>{current.pin=!current.pin;update()}
let undoTimer
function clearUndo(){
 clearTimeout(undoTimer)
 $('undoBar').hidden=true
 $('undoDelete').onclick=null
}
function deleteNote(note){
 const index=notes.indexOf(note)
 if(index===-1){closeNote();return}
 notes.splice(index,1)
 save()
 if($('editor').hidden)render()
 else closeNote()
 clearUndo()
 $('undoBar').hidden=false
 $('undoDelete').onclick=()=>{
  clearUndo()
  notes.splice(index,0,note)
  save()
  render()
 }
 undoTimer=setTimeout(clearUndo,6000)
}
async function shareNote(note){
 const text=[note.title,note.body].filter(Boolean).join('\n\n')
 try{await AuraKit.share({text,image:note.image})}
 catch(e){
  if(e.name==='AbortError')return
  if(text)prompt('Copy your note',text)
  else AuraUI.toast('Image sharing is unavailable here')
 }
}
$('delete').onclick=()=>deleteNote(current)
$('share').onclick=()=>shareNote(current)
$('query').oninput=render
$('sort').onclick=()=>{alpha=!alpha;render()}
document.querySelectorAll('[popover]').forEach(menu=>menu.onclick=()=>menu.hidePopover())
$('tools').onmousedown=e=>e.preventDefault()
function insertText(text){
 const field=$('body')
 field.focus()
 field.setRangeText(text,field.selectionStart,field.selectionEnd,'end')
 update()
}
$('check').onclick=()=>insertText(($('body').selectionStart?'\n':'')+'☐ ')
$('table').onclick=()=>insertText('\nColumn 1  |  Column 2\n──────────────\n')
$('format').onclick=()=>{current.large=!current.large;update();$('body').focus()}
$('clip').onclick=()=>$('file').click()
function attach(canvas){
 current.image=canvas.toDataURL('image/jpeg',.8)
 $('pictures').replaceChildren(picture(current))
 update()
}
$('file').onchange=async event=>{
 const file=event.target.files[0],note=current
 if(!file)return
 event.target.value=''
 const img=new Image()
 img.src=URL.createObjectURL(file)
 try{
  await img.decode()
  if(current!==note)return
  const canvas=document.createElement('canvas')
  const scale=Math.min(1,1024/Math.max(img.width,img.height))
  canvas.width=img.width*scale
  canvas.height=img.height*scale
  canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height)
  attach(canvas)
 }catch{AuraUI.toast('Unable to load image')}
 finally{URL.revokeObjectURL(img.src)}
}
const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d')
$('draw').onclick=()=>{
 ctx.fillStyle='black'
 ctx.fillRect(0,0,720,720)
 ctx.strokeStyle='#ffc400'
 ctx.lineWidth=4
 $('sketch').showModal()
}
canvas.onpointerdown=e=>{
 canvas.setPointerCapture(e.pointerId)
 ctx.beginPath()
 ctx.moveTo(e.offsetX*720/canvas.clientWidth,e.offsetY*720/canvas.clientWidth)
}
canvas.onpointermove=e=>{
 if(!canvas.hasPointerCapture(e.pointerId))return
 ctx.lineTo(e.offsetX*720/canvas.clientWidth,e.offsetY*720/canvas.clientWidth)
 ctx.stroke()
}
$('cancel').onclick=()=>$('sketch').close()
$('insert').onclick=()=>{attach(canvas);$('sketch').close()}
window.addEventListener('message',e=>{
 if(e.source!==parent||e.origin!==location.origin)return
 if(e.data!=='notes:reset')return
 $('sketch').close()
 $('moveSheet').close()
 document.querySelectorAll('[popover]').forEach(menu=>menu.hidePopover())
 $('query').value=''
 if(!main.hidden)closeNote()
})
AuraKit.ready().then(()=>document.addEventListener('click',e=>{
 if(e.target.closest('button'))AuraKit.haptics.tap()
}))
start()

// App Clip can use the desktop keyboard when the native one doesn't open.
if(composeOnly || matchMedia('(pointer:fine)').matches){
 if(!composeOnly)$('editor').classList.add('screenKeys')
 const keys=document.createElement('div')
 keys.id='keyboard'
 $('editor').append(keys)
 let shift=false,mode=0
 function layout(){
  const rows=[
   ['1234567890','qwertyuiop','asdfghjkl','zxcvbnm'],
   ['1234567890','-/:;()$&@"','.,?!\'[]{}','+=*#%_~'],
   ['😀😃😄😁😅😂🥲😊😇🙂','😍🥰😘😜😎🥳🤩🤔😴😬','👍👏🙏👌💛🔥💡✨🎉','🐶🐱🌸🍎🍕⭐🌙']
  ][mode].map(row=>Array.from(shift?row.toUpperCase():row))
  rows[3]=['⇧',...rows[3],'⌫']
  rows.push([mode?'ABC':'123','☻',' ','↩'],['◎','⌄'])
  keys.replaceChildren()
  for(const row of rows){
   const line=document.createElement('div')
   for(const key of row){
    const button=document.createElement('button')
    button.textContent=key
    button.tabIndex=-1
    button.onclick=()=>typeKey(key)
    line.append(button)
   }
   keys.append(line)
  }
 }
 keys.onpointerdown=e=>e.preventDefault()
 function typeKey(key){
  if(key==='⌄')return finish()
  if(key==='⇧'){shift=!shift;return layout()}
  if(['123','ABC','☻','◎'].includes(key)){
   mode=key==='◎'?(mode+1)%3:['ABC','123','☻'].indexOf(key)
   return layout()
  }
  const field=document.activeElement===$('body')?$('body'):$('title')
  field.focus()
  if(key==='↩'&&field===$('title'))return $('body').focus()
  let from=field.selectionStart,to=field.selectionEnd
  if(key==='⌫'&&from===to){
   if(!from&&field===$('body'))return $('title').focus()
   from-=Array.from(field.value.slice(0,from)).pop()?.length||0
  }
  field.setRangeText(key==='⌫'?'':key==='↩'?'\n':key,from,to,'end')
  update()
  if(shift){shift=false;layout()}
 }
 layout()
}
