// One fresh EmulatorJS instance per test; never load the CDN on page startup.
(function(){
 const dialog=document.getElementById('romPreview'),mount=document.getElementById('previewMount')
 let opener=null
 function stop(){
  mount.replaceChildren()
  opener?.focus()
  opener=null
 }
 dialog.addEventListener('close',stop)
 document.getElementById('previewClose').onclick=()=>dialog.close()
 window.makeRomTestButton=function(file){
  const button=document.createElement('button')
  button.type='button';show(button,'▶ Testar ROM')
  button.onclick=()=>{
   if(dialog.open)return
   opener=button
   document.getElementById('previewName').textContent=file.name
   const sms=/\.sms$/i.test(file.name);document.getElementById('smsKeys').hidden=!sms;document.getElementById('mdKeys').hidden=sms
   const frame=document.createElement('iframe')
   showTitle(frame,sms?'Emulador Master System':'Emulador Mega Drive');frame.allow='autoplay; fullscreen; gamepad';frame.allowFullscreen=true
   frame.src='rom-preview.html?v=6'
   frame.addEventListener('load',()=>{
    if(frame.isConnected&&dialog.open)frame.contentWindow.postMessage({type:'mdmusic-test-rom',file},location.origin)
   },{once:true})
   mount.replaceChildren(frame)
   dialog.showModal()
  }
  return button
 }
})()
// The help opens over the page, so the playlist stays where it is. Opening the link in a new tab still works.
;(function(){
 const box=document.getElementById('helpBox'),mount=document.getElementById('helpMount')
 for(const a of document.querySelectorAll('a.help'))a.addEventListener('click',e=>{
  if(e.ctrlKey||e.metaKey||e.shiftKey||!box.showModal)return
  e.preventDefault();const frame=document.createElement('iframe');showTitle(frame,'Ajuda');frame.src='help.html?window=1';mount.replaceChildren(frame);box.showModal()
 })
 document.getElementById('helpClose').onclick=()=>box.close();box.addEventListener('close',()=>mount.replaceChildren())
 box.addEventListener('click',e=>{if(e.target===box)box.close()})
})()
