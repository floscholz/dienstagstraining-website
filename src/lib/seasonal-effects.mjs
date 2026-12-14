import { millisecondsUntilNextScheduleChange, nuudelApiUrlForHost, selectSeasonalState } from './announcement-schedule.mjs';

export const startSeasonalEffects = () => {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const preview = new URLSearchParams(window.location.search).get('preview');
  const allowPreview = import.meta.env.DEV;
  let trainings = [];
  let snowCanvas, snowContext, snowFrame, snowflakes = [];
  let fireworksCanvas, fireworksContext, fireworksFrame, fireworksTimer, fireworksProfile = null, bursts = [];
  let fireworksResize;
  const seenFireworks = new Set();
  let scheduleTimer;

  const resizeSnow = () => {
    if (!snowCanvas) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.25);
    snowCanvas.width = Math.round(window.innerWidth * ratio);
    snowCanvas.height = Math.round(window.innerHeight * ratio);
    snowContext.setTransform(ratio, 0, 0, ratio, 0, 0);
    snowflakes = Array.from({ length: window.innerWidth < 600 ? 30 : 56 }, () => ({
      x: Math.random() * window.innerWidth, y: Math.random() * window.innerHeight,
      size: 2 + Math.random() * 4.5, speed: 8 + Math.random() * 18,
      drift: -4 + Math.random() * 8, alpha: .16 + Math.random() * .42,
      rotation: Math.random() * Math.PI * 2, spin: (Math.random() - .5) * .3,
      crystal: Math.random() < .32, phase: Math.random() * Math.PI * 2,
    }));
  };

  const drawFlake = (flake, time) => {
    const sway = Math.sin(time / 1800 + flake.phase) * 1.4;
    if (!flake.crystal) {
      snowContext.fillStyle = 'rgba(255,255,255,' + flake.alpha + ')';
      snowContext.beginPath();
      snowContext.arc(flake.x, flake.y, flake.size * .42, 0, Math.PI * 2);
      snowContext.fill();
      return;
    }
    snowContext.save();
    snowContext.translate(flake.x + sway, flake.y);
    snowContext.rotate(flake.rotation);
    snowContext.strokeStyle = 'rgba(246,249,255,' + (flake.alpha * .68) + ')';
    snowContext.lineWidth = .55;
    snowContext.lineCap = 'round';
    for (let arm = 0; arm < 6; arm += 1) {
      snowContext.save();
      snowContext.rotate(arm * Math.PI / 3);
      snowContext.beginPath();
      snowContext.moveTo(0, 0);
      snowContext.lineTo(0, flake.size);
      for (const point of [.48, .72]) {
        snowContext.moveTo(0, flake.size * point);
        snowContext.lineTo(-flake.size * .27, flake.size * (point - .2));
        snowContext.moveTo(0, flake.size * point);
        snowContext.lineTo(flake.size * .27, flake.size * (point - .2));
      }
      snowContext.stroke();
      snowContext.restore();
    }
    snowContext.restore();
  };

  const drawSnow = (time) => {
    if (!snowCanvas || document.hidden || !snowContext) { snowFrame = undefined; return; }
    const delta = Math.min(32, time - (drawSnow.previousTime ?? time)) / 1000;
    drawSnow.previousTime = time;
    snowContext.clearRect(0, 0, window.innerWidth, window.innerHeight);
    snowflakes.forEach((flake) => {
      flake.y += flake.speed * delta;
      flake.x += (flake.drift + Math.sin(time / 1600 + flake.phase) * 1.4) * delta;
      flake.rotation += flake.spin * delta;
      if (flake.y > window.innerHeight + 8) { flake.y = -8; flake.x = Math.random() * window.innerWidth; }
      if (flake.x < -8) flake.x = window.innerWidth + 8;
      if (flake.x > window.innerWidth + 8) flake.x = -8;
      drawFlake(flake, time);
    });
    snowFrame = window.requestAnimationFrame(drawSnow);
  };

  const removeFireworks = () => {
    window.clearTimeout(fireworksTimer);
    window.cancelAnimationFrame(fireworksFrame);
    if (fireworksResize) window.removeEventListener('resize', fireworksResize);
    fireworksResize = undefined;
    fireworksCanvas?.remove();
    fireworksCanvas = undefined;
    fireworksContext = undefined;
    fireworksFrame = undefined;
    bursts = [];
  };

  const startFireworks = (profile) => {
    if (reducedMotion.matches || document.hidden || fireworksCanvas) return;
    const opening = !seenFireworks.has(profile);
    seenFireworks.add(profile);
    fireworksProfile = profile;
    fireworksCanvas = document.createElement('canvas');
    fireworksCanvas.className = 'seasonal-fireworks';
    fireworksCanvas.dataset.profile = profile;
    fireworksCanvas.setAttribute('aria-hidden', 'true');
    document.body.append(fireworksCanvas);
    fireworksContext = fireworksCanvas.getContext('2d');
    if (!fireworksContext) { removeFireworks(); fireworksProfile = null; return; }
    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.25);
      fireworksCanvas.width = Math.round(window.innerWidth * ratio);
      fireworksCanvas.height = Math.round(window.innerHeight * ratio);
      fireworksContext?.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    resize();
    fireworksResize = resize;
    window.addEventListener('resize', fireworksResize, { passive: true });

    const addBurst = (large = false) => {
      const newyear = profile === 'newyear';
      const mobile = window.innerWidth < 600;
      const count = newyear ? (large ? (mobile ? 38 : 58) : (mobile ? 25 : 38)) : (mobile ? 16 : 25);
      const form = Math.random();
      bursts.push({
        x: window.innerWidth * (.14 + Math.random() * .72),
        y: window.innerHeight * (.1 + Math.random() * .42),
        start: performance.now(), life: large ? 2900 : 2100 + Math.random() * 650,
        color: ['#f5d58a', '#fff3d4', '#f0a15e', '#e8c069'][Math.floor(Math.random() * 4)],
        particles: Array.from({ length: count }, (_, index) => {
          const angle = form < .25 ? index * Math.PI * 2 / count : Math.random() * Math.PI * 2;
          return { angle, speed: (large ? 48 : 34) + Math.random() * (large ? 100 : 62), radius: .7 + Math.random() * (large ? 1.1 : .65) };
        }),
        gravity: large ? 35 + Math.random() * 30 : 20 + Math.random() * 24,
      });
    };

    const scheduleNext = (delay) => {
      fireworksTimer = window.setTimeout(() => {
        const large = profile === 'newyear' && Math.random() < .34;
        addBurst(large);
        if (large && Math.random() < .42) addBurst(true);
        fireworksFrame = window.requestAnimationFrame(drawFireworks);
      }, delay);
    };
    const drawFireworks = (time) => {
      if (!fireworksCanvas || !fireworksContext || document.hidden || reducedMotion.matches) return;
      const hero = document.querySelector('[data-hero-trigger]');
      const heroRect = hero?.getBoundingClientRect();
      const heroHeight = heroRect ? Math.max(0, Math.min(heroRect.bottom, innerHeight) - Math.max(heroRect.top, 0)) : 0;
      const inHero = heroHeight > innerHeight * .7;
      const alpha = profile === 'newyear' ? (inHero ? .72 : .28) : (inHero ? .48 : .19);
      fireworksContext.clearRect(0, 0, window.innerWidth, window.innerHeight);
      bursts = bursts.filter((burst) => time - burst.start < burst.life);
      bursts.forEach((burst) => {
        const age = (time - burst.start) / burst.life;
        const fade = (1 - age) * (1 - age);
        burst.particles.forEach((particle) => {
          const seconds = (time - burst.start) / 1000;
          const distance = particle.speed * seconds;
          const x = burst.x + Math.cos(particle.angle) * distance;
          const y = burst.y + Math.sin(particle.angle) * distance + burst.gravity * seconds * seconds;
          fireworksContext.globalAlpha = alpha * fade;
          fireworksContext.fillStyle = burst.color;
          fireworksContext.strokeStyle = burst.color;
          fireworksContext.lineWidth = particle.radius * .7;
          fireworksContext.beginPath();
          fireworksContext.moveTo(x, y);
          fireworksContext.lineTo(x - Math.cos(particle.angle) * Math.min(4, distance * .12), y - Math.sin(particle.angle) * Math.min(4, distance * .12));
          fireworksContext.stroke();
          fireworksContext.beginPath();
          fireworksContext.arc(x, y, particle.radius, 0, Math.PI * 2);
          fireworksContext.fill();
        });
      });
      fireworksContext.globalAlpha = 1;
      if (bursts.length) fireworksFrame = window.requestAnimationFrame(drawFireworks);
      else scheduleNext(profile === 'newyear' ? 3500 + Math.random() * 5000 : 6500 + Math.random() * 7500);
    };

    if (opening && profile === 'newyear') { addBurst(true); addBurst(true); }
    else if (opening) scheduleNext(1600);
    else scheduleNext(1200 + Math.random() * 1800);
    if (bursts.length) fireworksFrame = window.requestAnimationFrame(drawFireworks);
  };

  const update = () => {
    const state = selectSeasonalState({ trainings, preview, allowPreview });
    const snowActive = state.snow && !reducedMotion.matches;
    document.documentElement.classList.toggle('has-seasonal-snow', snowActive);
    document.documentElement.classList.toggle('has-seasonal-decor', state.decorations);
    if (snowActive && !snowCanvas) {
      snowCanvas = document.createElement('canvas');
      snowCanvas.className = 'seasonal-snow';
      snowCanvas.setAttribute('aria-hidden', 'true');
      document.body.append(snowCanvas);
      snowContext = snowCanvas.getContext('2d');
      resizeSnow();
    } else if (!snowActive && snowCanvas) {
      window.cancelAnimationFrame(snowFrame);
      snowCanvas.remove();
      snowCanvas = undefined;
      snowContext = undefined;
      drawSnow.previousTime = undefined;
    }
    if (snowActive && !document.hidden && snowFrame === undefined) snowFrame = window.requestAnimationFrame(drawSnow);
    if (state.fireworks !== fireworksProfile) {
      removeFireworks();
      fireworksProfile = null;
    }
    if (state.fireworks && !reducedMotion.matches) startFireworks(state.fireworks);
    else if (fireworksProfile) { removeFireworks(); fireworksProfile = null; }
    document.documentElement.dataset.seasonalGreeting = state.greeting ?? '';
    document.documentElement.dataset.seasonalFireworks = state.fireworks ?? '';
    window.dispatchEvent(new CustomEvent('seasonal-state', { detail: state }));
    window.clearTimeout(scheduleTimer);
    if (!document.hidden) scheduleTimer = window.setTimeout(update, millisecondsUntilNextScheduleChange(new Date(), trainings) + 10);
  };

  const updateTrainings = (event) => {
    trainings = Array.isArray(event.detail) ? event.detail : [];
    update();
  };
  window.addEventListener('seasonal-trainings', updateTrainings);
  window.addEventListener('resize', () => { resizeSnow(); fireworksResize?.(); }, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      window.cancelAnimationFrame(snowFrame);
      snowFrame = undefined;
      removeFireworks();
    }
    update();
  });
  reducedMotion.addEventListener('change', update);

  if (location.pathname !== '/') {
    const refresh = () => fetch(nuudelApiUrlForHost(location.hostname), { cache: 'no-store', headers: { Accept: 'application/json' } })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error('Nuudel nicht erreichbar')))
      .then((data) => window.dispatchEvent(new CustomEvent('seasonal-trainings', { detail: data.trainings })))
      .catch(() => {});
    refresh();
    window.setInterval(() => { if (!document.hidden) refresh(); }, 60_000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  }
  update();
};
