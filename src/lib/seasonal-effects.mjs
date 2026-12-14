import { millisecondsUntilNextScheduleChange, nuudelApiUrlForHost, selectSeasonalState } from './announcement-schedule.mjs';
import { createNewYearDecor } from './newyear-decor.mjs';

export const startSeasonalEffects = () => {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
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
    fireworksResize = undefined;
    fireworksCanvas?.remove();
    fireworksCanvas = undefined;
    fireworksContext = undefined;
    fireworksFrame = undefined;
    bursts = [];
  };

  const startFireworks = (profile) => {
    const newyear = profile === 'newyear';
    const motion = !reducedMotion.matches;
    if (document.hidden || fireworksCanvas || (!motion && !newyear)) return;
    const opening = motion && !seenFireworks.has(profile);
    if (motion) seenFireworks.add(profile);
    fireworksProfile = profile;
    fireworksCanvas = document.createElement('canvas');
    fireworksCanvas.className = 'seasonal-fireworks';
    fireworksCanvas.dataset.profile = profile;
    fireworksCanvas.dataset.motion = motion ? 'animated' : 'static';
    fireworksCanvas.setAttribute('aria-hidden', 'true');
    document.body.append(fireworksCanvas);
    fireworksContext = fireworksCanvas.getContext('2d');
    if (!fireworksContext) { removeFireworks(); fireworksProfile = null; return; }
    const context = fireworksContext;
    const decor = newyear ? createNewYearDecor(fireworksCanvas, document.querySelector('.site-header')) : null;
    const hero = document.querySelector('[data-hero-trigger]');
    const warmColors = ['#ffc76e', '#ffe6ad', '#f68436', '#ffb154'];
    const goldColors = ['#ffcc57', '#ffdb83', '#ffad36', '#ffeab5'];
    const random = (min, max) => min + Math.random() * (max - min);
    const pick = (items) => items[Math.floor(Math.random() * items.length)];
    let width, height, mobile, scale;
    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      mobile = width < 600;
      scale = Math.min(1.25, Math.max(mobile ? .55 : .45, Math.min(width, height) / 760));
      const ratio = mobile ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
      fireworksCanvas.width = Math.round(width * ratio);
      fireworksCanvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.lineCap = 'round';
      decor?.resize(width, height, mobile);
    };
    resize();
    fireworksResize = () => {
      resize();
      animate();
    };

    const addBurst = (form, x, y, delay = 0, size = 1) => {
      const willow = form === 'willow';
      const palm = form === 'palm';
      const arms = mobile ? 6 : 8;
      const count = palm ? arms * (mobile ? 7 : 10) : newyear ? (mobile ? 43 : 73) : (mobile ? 23 : 34);
      const palette = newyear ? goldColors : warmColors;
      const color = pick(palette);
      const rotation = random(0, Math.PI * 2);
      const spread = size * random(.89, 1.11);
      bursts.push({
        x, y, start: performance.now() + delay,
        life: willow ? 4.6 : palm ? 4.1 : newyear ? 3.25 : 2.45,
        gravity: willow ? 20 : palm ? 23 : 17,
        drag: willow ? 1.15 : 1.65,
        particles: Array.from({ length: count }, (_, index) => {
          const branch = index % arms;
          const spark = palm && index >= arms;
          const angle = palm ? -2.95 + 2.76 * branch / (arms - 1) : rotation + index * 2 * Math.PI / count + random(-.05, .05);
          const speed = spread * (palm ? 230 + 78 * Math.sin(-angle) : newyear ? random(206, 336) : random(108, 214));
          return {
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - (willow ? 55 : 0),
            split: spark ? random(.23, 1.35) : 0,
            driftX: spark ? random(-39, 39) : 0,
            driftY: spark ? random(-28, 38) : 0,
            life: random(.73, 1),
            tail: willow ? random(.7, 1.08) : palm && !spark ? .82 : random(.30, .58),
            width: spark ? random(.6, 1.1) : palm ? 2 : random(.9, 1.65),
            color: spark || Math.random() < .28 ? pick(palette) : color,
          };
        }),
      });
    };

    const drawFireworks = (time) => {
      fireworksFrame = undefined;
      if (!fireworksCanvas || document.hidden) return;
      const heroRect = hero?.getBoundingClientRect();
      const heroCoverage = heroRect ? Math.max(0, Math.min(heroRect.bottom, height) - Math.max(heroRect.top, 0)) / height : 0;
      const intensity = (newyear ? .40 : .29) + heroCoverage * (newyear ? .55 : .44);
      context.clearRect(0, 0, width, height);
      decor?.draw(time, heroCoverage, motion);
      bursts = bursts.filter((burst) => time - burst.start < burst.life * 1000);
      for (const burst of bursts) {
        const age = (time - burst.start) / 1000;
        for (const particle of burst.particles) {
          const life = burst.life * particle.life;
          if (age <= particle.split || age >= life) continue;
          const fade = Math.min(1, (age - particle.split) / .16) * (1 - (age / life) ** 2) ** 2;
          const headDistance = -Math.expm1(-burst.drag * age) / burst.drag;
          const drift = age - particle.split;
          let x = burst.x * width + scale * (particle.vx * headDistance + particle.driftX * drift);
          let y = burst.y * height + scale * (particle.vy * headDistance + burst.gravity * age ** 2 + particle.driftY * drift);
          context.strokeStyle = particle.color;
          const trailStart = Math.max(particle.split, age - particle.tail);
          const segments = particle.tail > .69 ? 6 : 4;
          for (let segment = 0; segment < segments; segment += 1) {
            const t = age - (age - trailStart) * (segment + 1) / segments;
            const distance = -Math.expm1(-burst.drag * t) / burst.drag;
            const tailX = burst.x * width + scale * (particle.vx * distance + particle.driftX * (t - particle.split));
            const tailY = burst.y * height + scale * (particle.vy * distance + burst.gravity * t ** 2 + particle.driftY * (t - particle.split));
            const taper = 1 - segment / segments;
            const opacity = intensity * fade * taper;
            context.beginPath();
            context.moveTo(x, y);
            context.lineTo(tailX, tailY);
            if (segment === 0) {
              context.globalAlpha = opacity * .24;
              context.lineWidth = particle.width + (newyear ? 3 : 1.6);
              context.stroke();
            }
            context.globalAlpha = opacity;
            context.lineWidth = Math.max(.5, particle.width * taper);
            context.stroke();
            x = tailX;
            y = tailY;
          }
        }
      }
      context.globalAlpha = 1;
      if (motion && (newyear || bursts.length)) fireworksFrame = window.requestAnimationFrame(drawFireworks);
    };

    const animate = () => {
      if (fireworksFrame === undefined) fireworksFrame = window.requestAnimationFrame(drawFireworks);
    };
    if (!motion) {
      animate();
      return;
    }

    const forms = ['crown', 'willow', 'palm'];
    const scheduleNext = (delay) => {
      fireworksTimer = window.setTimeout(() => {
        const chance = Math.random();
        const count = chance < .10 ? 3 : chance < (newyear ? .58 : .34) ? 2 : 1;
        const formIndex = Math.floor(Math.random() * forms.length);
        const x = random(.30, .74);
        addBurst(newyear ? forms[formIndex] : 'crown', x, random(.25, .48), 0, count > 1 ? 1.1 : random(.78, 1.08));
        if (count > 1) addBurst(newyear ? forms[(formIndex + 1) % forms.length] : 'crown',
          x < .5 ? .75 : .29, random(.29, .49), random(90, 400), random(.79, .95));
        if (count > 2) addBurst(newyear ? forms[(formIndex + 2) % forms.length] : 'crown',
          .53, random(.44, .54), random(350, 750), random(.72, .87));
        animate();
        scheduleNext(newyear ? (count > 1 ? random(3250, 4550) : random(2450, 3250)) : random(1950, 3100));
      }, delay);
    };

    if (opening && newyear) {
      addBurst('crown', .71, .30, 0, 1.12);
      addBurst('willow', .30, .33, 470, 1.03);
      addBurst('palm', .57, .51, 1250, 1.13);
      addBurst('crown', .82, .46, 1920, .76);
      addBurst('willow', .42, .39, 2770, .84);
    } else {
      addBurst('crown', .64, .34, 0, newyear ? 1.1 : 1.03);
      if (opening) addBurst('crown', .34, .27, 480, .78);
    }
    animate();
    scheduleNext(opening && newyear ? 4150 : 2250);
  };

  const update = () => {
    const preview = allowPreview ? new URLSearchParams(window.location.search).get('preview') : null;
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
    if (state.fireworks) startFireworks(state.fireworks);
    document.documentElement.classList.toggle('has-seasonal-effects', snowActive || state.decorations || Boolean(fireworksCanvas));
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
  reducedMotion.addEventListener('change', () => {
    removeFireworks();
    update();
  });
  if (allowPreview) {
    if (window.navigation) window.navigation.addEventListener('currententrychange', update);
    else window.addEventListener('popstate', update);
  }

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
