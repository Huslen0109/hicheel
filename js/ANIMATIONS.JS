const loaderEl = document.querySelector('.loader');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Сан ачаалагдаагүй эсвэл хэрэглэгч animation унтраасан бол энгийн сайт хэвээр үлдэнэ
if (typeof gsap === 'undefined' || typeof Lenis === 'undefined' || reduceMotion) {
  loaderEl?.remove();
} else {
  gsap.registerPlugin(ScrollTrigger, SplitText);

  // Хуудсыг үргэлж хамгийн дээрээс эхлүүлнэ
  history.scrollRestoration = 'manual';
  window.scrollTo(0, 0);

  /* ---------- 1. Гөлгөр scroll (Lenis) ---------- */
  const lenis = new Lenis({ anchors: true });   // anchors: menu-ийн #about линкүүд гөлгөр гүйнэ
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
  lenis.stop();                                 // ачаалж дуустал scroll хийлгэхгүй

  // Фонт ачаалагдсаны дараа текстээ хуваана (эс бөгөөс мөр буруу тасарна)
  document.fonts.ready.then(() => {
    const intro = heroIntro();
    playLoader(intro, lenis);

    // Scroll animation-ууд.
    // Дэлгэц desktop ↔ таблет/утас хооронд солигдоход (цонх жижигрүүлэх, таблет эргүүлэх)
    // GSAP бүгдийг нь цэвэрлээд шинэ хэмжээний CSS-ээр дахин үүсгэнэ.
    // Үгүй бол desktop-ийн байрлал (translate, rotate) inline style болж үлдээд
    // утасны CSS-ийг дарчихдаг — нэр дэлгэцээс гарч, гарчиг таслагддаг байсан.
    const mm = gsap.matchMedia();
    mm.add({ desktop: '(min-width: 1025px)', mobile: '(max-width: 1024px)' }, () => {
      heroScrollOut();
      aboutSection();
      educationSection();
      experienceSection();
      communitySection();
      footerSection();
      bgNumbers();
    });

    // Эдгээр нь зөвхөн event listener — нэг л удаа холбоно
    guitarStrings();
    phoneCopy();
    customCursor();
    magneticMenu();
  });
}


/* ---------- 2. Ачаалах дэлгэц: 0% → 100% → дээш гулсана ---------- */
function playLoader(intro, lenis) {
  const countEl = loaderEl.querySelector('.loader-count');
  const counter = { value: 0 };

  gsap.timeline()
    .to(counter, {
      value: 100,
      duration: 1.6,
      ease: 'power2.inOut',
      onUpdate: () => { countEl.textContent = Math.round(counter.value); },
    })
    .to(loaderEl, { yPercent: -100, duration: 1, ease: 'power4.inOut' })
    .add(() => intro.play(), '-=0.55')
    .add(() => {
      loaderEl.remove();
      lenis.start();
    });
}


/* ---------- 3. Нүүр хэсэг гарч ирэх ---------- */
function heroIntro() {
  const main = SplitText.create('.maintxt', { type: 'chars' });
  const port = SplitText.create('.porttxt', { type: 'chars' });
  const name = SplitText.create('.name', { type: 'chars', mask: 'chars' });

  // paused: ачаалах дэлгэц гулсаж эхлэхэд л тоглоно
  return gsap.timeline({ paused: true, defaults: { ease: 'power4.out' } })
    .from(main.chars, { yPercent: 120, rotate: 15, opacity: 0, duration: 1.3, stagger: 0.09 })
    .from(port.chars, { y: 60, opacity: 0, duration: 1, stagger: 0.04 }, '-=1')
    .from(name.chars, { yPercent: 100, duration: 0.9, stagger: 0.04 }, '-=0.7')
    .from('.developer', { opacity: 0, letterSpacing: '0.8em', duration: 1.4 }, '-=0.7');
}

// Доош scroll хийхэд нүүрний текст дээшээ хөөрч алга болно (parallax)
function heroScrollOut() {
  const trigger = { trigger: '.desktop1', start: 'top top', end: 'bottom top', scrub: true };
  gsap.to('.title', { yPercent: -30, opacity: 0, ease: 'none', scrollTrigger: trigger });
  gsap.to('.who', { yPercent: -120, opacity: 0, ease: 'none', scrollTrigger: { ...trigger } });
}


