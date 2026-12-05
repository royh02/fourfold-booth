const $ = selector => document.querySelector(selector);
const API_BASE = location.hostname === 'royh02.github.io' ? 'https://fourfold-booth-royh02.netlify.app' : '';
const apiUrl = path => `${API_BASE}${path}`;
const state = {
  phase: 'frame', photos: [], selected: [], capture: null,
  print: { layout: 'matching', stickers: [] }, activeSticker: null, publishedStrip: null,
  frame: 'ribbon', filter: 'original', strength: 100, category: 'All'
};

const frames = {
  ribbon: { name: 'Ribbon Club', paper: '#f6cbcf', ink: '#712e40', accent: '#a43d57', light: '#ffede0', motif: 'bow' },
  orbit: { name: 'Night Orbit', paper: '#262a48', ink: '#fff0cf', accent: '#efc568', light: '#aeabd9', motif: 'star' },
  petal: { name: 'Petal Press', paper: '#e9e0ed', ink: '#543651', accent: '#a25f83', light: '#ffe09e', motif: 'flower' },
  film: { name: 'Studio 35', paper: '#252625', ink: '#f6d498', accent: '#e3a75f', light: '#858578', motif: 'film' },
  picnic: { name: 'Picnic Check', paper: '#e9eed5', ink: '#364634', accent: '#789066', light: '#fff4cf', motif: 'check' },
  wave: { name: 'Ocean Mail', paper: '#cee8ec', ink: '#253d5b', accent: '#368298', light: '#fff5d5', motif: 'wave' },
  pixel: { name: 'Pink Pixels', paper: '#ead1ed', ink: '#642658', accent: '#994082', light: '#ffc3b4', motif: 'pixel' },
  citrus: { name: 'Jeju Citrus', paper: '#ffe0a5', ink: '#4d442b', accent: '#dd7729', light: '#69805a', motif: 'citrus' }
};

const filters = {
  original: { name: 'Original', category: 'Everyday' },
  dew: { name: 'Dew', category: 'Everyday', lift: 13, contrast: .94, saturation: .85 },
  apricot: { name: 'Apricot', category: 'Everyday', lift: 5, saturation: 1.14, warmth: 17 },
  linen: { name: 'Linen', category: 'Everyday', lift: 9, contrast: .88, saturation: .57, warmth: 5 },
  milk: { name: 'Milk Tea', category: 'Film', lift: 5, contrast: .89, saturation: .67, warmth: 19 },
  disposable: { name: 'Disposable', category: 'Film', contrast: 1.35, saturation: .71, warmth: 13 },
  matinee: { name: 'Matinée', category: 'Film', contrast: 1.12, saturation: .68, warmth: -9, tint: -8 },
  amber: { name: 'Amber 70', category: 'Film', contrast: 1.09, saturation: .86, warmth: 31, tint: 4 },
  flash: { name: 'Flash Pop', category: 'Pop', lift: 12, contrast: 1.21, saturation: 1.27 },
  soda: { name: 'Melon Soda', category: 'Pop', lift: 8, saturation: 1.33, tint: -19 },
  berry: { name: 'Berry Punch', category: 'Pop', contrast: 1.07, saturation: 1.42, tint: 19 },
  blue: { name: 'Blue Hour', category: 'Pop', lift: -9, contrast: 1.06, warmth: -32, tint: 7 },
  noir: { name: 'Noir', category: 'Mono', contrast: 1.39, saturation: 0, lift: -7 },
  silver: { name: 'Silver', category: 'Mono', contrast: .89, saturation: 0, lift: 13 },
  sepia: { name: 'Sepia', category: 'Mono', saturation: 0, warmth: 23, lift: 7 },
  indigo: { name: 'Cyanotype', category: 'Mono', saturation: 0, warmth: -32, contrast: 1.15, tint: -5 }
};

