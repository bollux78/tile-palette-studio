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
   frame.src='rom-preview.html?v=5'
   frame.addEventListener('load',()=>{
    if(frame.isConnected&&dialog.open)frame.contentWindow.postMessage({type:'mdmusic-test-rom',file},location.origin)
   },{once:true})
   mount.replaceChildren(frame)
   dialog.showModal()
  }
  return button
 }
})()
