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

const normal = { snow: false, decorations: false, greeting: null, fireworks: null };
const christmas = { ...normal, snow: true, decorations: true };
const advent = { ...christmas, greeting: 'Besinnliche Feiertage' };
const christmasDay = { ...christmas, greeting: 'Frohe Weihnachten' };
const newyearEve = { ...normal, greeting: 'Guten Rutsch' };
const newyear = { ...normal, greeting: 'Frohes Neues Jahr', fireworks: 'newyear' };

const seasonalChangesForYear = (year) => {
  const december23 = new Date(Date.UTC(year, 11, 23));
  const daysSinceTuesday = (december23.getUTCDay() - 2 + 7) % 7;
  december23.setUTCDate(23 - daysSinceTuesday - 8);
  const adventDay = december23.toISOString().slice(0, 10);

  const january1 = new Date(Date.UTC(year, 0, 1));
  const daysUntilTuesday = (2 - january1.getUTCDay() + 7) % 7;
  january1.setUTCDate(8 + daysUntilTuesday);
  const newyearEnd = january1.toISOString().slice(0, 10);

  return [
    [year + '-01-01T00:00:00.000', newyear],
    [newyearEnd + 'T20:00:00.000', normal],
    [adventDay + 'T00:00:00.000', advent],
    [year + '-12-24T00:00:00.000', christmasDay],
    [year + '-12-27T00:00:00.000', newyearEve],
    [year + '-12-31T00:00:00.000', { ...newyearEve, fireworks: 'silvester' }],
  ];
};

export const selectAnnouncement = ({ now = new Date(), preview = null, allowPreview = false } = {}) => {
  if (allowPreview && preview === 'none') return null;
  if (allowPreview && preview && preview !== 'auto') return announcements.find((entry) => entry.preview === preview) ?? null;
  const wallTime = berlinWallTime(now);
  return announcements.find((entry) => entry.displayFrom <= wallTime && wallTime < entry.displayUntil) ?? null;
};

export const selectSeasonalState = ({ now = new Date(), preview = null, allowPreview = false } = {}) => {
  if (allowPreview && preview && preview !== 'auto') {
    if (preview === 'besinnliche-feiertage') return advent;
    if (['christmas', 'christmas-full'].includes(preview)) return christmasDay;
    if (['newyear', 'newyear-greeting'].includes(preview)) return newyear;
    if (preview === 'guten-rutsch') return newyearEve;
    if (preview === 'newyear-eve') return { ...newyearEve, fireworks: 'silvester' };
    if (['snow', 'snow-only'].includes(preview)) return { ...normal, snow: true };
    return normal;
  }

  const wallTime = berlinWallTime(now);
  const year = Number(wallTime.slice(0, 4));
  return seasonalChangesForYear(year).findLast(([start]) => start <= wallTime)?.[1] ?? normal;
};

export const millisecondsUntilNextScheduleChange = (now = new Date()) => {
  const year = Number(berlinWallTime(now).slice(0, 4));
  const boundaries = [
    ...[year, year + 1].flatMap((year) => seasonalChangesForYear(year).map(([time]) => time)),
    ...announcements.flatMap(({ displayFrom, displayUntil }) => [displayFrom, displayUntil]),
  ].map((wallTime) => Date.parse(wallTime + '+01:00')).filter((time) => time > now.getTime());
  return Math.min(2 ** 31 - 1, Math.min(...boundaries) - now.getTime());
};