function show(name) {
  state.phase = name;
  document.querySelectorAll('.screen').forEach(screen => screen.hidden = true);
  $(`#${name}-screen`).hidden = false;
  document.querySelectorAll('[data-step]').forEach(step => {
    step.classList.toggle('current', step.dataset.step === (name === 'style' ? 'select' : name));
  });
  window.scrollTo(0, 0);
}

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function oval(ctx, x, y, rx, ry, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function polygon(ctx, color, draw) {
  ctx.fillStyle = color;
  ctx.beginPath();
  draw(ctx);
  ctx.closePath();
  ctx.fill();
}

function person(ctx, x, y, angle, colors, wink) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const [skin, shade, hair, shirt, highlight] = colors;
  oval(ctx, 1, -9, 41, 55, hair);
  polygon(ctx, shirt, p => {
    p.moveTo(-78, 105); p.quadraticCurveTo(-73, 56, -33, 47);
    p.quadraticCurveTo(3, 33, 34, 47); p.quadraticCurveTo(74, 55, 77, 105);
  });
  polygon(ctx, shade, p => {
    p.moveTo(-17, 25); p.lineTo(18, 26); p.lineTo(21, 49); p.quadraticCurveTo(1, 68, -21, 49);
  });
  const face = ctx.createLinearGradient(-35, -35, 35, 37);
  face.addColorStop(0, highlight); face.addColorStop(.61, skin); face.addColorStop(1, shade);
  oval(ctx, 0, -7, 35, 43, face);
  oval(ctx, -35, 3, 5, 9, skin);
  oval(ctx, 35, 3, 5, 9, shade);
  polygon(ctx, hair, p => {
    p.moveTo(-37, 3); p.quadraticCurveTo(-51, -49, -11, -56);
    p.quadraticCurveTo(26, -65, 40, -31); p.quadraticCurveTo(42, -11, 33, -3);
    p.quadraticCurveTo(17, -24, 12, -37); p.quadraticCurveTo(-5, -19, -34, -10);
  });
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#3e2a34'; ctx.lineWidth = 1.5;
  [-14, 14].forEach((eye, i) => {
    ctx.beginPath(); ctx.moveTo(eye - 7, -8); ctx.quadraticCurveTo(eye, -12, eye + 6, -8); ctx.stroke();
    if (wink && i) {
      ctx.beginPath(); ctx.moveTo(eye - 5, 0); ctx.quadraticCurveTo(eye, -3, eye + 5, 0); ctx.stroke();
    } else {
      oval(ctx, eye, -1, 3.1, 3.9, '#2c2030');
      oval(ctx, eye + .9, -2.1, .9, .85, '#fff4ed');
    }
  });
  oval(ctx, -22, 12, 6, 3.5, '#dc788659');
  oval(ctx, 22, 12, 6, 3.5, '#dc788659');
  ctx.strokeStyle = '#a76166'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(-1, 4); ctx.quadraticCurveTo(-5, 13, 1, 13); ctx.stroke();
  polygon(ctx, '#964554', p => { p.moveTo(-8, 20); p.quadraticCurveTo(1, 23, 10, 19); p.quadraticCurveTo(2, 31, -8, 20); });
  ctx.strokeStyle = '#efda9b'; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.arc(36, 13, 4, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#fff9dc54'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-14, -48); ctx.quadraticCurveTo(-36, -38, -36, -21); ctx.stroke();
  ctx.restore();
}


function drawDemo(canvas, index) {
  const ctx = canvas.getContext('2d');
  const pose = index % 4;
  const palettes = [['#c7adb7', '#f4d6c0'], ['#a1aea3', '#ebe4c8'], ['#a1b0c4', '#eed0d3'], ['#b5a1bc', '#eed3aa']];
  const [shadow, light] = palettes[pose];
  ctx.save();
  ctx.scale(canvas.width / 280, canvas.height / 210);
  const lightbox = ctx.createLinearGradient(0, 0, 260, 210);
  lightbox.addColorStop(0, light);
  lightbox.addColorStop(1, shadow);
  ctx.fillStyle = lightbox;
  ctx.fillRect(0, 0, 280, 210);
  ctx.fillStyle = '#fff8e830';
  ctx.fillRect(20, 0, 45, 210);
  ctx.fillRect(74, 0, 12, 210);
  person(ctx, 186 + pose * 3, 110 - pose * 4, [.13, -.1, .15, -.12][pose], ['#bf8569','#9d685b','#3b2c37','#495774','#dfaa89'], index % 2);
  person(ctx, 95 - pose * 2, 108 + pose * 3, [-.12, .15, -.13, .05][pose], ['#e6b995','#c98b79','#3b2f3b','#a64f62','#ffddbf'], index > 3);
  ctx.restore();
}

const samples = Array.from({ length: 4 }, (_, i) => {
  const canvas = makeCanvas(300, 225);
  drawDemo(canvas, i);
  return canvas;
});

function drawPhotoCover(ctx, photo, x, y, width, height) {
  const sourceWidth = photo.videoWidth || photo.width;
  const sourceHeight = photo.videoHeight || photo.height;
  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  const cropWidth = width / scale;
  const cropHeight = height / scale;
  ctx.drawImage(photo, (sourceWidth - cropWidth) / 2, (sourceHeight - cropHeight) / 2, cropWidth, cropHeight, x, y, width, height);
}

const gradeCache = new WeakMap();
function gradePhoto(photo, filterId) {
  if (filterId === 'original') return photo;
  const cached = gradeCache.get(photo);
  if (cached?.filterId === filterId) return cached.canvas;
  const { saturation = 1, contrast = 1, lift = 0, warmth = 0, tint = 0 } = filters[filterId];
  const canvas = makeCanvas(photo.width, photo.height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(photo, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    const luma = .2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2];
    const base = (luma - 128) * contrast + 128 + lift;
    const chroma = saturation * contrast;
    data[i] = base + (data[i] - luma) * chroma + warmth + tint * .38;
    data[i + 1] = base + (data[i + 1] - luma) * chroma - tint;
    data[i + 2] = base + (data[i + 2] - luma) * chroma - warmth + tint * .38;
  }
  ctx.putImageData(pixels, 0, 0);
  gradeCache.set(photo, { filterId, canvas });
  return canvas;
}

const shapes = {
  bow: new Path2D('M0 0 C-20 -22 -28 -6 -23 1 Q-16 9 -2 1 M0 0 C20 -22 28 -6 23 1 Q16 9 2 1 M-1 2 Q-3 11 -15 20 M1 2 Q5 13 15 17'),
  star: new Path2D('M0 -22 Q2 -3 17 0 Q2 3 0 22 Q-2 3 -17 0 Q-2 -3 0 -22Z'),
  wave: new Path2D('M-24 -7 Q-17 -16 -5 -8 T21 -8 M-24 1 Q-17 -8 -5 0 T21 0 M-24 9 Q-17 0 -5 8 T21 8'),
  leaf: new Path2D('M0 -14 Q3 -28 18 -24 Q14 -14 0 -14Z')
};

function stamp(ctx, frame, x, y, size, rotation = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.scale(size, size);
  ctx.strokeStyle = ctx.fillStyle = frame.accent;
  ctx.lineWidth = 2.5;
  ctx.lineCap = ctx.lineJoin = 'round';
  switch (frame.motif) {
    case 'bow':
      ctx.stroke(shapes.bow);
      oval(ctx, 0, 0, 3, 2.4, frame.ink);
      break;
    case 'star':
      ctx.fill(shapes.star);
      oval(ctx, 18, -14, 3, 3, frame.light);
      oval(ctx, -12, 12, 1.8, 1.8, frame.ink);
      break;
    case 'flower':
      for (let petal = 0; petal < 5; petal++) {
        ctx.rotate(Math.PI * 2 / 5);
        oval(ctx, 0, -10, 7.5, 10, frame.accent);
      }
      oval(ctx, 0, 0, 5.5, 5.5, frame.light);
      break;
    case 'film':
      ctx.fillRect(-21, -12, 42, 24);
      ctx.fillStyle = frame.paper;
      ctx.fillRect(-14, -6, 28, 12);
      for (let i = -16; i < 20; i += 8) {
        ctx.fillRect(i, -10, 4, 2);
        ctx.fillRect(i, 8, 4, 2);
      }
      break;
    case 'check':
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = (i + Math.floor(i / 4)) % 2 ? frame.light : frame.accent;
        ctx.fillRect(i % 4 * 9 - 18, Math.floor(i / 4) * 9 - 18, 9, 9);
      }
      break;
    case 'wave':
      ctx.stroke(shapes.wave);
      oval(ctx, 15, -17, 5, 5, frame.light);
      break;
    case 'pixel':
      ['0110110','1111111','1111111','0111110','0011100','0001000'].forEach((row, j) => {
        for (let i = 0; i < row.length; i++) if (row[i] === '1') ctx.fillRect(i * 5 - 17.5, j * 5 - 15, 5, 5);
      });
      ctx.fillStyle = frame.light;
      ctx.fillRect(-10, -9, 5, 5);
      break;
    case 'citrus':
      oval(ctx, 0, 0, 17, 17, frame.accent);
      ctx.strokeStyle = '#fff0bd';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4;
        ctx.moveTo(Math.cos(angle) * 3, Math.sin(angle) * 3);
        ctx.lineTo(Math.cos(angle) * 13, Math.sin(angle) * 13);
      }
      ctx.stroke();
      ctx.fillStyle = frame.light;
      ctx.fill(shapes.leaf);
      break;
  }
  ctx.restore();
}