/* ---------- Гарчиг гаргах (слайд бүрт давтан ашиглана) ---------- */
function revealHeading(section) {
  const title = SplitText.create(section.querySelector('.section-title'), { type: 'chars' });
  return gsap.timeline({ defaults: { ease: 'power4.out' } })
    .from(section.querySelector('.eyebrow'), { x: -40, opacity: 0, duration: 0.8 })
    .from(title.chars, { yPercent: 80, rotate: 10, opacity: 0, duration: 1, stagger: 0.05 }, '-=0.5');
}


/* ---------- 4. About ---------- */
function aboutSection() {
  const about = document.querySelector('#about');
  const bio = SplitText.create('.aboutme', { type: 'lines', mask: 'lines' });

  // Онгоцны шугам, онгоц эхэндээ нуугдсан
  gsap.set('.skills', { '--trail': 0, '--plane': 0 });

  const tl = gsap.timeline({
    defaults: { ease: 'power4.out' },
    scrollTrigger: { trigger: about, start: 'top 60%' },   // дэлгэцийн 60%-д хүрэхэд эхэлнэ
  });

  tl.add(revealHeading(about))
    .from(bio.lines, { yPercent: 100, duration: 1, stagger: 0.08 }, '-=0.6')
    .from('.stat', { y: 30, opacity: 0, duration: 0.8, stagger: 0.12 }, '-=0.6')
    .addLabel('count', '<');

  // Тоонууд гүйж өснө: 2000 → 2026, 0 → 3, 0 → 6
  document.querySelectorAll('.stat strong').forEach((el) => {
    tl.from(el, {
      textContent: Number(el.dataset.from || 0),
      duration: 1.6,
      ease: 'power2.out',
      snap: { textContent: 1 },
    }, 'count');
  });

  // Шугам зурагдаж → онгоц гарч → icon-ууд нэг нэгээрээ "ПОП"
  tl.to('.skills', { '--trail': 1, duration: 1.4, ease: 'power2.inOut' }, 0.2)
    .to('.skills', { '--plane': 1, duration: 0.5, ease: 'back.out(3)' }, '>-0.15')
    .from('.skill', { scale: 0, opacity: 0, duration: 0.6, ease: 'back.out(2.5)', stagger: 0.1 }, 0.7);
}


/* ---------- 5. Education ---------- */
function educationSection() {
  const edu = document.querySelector('#edu');

  gsap.timeline({
    defaults: { ease: 'power4.out' },
    scrollTrigger: { trigger: edu, start: 'top 60%' },
  })
    .add(revealHeading(edu))
    .from('.t-item', { x: -80, opacity: 0, duration: 1, stagger: 0.18 }, '-=0.6');

  // Босоо шугам scroll-ын хэрээр зурагдана (scrub)
  gsap.set('.timeline', { '--line': 0 });
  gsap.to('.timeline', {
    '--line': 1,
    ease: 'none',
    scrollTrigger: { trigger: '.timeline', start: 'top 75%', end: 'bottom 55%', scrub: true },
  });
}


