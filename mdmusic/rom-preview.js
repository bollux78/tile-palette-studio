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
 function play(file,button){
   if(dialog.open)return
   opener=button
   document.getElementById('previewName').textContent=file.name
   const sms=/\.(sms|gg)$/i.test(file.name);document.getElementById('smsKeys').hidden=!sms;document.getElementById('mdKeys').hidden=sms
   const frame=document.createElement('iframe')
   showTitle(frame,sms?'Emulador Master System':'Emulador Mega Drive');frame.allow='autoplay; fullscreen; gamepad';frame.allowFullscreen=true
   frame.src='rom-preview.html?v=7'
   frame.addEventListener('load',()=>{
    if(frame.isConnected&&dialog.open)frame.contentWindow.postMessage({type:'mdmusic-test-rom',file},location.origin)
   },{once:true})
   mount.replaceChildren(frame)
   dialog.showModal()
 }
 window.makeRomTestButton=function(file){
  const button=document.createElement('button');button.type='button';show(button,'▶ Testar ROM');button.onclick=()=>play(file,button);return button
 }
 // Any other ROM of the user, inside a ZIP or not. It stays in the browser.
 const open=document.getElementById('openRom'),input=document.getElementById('romFile'),isROM=n=>/\.(bin|md|gen|smd|sms|gg)$/i.test(n)
 open.onclick=()=>input.click()
 input.onchange=async()=>{
  let file=input.files[0];input.value='';if(!file)return
  try{
   if(/\.zip$/i.test(file.name)){const zip=await readZip(new Uint8Array(await file.arrayBuffer())),x=zip.entries.find(e=>isROM(e.path)&&!/__MACOSX/.test(e.path));if(!x)throw Error('Nenhuma ROM de Mega Drive ou Master System neste ZIP.');if(x.size>33554432)throw Error('A ROM passa de 32 MB, o limite do emulador.');file=new File([await zip.data(x)],x.path.split('/').pop())}
   if(!isROM(file.name))throw Error('Escolha uma ROM .bin, .md, .gen, .smd, .sms ou .gg, ou um ZIP com ela.')
   if(file.size>33554432)throw Error('A ROM passa de 32 MB, o limite do emulador.')
   play(file,open)
  }catch(e){tell(e.message,true)}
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