function drawFrameStrip(canvas, photos, frameId, filterId, strength, caption, date, reserveQr = false) {
  const frame = frames[frameId];
  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.scale(canvas.width / 600, canvas.height / 1800);
  ctx.fillStyle = frame.paper;
  ctx.fillRect(0, 0, 600, 1800);
  if (frame.motif === 'check') {
    ctx.fillStyle = frame.accent;
    ctx.globalAlpha = .13;
    for (let x = 0; x < 600; x += 48) ctx.fillRect(x, 0, 24, 1800);
    for (let y = 0; y < 1800; y += 48) ctx.fillRect(0, y, 600, 24);
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = frame.ink;
  ctx.font = '600 19px monospace';
  ctx.fillText('F O U R F O L D', 48, 45);
  ctx.textAlign = 'right';
  ctx.fillText('네 컷', 552, 45);
  photos.forEach((photo, slot) => {
    const y = 72 + slot * 399;
    ctx.fillStyle = frame.ink;
    ctx.fillRect(47, y - 1, 506, 380);
    drawPhotoCover(ctx, photo, 48, y, 504, 378);
    if (strength && filterId !== 'original') {
      ctx.globalAlpha = strength / 100;
      drawPhotoCover(ctx, gradePhoto(photo, filterId), 48, y, 504, 378);
      ctx.globalAlpha = 1;
    }
    if (frame.motif === 'film') {
      ctx.fillStyle = frame.light;
      for (let dy = 6; dy < 378; dy += 38) {
        ctx.fillRect(13, y + dy, 15, 20);
        ctx.fillRect(572, y + dy, 15, 20);
      }
    } else {
      const left = slot % 2 === 0;
      stamp(ctx, frame, left ? 48 : 552, y + 367, 1.72, left ? -.17 : .13);
      stamp(ctx, frame, left ? 568 : 32, y + 15, .71);
    }
  });
  ctx.fillStyle = frame.ink;
  ctx.textAlign = 'center';
  ctx.font = 'italic 48px Georgia, serif';
  ctx.fillText(caption || frame.name, reserveQr ? 232 : 300, 1715, reserveQr ? 380 : 490);
  ctx.font = '600 18px monospace';
  const imprint = date ? frame.name.toUpperCase() + '  /  ' + date : frame.name.toUpperCase();
  ctx.fillText(imprint, reserveQr ? 232 : 300, 1764, reserveQr ? 380 : 455);
  stamp(ctx, frame, 43, 1740, .87);
  if (!reserveQr) stamp(ctx, frame, 557, 1740, .87);
  ctx.restore();
}

function selectedPhotos() {
  return state.selected.map(index => state.photos[index]);
}

const stripSide = makeCanvas(600, 1800);

function renderStripCanvas(qrImage = null) {
  if (state.selected.length !== 4) return null;
  const canvas = makeCanvas(1200, 1800);
  const sheet = canvas.getContext('2d');
  const date = $('#show-date').checked ? new Date().toLocaleDateString() : '';
  function paintSide(photos) {
    drawFrameStrip(stripSide, photos, state.frame, state.filter, state.strength, $('#caption').value, date, Boolean(qrImage));
    const ctx = stripSide.getContext('2d');
    ctx.save();
    ctx.font = '76px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const { emoji, x, y } of state.print.stickers) {
      ctx.fillText(emoji, x * stripSide.width, y * stripSide.height);
    }
    if (qrImage) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(438, 1645, 152, 152);
      ctx.drawImage(qrImage, 446, 1653, 136, 136);
    }
    ctx.restore();
  }
  paintSide(selectedPhotos());
  sheet.drawImage(stripSide, 0, 0);
  if (state.print.layout === 'all-eight') paintSide(state.photos.filter((_, index) => !state.selected.includes(index)));
  sheet.drawImage(stripSide, stripSide.width, 0);
  return canvas;
}