/* ---------- 5б. Experience — доош scroll хийхэд card-ууд хажуу тийш гулсана ---------- */
function experienceSection() {
  const section = document.querySelector('#exp');
  const track = section.querySelector('.exp-track');
  const bar = section.querySelector('.exp-progress span');
  section.classList.add('is-horizontal');

  // Хэр хол хажуу тийш гүйх вэ = track-ийн өргөн − дэлгэцийн өргөн
  const distance = () => track.scrollWidth - window.innerWidth;

  const hScroll = gsap.to(track, {
    x: () => -distance(),
    ease: 'none',
    scrollTrigger: {
      trigger: section,
      start: 'top top',
      end: () => '+=' + distance(),
      pin: true,                     // слайдыг дэлгэцэн дээр "хадна"
      scrub: 1,                      // scroll-ыг 1 секунд зөөлөн дагана
      invalidateOnRefresh: true,     // цонхны хэмжээ өөрчлөгдвөл дахин тооцно
      onUpdate: (self) => gsap.set(bar, { scaleX: self.progress }),
    },
  });

  // Слайд руу орж ирэхэд гарчиг, текст гарч ирнэ
  gsap.timeline({
    defaults: { ease: 'power4.out' },
    scrollTrigger: { trigger: section, start: 'top 60%' },
  })
    .add(revealHeading(section))
    .from('.exp-lead, .exp-hint', { y: 30, opacity: 0, duration: 0.8, stagger: 0.1 }, '-=0.6')
    .from('.exp-cards', { y: 80, opacity: 0, duration: 1.2 }, '-=0.9');

  // Card-уудыг холбосон шугам гүйлгэх тусам зурагдана
  gsap.set('.exp-cards', { '--line': 0 });
  gsap.to('.exp-cards', {
    '--line': 1,
    ease: 'none',
    scrollTrigger: {
      trigger: '.exp-cards',
      containerAnimation: hScroll,   // хэвтээ хөдөлгөөнийг дагана
      start: 'left 80%',
      end: 'right 80%',
      scrub: true,
    },
  });

  // Card бүр баруун талаас ороход налуугаас тэгширч гарна
  gsap.utils.toArray('.exp-card').forEach((card) => {
    gsap.from(card, {
      y: 60,
      rotate: 4,
      opacity: 0.25,
      ease: 'power2.out',
      scrollTrigger: {
        trigger: card,
        containerAnimation: hScroll,
        start: 'left 100%',
        end: 'left 60%',
        scrub: true,
      },
    });
  });

  // 0 → 700 гүйж өснө
  const counter = section.querySelector('[data-count]');
  gsap.from(counter, {
    textContent: 0,
    duration: 2,
    ease: 'power2.out',
    snap: { textContent: 1 },
    scrollTrigger: { trigger: counter, containerAnimation: hScroll, start: 'left 85%' },
  });

  // Ард байгаа "03" эсрэг талдаа удаан хөдөлнө
  gsap.to('.desktop4 .bg-number', {
    xPercent: -30,
    ease: 'none',
    scrollTrigger: { trigger: section, start: 'top top', end: () => '+=' + distance(), scrub: true },
  });
}


/* ---------- 5в. Community (нийгмийн идэвх) ---------- */
function communitySection() {
  const section = document.querySelector('#community');
  const lead = SplitText.create('.comm-lead', { type: 'lines', mask: 'lines' });
  const strings = section.querySelectorAll('.string');

  const tl = gsap.timeline({
    defaults: { ease: 'power4.out' },
    scrollTrigger: { trigger: section, start: 'top 60%' },
  });

  tl.add(revealHeading(section))
    .from(lead.lines, { yPercent: 100, duration: 1, stagger: 0.08 }, '-=0.6')
    .from('.comm-card', { y: 60, opacity: 0, duration: 1, stagger: 0.15 }, '-=0.6')
    .from('.fretboard', { x: 200, opacity: 0, duration: 1.4 }, 0.1)
    // Гитарын утсууд зүүнээс баруун тийш "татагдана"
    .fromTo(strings,
      { strokeDasharray: 1000, strokeDashoffset: 1000 },
      { strokeDashoffset: 0, duration: 1.2, ease: 'power2.inOut', stagger: 0.08,
        clearProps: 'strokeDasharray,strokeDashoffset' }, 0.5)
    .from('.fb-ui', { y: 20, opacity: 0, duration: 0.8 }, '-=0.6');

  // 0 → 3 хамтлаг, 0 → 4 хөгжим
  section.querySelectorAll('.comm-stats strong').forEach((el) => {
    tl.from(el, {
      textContent: Number(el.dataset.from || 0),
      duration: 1.2,
      ease: 'power2.out',
      snap: { textContent: 1 },
    }, 1);
  });
}


