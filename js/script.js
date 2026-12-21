// ================================
// ТОХИРГОО
// ================================
const AUTO_TIME = 4000; // хэдэн мс тутам солигдох (4000 = 4 секунд)

const top_ = document.getElementById('top');
const slides = [...document.querySelectorAll('.slide')];
const dotsBox = document.getElementById('dots');
let current = 0;
let timer = null;

// ================================
// ЦЭГҮҮД ҮҮСГЭХ
// ================================
slides.forEach((_, i) => {
  const dot = document.createElement('button');
  dot.className = 'dot';
  dot.setAttribute('aria-label', `${i + 1}-р слайд`);
  dot.addEventListener('click', () => { goTo(i); restart(); });
  dotsBox.appendChild(dot);
});
const dots = [...dotsBox.children];

// ================================
// ЗУРГИЙН ЕРӨНХИЙ ӨНГИЙГ ОЛОХ
// ================================
function getImageColor(img) {
  const size = 40;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, size, size);

  // Файлыг шууд (file://) нээвэл энд алдаа гарч болно → catch дээр нөөц өнгө авна
  const data = ctx.getImageData(0, 0, size, size).data;

  let r = 0, g = 0, b = 0, total = 0;
  for (let i = 0; i < data.length; i += 4) {
    const R = data[i], G = data[i + 1], B = data[i + 2];
    const max = Math.max(R, G, B);
    const min = Math.min(R, G, B);
    if (max < 25 || min > 235) continue;      // хэт хар, хэт цагааныг алгасна
    const weight = 1 + (max - min) / 32;      // тод өнгөнд илүү жин өгнө
    r += R * weight; g += G * weight; b += B * weight;
    total += weight;
  }
  if (!total) return null;
  return [r / total, g / total, b / total].map(Math.round);
}

function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Слайд бүрийн өнгийг нэг удаа тооцоод хадгална
function colorOf(slide) {
  if (slide._color) return slide._color;
  const img = slide.querySelector('img');
  let color = null;
  try {
    if (img && img.complete && img.naturalWidth) color = getImageColor(img);
  } catch (e) {
    color = null;
  }
  if (!color) color = hexToRgb(slide.dataset.color || '#1e3a8a');
  slide._color = color;
  return color;
}

// Градиентийн өнгийг солих
function applyColor(slide) {
  const [r, g, b] = colorOf(slide);
  const dark = (v) => Math.round(v * 0.55);           // дээд хэсэг — бараан
  const light = (v) => Math.round(v + (255 - v) * 0.35); // дунд хэсэг — цайвар
  top_.style.setProperty('--c1', `rgb(${dark(r)}, ${dark(g)}, ${dark(b)})`);
  top_.style.setProperty('--c2', `rgb(${light(r)}, ${light(g)}, ${light(b)})`);
}

// ================================
// СЛАЙДЕРЫН ҮНДСЭН ЛОГИК
// ================================
function render() {
  const n = slides.length;
  slides.forEach((slide, i) => {
    let pos = i - current;
    if (pos > n / 2) pos -= n;
    if (pos < -n / 2) pos += n;
    slide.dataset.pos = Math.abs(pos) > 2 ? 'hidden' : pos;
  });
  dots.forEach((d, i) => d.classList.toggle('active', i === current));
  applyColor(slides[current]);
}

function goTo(i) {
  current = (i + slides.length) % slides.length;
  render();
}
const next = () => goTo(current + 1);
const prev = () => goTo(current - 1);

function start() { timer = setInterval(next, AUTO_TIME); }
function stop() { clearInterval(timer); }
function restart() { stop(); start(); }

// Хажуугийн слайд дээр дарвал тэр рүү шилжинэ
slides.forEach((slide, i) => {
  slide.addEventListener('click', () => {
    if (i !== current) { goTo(i); restart(); }
  });
});

// Хулгана дээр нь байхад зогсоно
const slider = document.getElementById('slider');
slider.addEventListener('mouseenter', stop);
slider.addEventListener('mouseleave', start);

// Гарын сум
document.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight') { next(); restart(); }
  if (e.key === 'ArrowLeft') { prev(); restart(); }
});

// Утсан дээр шудрах
let startX = 0;
slider.addEventListener('touchstart', (e) => { startX = e.touches[0].clientX; }, { passive: true });
slider.addEventListener('touchend', (e) => {
  const dx = e.changedTouches[0].clientX - startX;
  if (Math.abs(dx) > 40) { dx < 0 ? next() : prev(); restart(); }
});

// ================================
// ЗУРАГ АЧААЛАГДАХ / АЛДАА
// ================================
slides.forEach((slide) => {
  slide.style.setProperty('--fallback', slide.dataset.color || '#222');
  const img = slide.querySelector('img');
  const onReady = () => {
    slide._color = null;                               // өнгийг дахин тооцно
    if (slide === slides[current]) applyColor(slide);
  };
  img.addEventListener('load', onReady);
  img.addEventListener('error', () => { slide.classList.add('no-img'); onReady(); });
  if (img.complete && img.naturalWidth === 0 && img.src) slide.classList.add('no-img');
});

document.querySelectorAll('.poster').forEach((poster) => {
  const img = poster.querySelector('img');
  poster.dataset.title = img.alt;
  const fail = () => poster.classList.add('no-img');
  img.addEventListener('error', fail);
  if (img.complete && img.naturalWidth === 0) fail();
});

// Эхлүүлэх
render();
start();