function renderStrip() {
  const canvas = renderStripCanvas();
  if (!canvas) return;
  $('#strip-preview').getContext('2d').drawImage(canvas, 0, 0);
  $('#preview-label').textContent = frames[state.frame].name + ' · ' + filters[state.filter].name;
}

function updatePrintControls() {
  document.querySelectorAll('[data-layout]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.layout === state.print.layout)));
  $('#sticker-options').querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button.textContent === state.activeSticker)));
  $('#strip-preview').classList.toggle('placing-sticker', Boolean(state.activeSticker));
  $('#undo-sticker').disabled = $('#clear-stickers').disabled = !state.print.stickers.length;
  renderStrip();
}
for (const button of document.querySelectorAll('[data-layout]')) {
  button.onclick = () => { state.print.layout = button.dataset.layout; updatePrintControls(); };
}
for (const [emoji, label] of Object.entries({ '✨': 'Sparkles', '💖': 'Heart', '🎀': 'Bow', '⭐': 'Star', '🌸': 'Cherry blossom', '🫧': 'Bubbles', '🧸': 'Teddy bear' })) {
  const button = choice(label);
  button.textContent = emoji;
  button.onclick = () => {
    state.activeSticker = state.activeSticker === emoji ? null : emoji;
    updatePrintControls();
  };
  $('#sticker-options').append(button);
}
$('#strip-preview').onclick = event => {
  if (!state.activeSticker) return;
  const box = event.currentTarget.getBoundingClientRect();
  const stripX = (event.clientX - box.left) / box.width * 2;
  const x = stripX % 1;
  const y = (event.clientY - box.top) / box.height;
  if (x > .69 && y > .88) return;
  state.print.stickers.push({ emoji: state.activeSticker, x, y });
  updatePrintControls();
};
$('#undo-sticker').onclick = () => { state.print.stickers.pop(); updatePrintControls(); };
$('#clear-stickers').onclick = () => { state.print.stickers = []; updatePrintControls(); };