/* ---------- 5г. Гитарын утас: хулганаар "чавхдана", дуу гаргана ---------- */
function guitarStrings() {
  const svg = document.querySelector('.fretboard svg');
  const button = document.querySelector('.sound-toggle');

  const strings = [...svg.querySelectorAll('.string')].map((path) => {
    const y = Number(path.getAttribute('d').split(' ')[1]);
    return { path, y, freq: Number(path.dataset.freq), cp: { x: 500, y }, grabbed: false, lastDy: null };
  });

  // Утсыг дахин зурна (Q = муруйлтын цэг)
  const draw = (s) => s.path.setAttribute('d', `M0 ${s.y} Q${s.cp.x} ${s.cp.y} 1000 ${s.y}`);

  // Хулганы байрлалыг SVG-ийн координат руу хөрвүүлнэ (эргүүлсэн байсан ч зөв)
  const toSvg = (e) => {
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    return pt.matrixTransform(svg.getScreenCTM().inverse());
  };

  // Утсыг суллахад elastic ease-ээр чичирч байрандаа орно
  const release = (s) => {
    s.grabbed = false;
    playPluck(s.freq);
    s.path.classList.add('is-plucked');
    gsap.to(s.cp, {
      y: s.y,
      duration: 1.4,
      ease: 'elastic.out(1.2, 0.08)',
      overwrite: true,
      onUpdate: () => draw(s),
      onComplete: () => s.path.classList.remove('is-plucked'),
    });
  };

  svg.addEventListener('pointermove', (e) => {
    const p = toSvg(e);
    strings.forEach((s) => {
      const dy = p.y - s.y;
      const crossed = s.lastDy !== null && Math.sign(dy) !== Math.sign(s.lastDy);
      s.lastDy = dy;

      // Утсан дээр хүрэх эсвэл дээгүүр нь гарах үед барьж авна
      if (!s.grabbed && (crossed || Math.abs(dy) < 4)) {
        gsap.killTweensOf(s.cp);
        if (Math.abs(dy) < 18) {
          s.grabbed = true;
        } else {                       // хулгана хурдан гүйвэл шууд чавхдана
          s.cp.x = p.x;
          s.cp.y = s.y + Math.sign(dy) * 24;
          release(s);
          return;
        }
      }

      if (s.grabbed) {
        if (Math.abs(dy) > 18) {
          release(s);                  // хэт татвал мултарч чичирнэ
        } else {
          s.cp.x = p.x;
          s.cp.y = s.y + dy * 2;       // утас хулганыг дагаж нугарна
          draw(s);
        }
      }
    });
  });

  svg.addEventListener('pointerleave', () => {
    strings.forEach((s) => {
      s.lastDy = null;
      if (s.grabbed) release(s);
    });
  });

  // ----- Дуу (Web Audio, Karplus–Strong аргаар гитарын дуу гаргана) -----
  let audioCtx = null;
  let soundOn = false;
  const cache = {};

  function makePluck(freq) {
    const sr = audioCtx.sampleRate;
    const len = Math.floor(sr * 2);
    const buffer = audioCtx.createBuffer(1, len, sr);
    const d = buffer.getChannelData(0);
    const period = Math.round(sr / freq);
    for (let i = 0; i < period; i++) d[i] = Math.random() * 2 - 1;      // эхлээд чимээ
    for (let i = period; i < len; i++) {                                // дараа нь дундажлаад унтарна
      const prev = i - period - 1 >= 0 ? d[i - period - 1] : 0;
      d[i] = 0.996 * 0.5 * (d[i - period] + prev);
    }
    return buffer;
  }

  function playPluck(freq) {
    if (!soundOn || !audioCtx) return;
    cache[freq] = cache[freq] || makePluck(freq);
    const src = audioCtx.createBufferSource();
    const gain = audioCtx.createGain();
    src.buffer = cache[freq];
    gain.gain.value = 0.3;
    src.connect(gain).connect(audioCtx.destination);
    src.start();
  }

  // Браузер дууг зөвхөн товч дарсны дараа л зөвшөөрдөг
  button.addEventListener('click', () => {
    soundOn = !soundOn;
    if (soundOn) {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      audioCtx.resume();
    }
    button.classList.toggle('is-on', soundOn);
    button.querySelector('i').className = soundOn ? 'fa-solid fa-volume-high' : 'fa-solid fa-volume-xmark';
    button.querySelector('span').textContent = soundOn ? 'SOUND ON' : 'SOUND OFF';

    if (soundOn) {                     // асаахад нимгэн утсыг нэг чавхдаж мэдэгдэнэ
      const high = strings[strings.length - 1];
      high.cp.y = high.y + 24;
      release(high);
    }
  });
}


/* ---------- 5д. Footer ---------- */
function footerSection() {
  const footer = document.querySelector('.footer');

  // Гүйдэг тууз: тасралтгүй давтана
  const loop = gsap.to('.marquee-track', { xPercent: -50, duration: 20, ease: 'none', repeat: -1 });

  // Хурдан scroll хийхэд тууз хурдасч, дараа нь аажмаар хэвэндээ орно
  ScrollTrigger.create({
    trigger: footer,
    start: 'top bottom',
    end: 'bottom top',
    onUpdate: (self) => {
      const boost = 1 + Math.min(Math.abs(self.getVelocity()) / 300, 5);
      gsap.to(loop, {
        timeScale: boost,
        duration: 0.15,
        overwrite: true,
        onComplete: () => gsap.to(loop, { timeScale: 1, duration: 1.2, ease: 'power2.out' }),
      });
    },
  });

  // Гарчиг, текст, мөрүүд гарч ирнэ
  gsap.timeline({
    defaults: { ease: 'power4.out' },
    scrollTrigger: { trigger: '.footer-main', start: 'top 70%' },
  })
    .add(revealHeading(footer))
    .from('.footer-text', { y: 30, opacity: 0, duration: 0.8 }, '-=0.6')
    .from('.contact-row', { y: 40, opacity: 0, duration: 0.8, stagger: 0.12 }, '-=0.6');

  // Том нэр үсэг үсгээрээ доороос гарна
  const big = SplitText.create('.footer-bigname', { type: 'chars' });
  gsap.from(big.chars, {
    yPercent: 100,
    opacity: 0,
    duration: 1.2,
    ease: 'power4.out',
    stagger: 0.05,
    scrollTrigger: { trigger: '.footer-bar', start: 'top 95%' },
  });
}


