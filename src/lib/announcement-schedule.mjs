import { announcements } from '../data/announcements.mjs';

export const BERLIN_TIME_ZONE = 'Europe/Berlin';
export const nuudelApiUrlForHost = (hostname) => ['dienstagstraining.de', 'www.dienstagstraining.de'].includes(hostname)
  ? 'https://dienstagstraining.netlify.app/api/nuudel'
  : '/api/nuudel';

export const berlinWallTime = (date = new Date()) => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: BERLIN_TIME_ZONE,
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    fractionalSecondDigits: 3, hourCycle: 'h23',
  }).formatToParts(date).filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]));
  return parts.year + '-' + parts.month + '-' + parts.day + 'T' + parts.hour + ':' + parts.minute + ':' + parts.second + '.' + parts.fractionalSecond;
};

const trainingDates = (trainings) => [...new Set(trainings.map(({ date }) => date).filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date)))].sort();

export const seasonalBoundariesForYear = (year, trainings = []) => {
  const dates = trainingDates(trainings);
  const lastChristmasTraining = dates.filter((date) => date >= year + '-01-01' && date < year + '-12-24').at(-1);
  const firstNewYearTraining = dates.find((date) => date >= (year + 1) + '-01-01' && date < (year + 2) + '-01-01') ?? null;
  return {
    christmasStart: lastChristmasTraining ? lastChristmasTraining + 'T22:00:00.000' : year + '-12-24T00:00:00.000',
    newyearEnd: firstNewYearTraining ? firstNewYearTraining + 'T00:00:00.000' : null,
  };
};

const within = (value, start, end) => start <= value && value < end;

export const selectAnnouncement = ({ now = new Date(), preview = null, allowPreview = false } = {}) => {
  if (allowPreview && preview === 'none') return null;
  if (allowPreview && preview && preview !== 'auto') return announcements.find((entry) => entry.preview === preview) ?? null;
  const wallTime = berlinWallTime(now);
  return announcements.find((entry) => entry.displayFrom <= wallTime && wallTime < entry.displayUntil) ?? null;
};

export const selectSeasonalState = ({ now = new Date(), trainings = [], preview = null, allowPreview = false } = {}) => {
  if (allowPreview && preview && preview !== 'auto') {
    const rutsch = ['guten-rutsch', 'newyear-eve'].includes(preview);
    const newyear = ['newyear', 'newyear-greeting'].includes(preview);
    return {
      snow: ['snow', 'snow-only', 'christmas', 'christmas-full'].includes(preview),
      decorations: ['christmas', 'christmas-full'].includes(preview),
      greeting: ['christmas', 'christmas-full'].includes(preview) ? 'Frohe Weihnachten' : rutsch ? 'Guten Rutsch' : newyear ? 'Frohes Neues Jahr' : null,
      fireworks: preview === 'newyear-eve' ? 'silvester' : preview === 'newyear' ? 'newyear' : null,
    };
  }

  const wallTime = berlinWallTime(now);
  const year = Number(wallTime.slice(0, 4));
  let state = { snow: false, decorations: false, greeting: null, fireworks: null };
  for (const seasonYear of [year - 1, year, year + 1]) {
    const { christmasStart, newyearEnd } = seasonalBoundariesForYear(seasonYear, trainings);
    const christmasEnd = seasonYear + '-12-27T00:00:00.000';
    const newyearStart = (seasonYear + 1) + '-01-01T00:00:00.000';
    const newyearStop = newyearEnd ?? (seasonYear + 1) + '-01-02T00:00:00.000';
    if (within(wallTime, christmasStart, christmasEnd)) {
      state = { snow: true, decorations: true, greeting: 'Frohe Weihnachten', fireworks: null };
      break;
    }
    if (within(wallTime, christmasEnd, newyearStart)) {
      state = {
        snow: false, decorations: false, greeting: 'Guten Rutsch',
        fireworks: within(wallTime, seasonYear + '-12-31T00:00:00.000', newyearStart) ? 'silvester' : null,
      };
      break;
    }
    if (within(wallTime, newyearStart, newyearStop)) {
      state = {
        snow: false, decorations: false, greeting: 'Frohes Neues Jahr',
        fireworks: within(wallTime, newyearStart, (seasonYear + 1) + '-01-02T00:00:00.000') ? 'newyear' : null,
      };
      break;
    }
  }
  return state;
};

export const millisecondsUntilNextScheduleChange = (now = new Date(), trainings = []) => {
  const year = Number(berlinWallTime(now).slice(0, 4));
  const boundaries = [
    ...[year - 1, year, year + 1].flatMap((seasonYear) => {
      const { christmasStart, newyearEnd } = seasonalBoundariesForYear(seasonYear, trainings);
      return [christmasStart, seasonYear + '-12-27T00:00:00.000', seasonYear + '-12-31T00:00:00.000', (seasonYear + 1) + '-01-01T00:00:00.000', (seasonYear + 1) + '-01-02T00:00:00.000', newyearEnd].filter(Boolean);
    }),
    ...announcements.flatMap(({ displayFrom, displayUntil }) => [displayFrom, displayUntil]),
  ].map((wallTime) => Date.parse(wallTime + '+01:00')).filter((time) => time > now.getTime());
  return boundaries.length ? Math.min(...boundaries) - now.getTime() : 24 * 60 * 60 * 1000;
};