function choice(label) {
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-label', label);
  return button;
}

function syncFrames() {
  document.querySelectorAll('button[data-frame]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.frame === state.frame));
  });
  const frame = frames[state.frame];
  $('#color-name').textContent = $('#sample-name').textContent = frame.name;
  drawFrameStrip($('#sample-front'), samples, state.frame, 'original', 0, frame.name, '');
  const alternate = state.frame === 'orbit' ? 'petal' : 'orbit';
  drawFrameStrip($('#sample-back'), samples, alternate, 'original', 0, frames[alternate].name, '');
  renderStrip();
}

function renderFrames(container, photos, filterId = 'original', strength = 0) {
  container.replaceChildren();
  for (const [id, frame] of Object.entries(frames)) {
    const button = choice(frame.name);
    button.className = 'frame-card';
    button.dataset.frame = id;
    button.setAttribute('aria-pressed', String(id === state.frame));
    const tile = document.createElement('span');
    tile.className = 'frame-art';
    tile.style.backgroundColor = frame.paper;
    const detail = makeCanvas(120, 110);
    detail.className = 'frame-detail';
    detail.setAttribute('aria-hidden', 'true');
    stamp(detail.getContext('2d'), frame, 58, 53, 1.86, -.1);
    const strip = makeCanvas(78, 234);
    strip.className = 'frame-mini';
    strip.setAttribute('aria-hidden', 'true');
    drawFrameStrip(strip, photos, id, filterId, strength, frame.name, '');
    tile.append(detail, strip);
    const label = document.createElement('span');
    label.textContent = frame.name;
    button.append(tile, label);
    button.onclick = () => {
      state.frame = id;
      syncFrames();
      if (container === $('#color-options')) toggleFramePicker(false);
    };
    container.append(button);
  }
}

function toggleFramePicker(open) {
  $('#color-options').hidden = !open;
  $('#change-frame').setAttribute('aria-expanded', String(open));
  if (open) {
    renderFrames($('#color-options'), selectedPhotos(), state.filter, state.strength);
    $('#color-options [aria-pressed=true]').focus({ preventScroll: true });
  } else {
    $('#change-frame').focus({ preventScroll: true });
  }
}

function updateLook() {
  $('#filter-options').querySelectorAll('button').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.filter === state.filter));
  });
  $('#filter-name').textContent = filters[state.filter].name;
  const original = state.filter === 'original';
  $('#filter-strength').disabled = original;
  $('#filter-strength').value = original ? 0 : state.strength;
  $('#strength-value').value = original ? '0%' : state.strength + '%';
  renderStrip();
}

function renderFilters() {
  const visibleFilters = Object.entries(filters).filter(([id, look]) => state.category === 'All' || state.category === look.category);
  if (!visibleFilters.some(([id]) => id === state.filter)) state.filter = visibleFilters[0][0];
  const photo = makeCanvas(128, 96);
  drawPhotoCover(photo.getContext('2d'), state.photos[state.selected[0]], 0, 0, 128, 96);
  const tray = $('#filter-options');
  tray.replaceChildren();
  for (const [id, look] of visibleFilters) {
    const button = choice(look.name);
    button.className = 'look-card';
    button.dataset.filter = id;
    const thumbnail = makeCanvas(128, 96);
    thumbnail.getContext('2d').drawImage(gradePhoto(photo, id), 0, 0);
    thumbnail.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.textContent = look.name;
    button.append(thumbnail, label);
    button.onclick = () => {
      state.filter = id;
      updateLook();
    };
    tray.append(button);
  }
  tray.scrollLeft = 0;
  $('#filter-categories').querySelectorAll('button').forEach(button => {
    button.setAttribute('aria-pressed', String(button.textContent === state.category));
  });
  updateLook();
}