/* ---------- 5е. Компьютер дээр утасны дугаар дээр дарвал хуулна (утсан дээр шууд залгана) ---------- */
function phoneCopy() {
  const phone = document.querySelector('.footer [data-copy]');
  phone.addEventListener('click', async (e) => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    e.preventDefault();
    try {
      await navigator.clipboard.writeText(phone.dataset.copy);
    } catch {
      window.location.href = phone.href;
      return;
    }
    const label = phone.querySelector('.contact-label');
    label.textContent = 'COPIED!';
    phone.classList.add('is-copied');
    setTimeout(() => {
      label.textContent = 'PHONE';
      phone.classList.remove('is-copied');
    }, 1600);
  });
}


/* ---------- 6. Ард байгаа "01", "02" тоо удаан хөдөлнө (parallax) ---------- */
function bgNumbers() {
  gsap.utils.toArray('.desktop2 .bg-number, .desktop3 .bg-number, .desktop5 .bg-number').forEach((num) => {
    gsap.fromTo(num, { yPercent: 20 }, {
      yPercent: -20,
      ease: 'none',
      scrollTrigger: { trigger: num.parentElement, start: 'top bottom', end: 'bottom top', scrub: true },
    });
  });
}


/* ---------- 7. Өөрийн cursor ---------- */
function customCursor() {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;   // утсан дээр хэрэггүй

  const dot = document.querySelector('.cursor-dot');
  const ring = document.querySelector('.cursor-ring');
  document.body.classList.add('has-cursor');
  gsap.set([dot, ring], { xPercent: -50, yPercent: -50, opacity: 0 });

  // quickTo: маш олон удаа дуудахад зориулсан хурдан animation
  const dotX = gsap.quickTo(dot, 'x', { duration: 0.1, ease: 'power3' });
  const dotY = gsap.quickTo(dot, 'y', { duration: 0.1, ease: 'power3' });
  const ringX = gsap.quickTo(ring, 'x', { duration: 0.5, ease: 'power3' });
  const ringY = gsap.quickTo(ring, 'y', { duration: 0.5, ease: 'power3' });

  window.addEventListener('mousemove', (e) => {
    gsap.set([dot, ring], { opacity: 1 });
    dotX(e.clientX); dotY(e.clientY);
    ringX(e.clientX); ringY(e.clientY);
  });

  // Хулгана цонхноос гарахад cursor нуугдана (ирмэг дээр гацаж үлдэхгүй)
  document.documentElement.addEventListener('mouseleave', () => {
    gsap.to([dot, ring], { opacity: 0, duration: 0.3 });
  });

  // Линк, icon, card дээр очиход бөгж томорно
  document.querySelectorAll('a, button, .skill, .t-item, .exp-card, .comm-card').forEach((el) => {
    el.addEventListener('mouseenter', () => ring.classList.add('is-hover'));
    el.addEventListener('mouseleave', () => ring.classList.remove('is-hover'));
  });
}


/* ---------- 8. Menu-ийн линкүүд хулгана руу "соронзон" шиг татагдана ---------- */
function magneticMenu() {
  document.querySelectorAll('.menu a, .to-top').forEach((link) => {
    link.addEventListener('mousemove', (e) => {
      const r = link.getBoundingClientRect();
      gsap.to(link, {
        x: (e.clientX - r.left - r.width / 2) * 0.35,
        y: (e.clientY - r.top - r.height / 2) * 0.35,
        duration: 0.3,
      });
    });
    link.addEventListener('mouseleave', () => {
      gsap.to(link, { x: 0, y: 0, duration: 0.7, ease: 'elastic.out(1, 0.4)' });
    });
  });
}
