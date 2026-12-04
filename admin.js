const $ = selector => document.querySelector(selector);

async function loadDashboard() {
  const [statsResponse, galleryResponse] = await Promise.all([fetch('/api/admin/telemetry'), fetch('/api/admin/gallery')]);
  if (statsResponse.status === 401 || galleryResponse.status === 401) return false;
  if (!statsResponse.ok || !galleryResponse.ok) throw new Error('Could not load organizer data.');
  const stats = await statsResponse.json();
  const gallery = await galleryResponse.json();
  $('#telemetry').innerHTML = [['Completed sessions', stats.captures], ['Saved sessions', stats.sessions], ['Shared strips', stats.shared]].map(([label, value]) => `<article><strong>${value}</strong><span>${label}</span></article>`).join('');
  $('#gallery').replaceChildren();
  for (const photo of gallery) {
    const card = document.createElement('article'); card.className = 'admin-photo';
    const image = document.createElement('img'); image.src = photo.stripUrl; image.alt = `Shared strip from ${photo.eventName || 'the event'}`;
    const detail = document.createElement('p'); detail.textContent = `${photo.eventName || 'Event'} · Expires ${new Date(photo.expiresAt).toLocaleDateString()}`;
    card.append(image, detail); $('#gallery').append(card);
  }
  $('#admin-login').hidden = true; $('#admin-dashboard').hidden = false;
  return true;
}

$('#login-form').addEventListener('submit', async event => {
  event.preventDefault();
  $('#login-error').textContent = '';
  const response = await fetch('/api/admin/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: $('#admin-password').value }) });
  if (!response.ok) { $('#login-error').textContent = (await response.json()).error; return; }
  try { if (!await loadDashboard()) $('#login-error').textContent = 'Sign-in expired. Please try again.'; }
  catch (error) { $('#login-error').textContent = error.message; }
});

loadDashboard().catch(() => {});