for (const group of ['All', ...new Set(Object.values(filters).map(look => look.category))]) {
  const button = choice(group);
  button.textContent = group;
  button.onclick = () => { state.category = group; renderFilters(); };
  $('#filter-categories').append(button);
}
$('#filter-strength').oninput = event => {
  state.strength = Number(event.target.value);
  updateLook();
};
$('#change-frame').onclick = () => toggleFramePicker($('#color-options').hidden);
renderFrames($('#frame-options'), samples);
syncFrames();
show('frame');

function startVoice(run) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const status = $('#voice-status');
  $('#retry-voice').hidden = true;
  if (!Recognition) {
    status.textContent = 'Voice recognition is unavailable in this browser. Tap “I’m ready” to take each photo.';
    return;
  }
  let recognition;
  try { recognition = new Recognition(); }
  catch {
    status.textContent = 'Voice recognition could not start. Tap “I’m ready” or listen again.';
    $('#retry-voice').hidden = false;
    return;
  }
  run.recognition = recognition;
  recognition.lang = 'en-US';
  recognition.continuous = true;
  recognition.interimResults = false;
  status.textContent = 'Starting microphone… You can also tap.';
  let lastFinal = -1;
  let error = '';
  recognition.onstart = () => {
    if (state.capture === run) status.textContent = 'Listening for “ready”, “cheese”, or “kimchi”.';
  };
  recognition.onresult = event => {
    if (state.capture !== run || run.recognition !== recognition) return;
    for (let i = Math.max(event.resultIndex, lastFinal + 1); i < event.results.length; i++) {
      if (!event.results[i].isFinal) continue;
      lastFinal = i;
      const command = event.results[i][0].transcript.trim();
      if (/^(?:i(?:['’]m| am) |we(?:['’]re| are) |say )?(?:ready|cheese|kimchi)[!.?]*$/i.test(command)) run.ready?.();
    }
  };
  recognition.onerror = event => {
    if (state.capture !== run) return;
    error = event.error;
    status.textContent = error === 'not-allowed' || error === 'service-not-allowed'
      ? 'Microphone permission was denied. Tap “I’m ready” to take each photo.'
      : 'Voice recognition paused. Tap “I’m ready” or listen again.';
  };
  recognition.onend = () => {
    if (state.capture !== run || run.recognition !== recognition) return;
    run.recognition = null;
    if (!error) status.textContent = 'Listening paused. Tap “I’m ready” or listen again.';
    $('#retry-voice').hidden = error === 'not-allowed' || error === 'service-not-allowed';
  };
  try {
    recognition.start();
  } catch {
    run.recognition = null;
    status.textContent = 'Voice recognition could not start. Tap “I’m ready” or listen again.';
    $('#retry-voice').hidden = false;
  }
}

function waitForReady(run, index) {
  $('#ready-label').textContent = `Photo ${index + 1} of 8`;
  $('#pose-prompt').hidden = false;
  return new Promise(resolve => {
    const { signal } = run.controller;
    const finish = () => {
      run.ready = null;
      $('#ready-shot').onclick = null;
      signal.removeEventListener('abort', finish);
      $('#pose-prompt').hidden = true;
      resolve();
    };
    run.ready = finish;
    $('#ready-shot').onclick = finish;
    signal.addEventListener('abort', finish, { once: true });
  });
}

function countdown(signal) {
  let seconds = Number($('#timer').value);
  $('#countdown').textContent = String(seconds);
  return new Promise(resolve => {
    function finish() {
      clearInterval(timer);
      signal.removeEventListener('abort', finish);
      $('#countdown').textContent = '';
      resolve();
    }
    const timer = setInterval(() => {
      if (--seconds === 0) finish();
      else $('#countdown').textContent = String(seconds);
    }, 1000);
    signal.addEventListener('abort', finish, { once: true });
  });
}

function endCapture() {
  const run = state.capture;
  if (!run) return;
  state.capture = null;
  run.controller.abort();
  run.recognition?.abort();
  run.stream?.getTracks().forEach(track => track.stop());
  $('#video').srcObject = null;
  $('#video').hidden = $('#demo-canvas').hidden = true;
  $('#voice-capture').disabled = false;
  $('#voice-status').textContent = '';
  $('#retry-voice').hidden = $('#cancel-capture').hidden = $('#pose-prompt').hidden = true;
  $('#camera-welcome').hidden = $('#start-capture').hidden = false;
  $('#shot-progress').textContent = '8 photos';
  $('#camera-status').textContent = 'Your camera stays off until you enable it.';
}

