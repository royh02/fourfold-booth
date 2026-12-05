const id = location.pathname.split('/').pop();
const response = await fetch(`/api/sessions/${id}`);
if (!response.ok) {
  document.querySelector('#share-content').hidden = true;
  document.querySelector('#share-error').hidden = false;
} else {
  const session = await response.json();
  document.title = `${session.eventName || 'Your'} Fourfold photos`;
  document.querySelector('#share-expiry').textContent = `Save these before ${new Date(session.expiresAt).toLocaleDateString()}.`;
  const strip = document.querySelector('#share-strip');
  strip.src = session.stripUrl;
  const download = document.querySelector('#download-strip');
  download.href = `${session.stripUrl}?download=1`;
  download.download = `fourfold-strip.${session.stripUrl.endsWith('.jpg') ? 'jpg' : 'png'}`;
  const grid = document.querySelector('#share-photos');
  session.photoUrls.forEach((url, index) => {
    const card = document.createElement('article');
    card.className = 'share-photo';
    const image = document.createElement('img'); image.src = url; image.alt = `Photo ${index + 1}`;
    const link = document.createElement('a'); link.href = `${url}?download=1`; link.download = `fourfold-photo-${index + 1}.jpg`; link.textContent = `Download photo ${index + 1}`;
    card.append(image, link); grid.append(card);
  });
}
