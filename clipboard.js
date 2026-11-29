'use strict';
// Shared by both studios. Read only after an explicit paste or button click.
window.setupImageClipboard = function ({button, onImage, isBusy, onStatus}) {
  const formats = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/bmp', 'image/avif'];
  const extensions = ['png', 'jpg', 'webp', 'gif', 'bmp', 'avif'];
  let reading = false;
  const supported = type => formats.includes((type || '').toLowerCase());
  function imageFile(blob) {
    const type = (blob.type || '').toLowerCase();
    const ext = extensions[formats.indexOf(type)];
    if (!ext) return null;
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    return new File([blob], 'colado_' + stamp + '.' + ext, {type});
  }
  async function receive(blob) {
    if (isBusy()) {
      onStatus('Aguarde o processamento terminar antes de colar uma imagem.');
      return;
    }
    const file = imageFile(blob);
    if (!file || !file.size) {
      onStatus('Nenhuma imagem compatível encontrada. Copie a imagem e use Ctrl+V.');
      return;
    }
    await onImage(file);
  }
  document.addEventListener('paste', event => {
    const data = event.clipboardData;
    if (!data || event.defaultPrevented) return;
    // Extract files synchronously: clipboard event data is not available later.
    const files = Array.from(data.items || [])
      .filter(item => item.kind === 'file' && supported(item.type))
      .map(item => item.getAsFile()).filter(Boolean);
    if (!files.length) files.push(...Array.from(data.files || []).filter(file => supported(file.type)));
    if (!files.length) return; // Text paste in dimension fields keeps working.
    event.preventDefault();
    if (reading || isBusy()) {
      onStatus('Aguarde o processamento terminar antes de colar uma imagem.');
      return;
    }
    reading = true;
    button.disabled = true;
    receive(files[0]).catch(error => onStatus('Não foi possível colar a imagem: ' + error.message, 'error'))
      .finally(() => { reading = false; button.disabled = isBusy(); });
  });
  button.addEventListener('click', async () => {
    if (reading || isBusy()) return;
    if (!navigator.clipboard?.read) {
      onStatus('Este navegador não permite o botão de colar. Copie uma imagem e pressione Ctrl+V na página.');
      return;
    }
    reading = true;
    button.disabled = true;
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = formats.find(format => item.types.includes(format));
        if (type) { await receive(await item.getType(type)); return; }
      }
      onStatus('A área de transferência não contém uma imagem compatível. Copie a imagem, não apenas seu endereço.');
    } catch (error) {
      onStatus(error.name === 'NotAllowedError'
        ? 'O navegador bloqueou a leitura da área de transferência. Use Ctrl+V na página para colar a imagem.'
        : 'Não foi possível ler a imagem. Tente Ctrl+V na página.', 'error');
    } finally {
      reading = false;
      button.disabled = isBusy();
    }
  });
};