async function capture(demo = false) {
  if (state.capture) return;
  const run = { controller: new AbortController(), stream: null, recognition: null, ready: null };
  state.capture = run;
  const { signal } = run.controller;
  const voice = $('#voice-capture').checked;
  $('#voice-capture').disabled = true;
  state.photos = []; state.selected = [];
  state.print = { layout: 'matching', stickers: [] };
  state.activeSticker = null; state.publishedStrip = null;
  updatePrintControls();
  $('#camera-welcome').hidden = $('#start-capture').hidden = true;
  $('#cancel-capture').hidden = false;
  $('#camera-status').textContent = demo ? 'Demo photos' : 'Opening camera…';
  if (!demo) {
    try {
      const deviceId = $('#camera-select').value;
      const stream = await navigator.mediaDevices.getUserMedia({ video: deviceId ? { deviceId: { exact: deviceId } } : true, audio: false });
      if (signal.aborted) { stream.getTracks().forEach(track => track.stop()); return; }
      run.stream = stream;
      $('#video').srcObject = stream;
      $('#video').hidden = false;
      await $('#video').play();
      if (signal.aborted) return;
      $('#camera-status').textContent = 'Camera on';
    } catch {
      if (!signal.aborted) { endCapture(); $('#camera-status').textContent = 'Camera unavailable. Check permission or try demo photos.'; }
      return;
    }
  }
  if (voice) startVoice(run);
  for (let index = 0; index < 8; index++) {
    if (demo) { drawDemo($('#demo-canvas'), index); $('#demo-canvas').hidden = false; }
    await waitForReady(run, index);
    if (signal.aborted) return;
    if (!voice) await countdown(signal);
    if (signal.aborted) return;
    const canvas = makeCanvas(600, 450);
    if (demo) drawDemo(canvas, index); else drawPhotoCover(canvas.getContext('2d'), $('#video'), 0, 0, 600, 450);
    state.photos.push(canvas);
    $('#shot-progress').textContent = `${index + 1} of 8 photos`;
  }
  endCapture();
  fetch(apiUrl('/api/telemetry/capture'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ event: 'completed' }) }).catch(() => {});
  buildSelection(); show('select');
}

function buildSelection() {
  const grid = $('#photo-grid'); grid.replaceChildren(); state.selected = [];
  $('#select-continue').disabled = true; $('#selection-count').textContent = '0 / 4 selected';
  state.photos.forEach((photo, index) => {
    const button = document.createElement('button'); button.className = 'photo-choice'; button.setAttribute('aria-label', `Select photo ${index + 1}`);
    button.setAttribute('aria-pressed', 'false');
    const image = document.createElement('img'); image.src = photo.toDataURL(); button.append(image);
    button.onclick = () => {
      if (state.selected.includes(index)) state.selected = state.selected.filter(value => value !== index);
      else if (state.selected.length < 4) state.selected.push(index);
      Array.from(grid.children).forEach((item, photoIndex) => {
        const order = state.selected.indexOf(photoIndex);
        item.classList.toggle('selected', order !== -1);
        item.setAttribute('aria-pressed', String(order !== -1));
        item.dataset.order = order === -1 ? '' : String(order + 1);
      });
      $('#selection-count').textContent = `${state.selected.length} / 4 selected`;
      $('#select-continue').disabled = state.selected.length !== 4;
    };
    grid.append(button);
  });
}

