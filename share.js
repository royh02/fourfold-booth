const id = location.pathname.split('/').pop();
const response = await fetch(`/api/sessions/${id}`);
function downloadSide(image, side, width) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = image.naturalHeight;
  canvas.getContext('2d').drawImage(image, side * width, 0, width, image.naturalHeight, 0, 0, width, image.naturalHeight);
  canvas.toBlob(blob => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fourfold-strip-${side === 0 ? 'left' : 'right'}.jpg`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }, 'image/jpeg', .92);
}
if (!response.ok) {
  document.querySelector('#share-content').hidden = true;
  document.querySelector('#share-error').hidden = false;
} else {
  const session = await response.json();
  document.title = `${session.eventName || 'Your'} Fourfold photos`;
  document.querySelector('#share-expiry').textContent = `Save these before ${new Date(session.expiresAt).toLocaleDateString()}.`;
  const strip = document.querySelector('#share-strip');
  strip.src = session.stripUrl;
  await strip.decode();
  const paired = strip.naturalWidth >= 1200;
  const download = document.querySelector('#download-strip');
  download.href = `${session.stripUrl}?download=1`;
  download.download = paired ? 'fourfold-strips-together.jpg' : `fourfold-strip.${session.stripUrl.endsWith('.jpg') ? 'jpg' : 'png'}`;
  download.textContent = paired ? 'Download both strips together' : 'Download strip';
  const left = document.querySelector('#download-strip-left');
  const right = document.querySelector('#download-strip-right');
  const sideWidth = paired ? strip.naturalWidth / 2 : strip.naturalWidth;
  left.textContent = paired ? 'Download left strip' : 'Download strip';
  left.onclick = () => downloadSide(strip, 0, sideWidth);
  right.hidden = !paired;
  right.onclick = () => downloadSide(strip, 1, sideWidth);
  const grid = document.querySelector('#share-photos');
  session.photoUrls.forEach((url, index) => {
    const card = document.createElement('article');
    card.className = 'share-photo';
    const image = document.createElement('img'); image.src = url; image.alt = `Photo ${index + 1}`;
    const link = document.createElement('a'); link.href = `${url}?download=1`; link.download = `fourfold-photo-${index + 1}.jpg`; link.textContent = `Download photo ${index + 1}`;
    card.append(image, link); grid.append(card);
  });
}
