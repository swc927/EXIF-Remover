// EXIF Remover by SWC
// All client side. No uploads.

const fileInput = document.getElementById('fileInput');
const dropzone = document.getElementById('dropzone');
const gallery = document.getElementById('gallery');
const cardTpl = document.getElementById('cardTemplate');
const cleanAllBtn = document.getElementById('cleanAll');
const dlAllBtn = document.getElementById('downloadAll');
const autoDownload = document.getElementById('autoDownload');

let items = []; // {file, img, cleanedBlob, cardEl}

function humanSize(bytes){
  if(bytes === 0) return '0 B';
  const k = 1024;
  const units = ['B','KB','MB','GB'];
  const i = Math.floor(Math.log(bytes)/Math.log(k));
  return (bytes/Math.pow(k,i)).toFixed(2) + ' ' + units[i];
}

// Minimal EXIF presence check for JPEGs and GPS tags
async function checkExifPresence(file){
  const buf = await file.arrayBuffer();
  const view = new DataView(buf);
  // JPEG signature
  if(view.getUint16(0) !== 0xFFD8) return false;
  let offset = 2;
  while(offset < view.byteLength){
    const marker = view.getUint16(offset);
    offset += 2;
    const size = view.getUint16(offset);
    offset += 2;
    if(marker === 0xFFE1){ // APP1
      // naive search for 'GPS' or 'Exif' strings
      const seg = new Uint8Array(buf, offset, size - 2);
      const text = new TextDecoder().decode(seg);
      if(text.includes('Exif') || text.includes('GPS')) return true;
    }
    offset += size - 2;
  }
  return false;
}

function imageToCleanBlob(img, type='image/jpeg', quality=0.92){
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  ctx.drawImage(img, 0, 0);
  return new Promise(res => canvas.toBlob(b => res(b), type, quality));
}

function createCard(file){
  const node = cardTpl.content.firstElementChild.cloneNode(true);
  const imgEl = node.querySelector('.preview');
  imgEl.alt = file.name;

  const filenameEl = node.querySelector('.filename');
  const origEl = node.querySelector('.originalSize');
  const cleanEl = node.querySelector('.cleanSize');
  const exifEl = node.querySelector('.exifFound');
  const cleanBtn = node.querySelector('.cleanBtn');
  const dlBtn = node.querySelector('.downloadBtn');

  filenameEl.textContent = file.name;
  origEl.textContent = humanSize(file.size);

  const url = URL.createObjectURL(file);
  imgEl.src = url;

  checkExifPresence(file).then(has => {
    exifEl.textContent = has ? 'found' : 'not found';
  }).catch(()=> exifEl.textContent = 'unknown');

  const item = {file, imgEl, cleanedBlob: null, cardEl: node};
  items.push(item);

  cleanBtn.addEventListener('click', async () => {
    cleanBtn.disabled = true;
    node.classList.add('working');
    let blob;
    try {
      await imgEl.decode();
      blob = await imageToCleanBlob(imgEl, file.type || 'image/jpeg');
      if (!blob) throw new Error('Encoding failed');
    } catch {
      cleanEl.textContent = 'Could not clean this image. Try a JPEG or PNG.';
      cleanBtn.disabled = false;
      node.classList.remove('working');
      return;
    }
    item.cleanedBlob = blob;
    cleanEl.textContent = humanSize(blob.size);
    dlBtn.disabled = false;
    node.classList.remove('working');
    if(autoDownload.checked){
      triggerDownload(item);
    }
  });

  dlBtn.addEventListener('click', () => triggerDownload(item));

  return node;
}

function triggerDownload(item){
  if(!item.cleanedBlob){
    return;
  }
  const a = document.createElement('a');
  const ext = item.file.name.split('.').pop();
  const base = item.file.name.replace(/\.[^.]+$/, '');
  a.download = base + '_clean.' + ext;
  a.href = URL.createObjectURL(item.cleanedBlob);
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function addFiles(files){
  Array.from(files).forEach(file => {
    if(!file.type.startsWith('image/')) return;
    const card = createCard(file);
    gallery.prepend(card);
  });
  updateButtons();
}

function updateButtons(){
  cleanAllBtn.disabled = items.length === 0;
  dlAllBtn.disabled = !items.some(i => i.cleanedBlob);
}

cleanAllBtn.addEventListener('click', async () => {
  for(const item of items){
    if(item.cleanedBlob) continue;
    const btn = item.cardEl.querySelector('.cleanBtn');
    btn.click();
    // allow UI to breathe a tiny bit
    await new Promise(r => setTimeout(r, 50));
  }
  updateButtons();
});

dlAllBtn.addEventListener('click', () => {
  for(const item of items){
    if(item.cleanedBlob) triggerDownload(item);
  }
});

fileInput.addEventListener('change', e => {
  addFiles(e.target.files);
  fileInput.value = '';
});

// Drag and drop
['dragenter','dragover'].forEach(ev => {
  dropzone.addEventListener(ev, e => { e.preventDefault(); dropzone.classList.add('drag'); });
});
['dragleave','drop'].forEach(ev => {
  dropzone.addEventListener(ev, e => { e.preventDefault(); dropzone.classList.remove('drag'); });
});
dropzone.addEventListener('drop', e => {
  const files = e.dataTransfer.files;
  addFiles(files);
});

dropzone.addEventListener('click', () => fileInput.click());

// Accessibility focus
dropzone.addEventListener('keydown', e => {
  if(e.key === 'Enter' || e.key === ' '){
    e.preventDefault();
    fileInput.click();
  }
});