$('#frame-continue').onclick = () => show('camera');
$('#try-demo').onclick = () => capture(true);
$('#enable-camera').onclick = () => capture(false);
$('#start-capture').onclick = () => capture(false);
$('#cancel-capture').onclick = endCapture;
$('#back-frame').onclick = () => { endCapture(); show('frame'); };
$('#retry-voice').onclick = () => { if (state.capture) startVoice(state.capture); };
window.addEventListener('pagehide', endCapture);
$('#select-continue').onclick = () => {
  show('style');
  $('#color-options').hidden = true;
  $('#change-frame').setAttribute('aria-expanded', 'false');
  renderFilters();
  renderStrip();
};
$('#retake-all').onclick = () => $('#retake-dialog').showModal();
$('#confirm-retake').onclick = () => { $('#retake-dialog').close(); show('camera'); };
$('#keep-photos').onclick = () => $('#retake-dialog').close();
$('#back-select').onclick = () => show('select');
$('#caption').oninput = renderStrip; $('#show-date').onchange = renderStrip;
function saveDataUrl(dataUrl, filename = 'fourfold.jpg') {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  link.click();
}
function saveStrip(canvas, filename = 'fourfold-strips-together.jpg') {
  saveDataUrl(canvas.toDataURL('image/jpeg', .92), filename);
}
function saveStripSide(sheet, side, prefix = 'fourfold-strip') {
  const width = sheet.width / 2;
  const canvas = makeCanvas(width, sheet.height);
  canvas.getContext('2d').drawImage(sheet, side * width, 0, width, sheet.height, 0, 0, width, sheet.height);
  saveStrip(canvas, `${prefix}-${side === 0 ? 'left' : 'right'}.jpg`);
}
$('#save-local').onclick = () => saveStrip($('#strip-preview'), 'fourfold-preview.jpg');
$('#save-local-left').onclick = () => saveStripSide($('#strip-preview'), 0, 'fourfold-preview');
$('#save-local-right').onclick = () => saveStripSide($('#strip-preview'), 1, 'fourfold-preview');
$('#publish').onclick = async () => {
  renderStrip(); $('#publish').disabled = true; $('#upload-status').textContent = 'Preparing your photos and private QR…';
  try {
    const linkResponse = await fetch(apiUrl('/api/session-link'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    if (!linkResponse.ok) throw new Error((await linkResponse.json()).error || 'Could not create a pickup QR');
    const sessionLink = await linkResponse.json();
    const qrImage = new Image();
    qrImage.src = sessionLink.qrDataUrl;
    await qrImage.decode();
    const publishedCanvas = renderStripCanvas(qrImage);
    const strip = state.publishedStrip = publishedCanvas.toDataURL('image/jpeg', .92);
    const pickupImage = new Image();
    pickupImage.src = strip;
    await pickupImage.decode();
    $('#pickup-strip').getContext('2d').drawImage(pickupImage, 0, 0);
    const photos = await Promise.all(state.photos.map(canvas => new Promise(resolve => canvas.toBlob(blob => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.readAsDataURL(blob); }, 'image/jpeg', .86))));
    const response = await fetch(apiUrl('/api/sessions'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: sessionLink.id, strip, photos, eventName: $('#event-name').value, shareToGallery: $('#share-gallery').checked }) });
    if (!response.ok) throw new Error((await response.json()).error || 'Upload failed');
    const result = await response.json();
    if (result.id !== sessionLink.id || result.url !== sessionLink.url) throw new Error('The pickup QR did not match this session.');
    $('#qr-image').src = sessionLink.qrDataUrl; $('#pickup-link').href = result.url;
    $('#expiry-label').textContent = `Available for seven days, until ${new Date(result.expiresAt).toLocaleString()}.`;
    $('#local-warning').hidden = Boolean((await (await fetch(apiUrl('/api/config'))).json()).publicUrl);
    show('pickup');
  } catch (error) { $('#upload-status').textContent = `${error.message} You can still save a preview without a QR code.`; }
  finally { $('#publish').disabled = false; }
};
$('#new-session').onclick = () => location.reload();
$('#pickup-save').onclick = () => saveDataUrl(state.publishedStrip, 'fourfold-strips-together.jpg');
$('#pickup-save-left').onclick = () => saveStripSide($('#pickup-strip'), 0);
$('#pickup-save-right').onclick = () => saveStripSide($('#pickup-strip'), 1);
$('#fullscreen').onclick = () => document.documentElement.requestFullscreen?.();
$('#settings-button').onclick = async () => { $('#settings').showModal(); try { const stream = await navigator.mediaDevices.getUserMedia({ video: true }); stream.getTracks().forEach(track => track.stop()); const devices = await navigator.mediaDevices.enumerateDevices(); $('#camera-select').replaceChildren(new Option('Default camera', ''), ...devices.filter(device => device.kind === 'videoinput').map((device, index) => new Option(device.label || `Camera ${index + 1}`, device.deviceId))); } catch { $('#hosting-status').textContent = 'Allow camera access to list connected cameras.'; } };
$('#event-name').oninput = event => { $('#event-label').textContent = event.target.value || 'A little get-together'; };
function updateTimerHint() {
  $('#timer-hint').textContent = $('#voice-capture').checked
    ? 'Voice shutter · No countdown'
    : `${$('#timer').value} seconds after you tap “I’m ready”`;
}
$('#timer').onchange = $('#voice-capture').onchange = updateTimerHint;
fetch(apiUrl('/api/config')).then(response => response.json()).then(config => { $('#hosting-status').textContent = config.publicUrl ? `Phone downloads use ${config.publicUrl}` : 'Local preview links open on this computer. Configure PUBLIC_URL for phone pickup.'; $('#gallery-consent').hidden = !config.galleryEnabled; }).catch(() => {});
