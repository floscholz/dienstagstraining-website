const random = (min, max) => min + Math.random() * (max - min);
const circle = Math.PI * 2;

function drawRibbon(context, x, y, length, radius, band, phase, lean, turns) {
  const count = Math.ceil(length / 2.4);
  const coils = Array.from({ length: count + 1 }, (_, index) => {
    const t = index / count;
    const angle = phase + t * turns * circle;
    const taper = .3 + .7 * Math.sin(Math.PI * (.12 + t * .88)) ** .6;
    const centerX = x + Math.cos(angle) * radius * taper + lean * t;
    const centerY = y + length * t + Math.sin(angle - .45) * radius * .44;
    const edgeX = Math.cos(angle + .72) * band * taper * .5;
    const edgeY = Math.sin(angle + .72) * band * taper * .29;
    return {
      left: [centerX - edgeX, centerY - edgeY],
      right: [centerX + edgeX, centerY + edgeY],
      depth: Math.sin(angle),
      light: .13 + .47 * Math.abs(Math.cos(angle - 1.1)) ** 1.6 + .40 * Math.max(0, Math.cos(angle - .72)) ** 14,
    };
  });

  // Paint the back of the foil first where the turns cross in projection.
  const faces = coils.slice(1).map((tip, index) => ({ tip, root: coils[index] }))
    .sort((a, b) => a.root.depth + a.tip.depth - b.root.depth - b.tip.depth);
  for (const { tip, root } of faces) {
    const light = (root.light + tip.light) / 2;
    const red = 76 + 179 * light;
    const green = 42 + 180 * light;
    const blue = 6 + 118 * light;
    context.fillStyle = 'rgb(' + red + ' ' + green + ' ' + blue + ')';
    context.strokeStyle = context.fillStyle;
    context.lineWidth = .55;
    context.beginPath();
    context.moveTo(...root.left);
    context.lineTo(...root.right);
    context.lineTo(...tip.right);
    context.lineTo(...tip.left);
    context.closePath();
    context.fill();
    context.stroke();
    if (light > .51) {
      context.strokeStyle = 'rgb(255 235 167 / ' + (light - .49) + ')';
      context.beginPath();
      context.moveTo(...root.left);
      context.lineTo(...tip.left);
      context.stroke();
    }
  }
}

export function createNewYearDecor(canvas, header) {
  const context = canvas.getContext('2d');
  const trim = document.createElement('canvas');
  const trimContext = trim.getContext('2d');
  let width, height, mobile, safeLeft, safeRight, safeBottom, headerBottom, ribbons, confetti;

  const resize = (nextWidth, nextHeight, isMobile) => {
    width = nextWidth;
    height = nextHeight;
    mobile = isMobile;
    const style = getComputedStyle(canvas);
    safeLeft = parseFloat(style.getPropertyValue('--seasonal-safe-left')) || 0;
    safeRight = parseFloat(style.getPropertyValue('--seasonal-safe-right')) || 0;
    safeBottom = parseFloat(style.getPropertyValue('--seasonal-safe-bottom')) || 0;
    trim.width = width;
    trim.height = height;
    headerBottom = undefined;
    ribbons = Array.from({ length: mobile ? 6 : 8 }, (_, index) => ({
      side: index % 2, lane: random(.04, .23), start: random(0, 1),
      length: mobile ? random(42, 75) : random(48, 96),
      speed: random(23, 39), phase: random(0, circle), spin: random(.3, .72),
      lean: random(-12, 12), turns: random(1.25, 2.15),
    }));
    confetti = Array.from({ length: mobile ? 22 : 36 }, (_, index) => ({
      lane: random(.04, .96), start: random(0, 1), speed: random(40, 67), phase: random(0, circle),
      size: random(2.5, 5.5), aspect: random(.48, 1.35), angular: index % 4 === 0, silver: index % 3 === 0,
    }));
  };

  const paintTrim = (top) => {
    trimContext.clearRect(0, 0, width, height);
    const scale = mobile ? Math.min(1.12, width / 350) : Math.min(1.38, width / 900);
    for (const side of [0, 1]) {
      const direction = side ? -1 : 1;
      const edge = side ? width - safeRight : safeLeft;
      const lights = side ? [[9, .20, 33, .24], [17, .39, 15, .29], [8, .66, 31, .22]]
        : [[15, .27, 24, .26], [7, .47, 36, .25], [19, .74, 16, .23]];
      for (const [offset, fraction, size, alpha] of lights) {
        const x = edge + direction * offset * scale;
        const y = top + (height - top - safeBottom) * fraction;
        const radius = size * scale;
        const glow = trimContext.createRadialGradient(x, y, 0, x, y, radius);
        glow.addColorStop(0, 'rgb(255 218 150 / ' + alpha + ')');
        glow.addColorStop(.4, 'rgb(245 170 63 / ' + alpha * .62 + ')');
        glow.addColorStop(1, 'rgb(206 113 20 / 0)');
        trimContext.fillStyle = glow;
        trimContext.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      }
      const strands = side ? [[22, 126, 16, 11, 1.8, 24, 2.3], [49, 90, 13, 9, 3.3, 26, 1.4], [78, 40, 10, 7, .5, -12, .95]]
        : [[20, 112, 15, 11, 2.4, 18, 2.05], [44, 80, 14, 8, 3.7, 31, 1.55], [72, 39, 9, 6, 1.3, -9, 1]];
      trimContext.globalAlpha = .90;
      for (const [offset, length, radius, band, phase, lean, turns] of strands) {
        // Mobile greetings start near the left edge, above the longer turns.
        const drop = mobile && !side ? (offset < 30 ? 31 : 58) : 0;
        const origin = mobile && !side && offset < 30 ? 9 : offset;
        drawRibbon(trimContext, edge + direction * origin * scale, top + 4 + drop, length * scale, radius * scale, band * scale, phase, direction * lean * scale, turns);
      }
      trimContext.globalAlpha = 1;
    }
  };

  const draw = (time, intensity, motion) => {
    const top = Math.ceil(header?.getBoundingClientRect().bottom ?? 0);
    if (headerBottom !== top) {
      headerBottom = top;
      paintTrim(top);
    }
    context.globalAlpha = .70 + .30 * intensity;
    context.drawImage(trim, 0, 0);
    if (!motion) {
      context.globalAlpha = 1;
      return;
    }

    const seconds = time / 1000;
    const fall = Math.max(1, height - top - safeBottom);
    const span = width - safeLeft - safeRight;
    for (const ribbon of ribbons) {
      const cycle = fall + ribbon.length;
      const offset = (seconds * ribbon.speed + ribbon.start * cycle) % cycle;
      const fade = Math.min(1, offset / 55, Math.max(0, (cycle * .90 - offset) / 120));
      if (!fade) continue;
      const x = safeLeft + span * (ribbon.side ? 1 - ribbon.lane : ribbon.lane) + Math.sin(seconds * .45 + ribbon.phase) * 13;
      context.globalAlpha = fade * (.40 + .38 * intensity);
      drawRibbon(context, x, top + offset - ribbon.length, ribbon.length, ribbon.length * .16, mobile ? 6 : 6.5,
        ribbon.phase + seconds * ribbon.spin, ribbon.lean, ribbon.turns);
    }

    for (const piece of confetti) {
      const offset = (seconds * piece.speed + piece.start * fall) % fall;
      const fade = Math.min(1, offset / 30, Math.max(0, (fall * .88 - offset) / 90));
      if (!fade) continue;
      const spin = seconds * (1.05 + piece.aspect) + piece.phase;
      const tilt = Math.abs(Math.cos(spin));
      const x = safeLeft + span * piece.lane + Math.sin(spin * .52) * 13;
      const y = top + offset + Math.sin(spin) * 5;
      const shine = Math.round(108 + 143 * Math.max(0, Math.sin(spin + .7)) ** 3);
      context.globalAlpha = fade * (.39 + .27 * intensity);
      context.fillStyle = piece.silver ? 'rgb(' + shine + ' ' + shine + ' ' + Math.min(255, shine + 9) + ')'
        : 'rgb(' + shine + ' ' + Math.round(shine * .77) + ' ' + Math.round(shine * .35) + ')';
      context.save();
      context.translate(x, y);
      context.rotate(piece.phase + Math.sin(spin * .7));
      const wide = piece.size * (.16 + tilt * .84);
      const tall = piece.size * piece.aspect;
      if (piece.angular) {
        context.beginPath();
        context.moveTo(0, -tall / 2);
        context.lineTo(wide / 2, 0);
        context.lineTo(0, tall / 2);
        context.lineTo(-wide / 2, 0);
        context.closePath();
        context.fill();
      } else {
        context.fillRect(-wide / 2, -tall / 2, wide, tall);
      }
      context.restore();
    }
    context.globalAlpha = 1;
  };

  return { resize, draw };
}
