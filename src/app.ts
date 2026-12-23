import { type StandaloneView } from './engine/view';
import { applyLanguage, lower, markSettingsResume, onLanguageChange, settingsResumePending, t } from './engine/i18n';
import { mountTuning } from './engine/tuning';
import { Controls, bindGamepad, bindKeyboard, guardInput } from './engine/controls';
import type { Services } from './engine/services';
import { Hud, bindDeck, releaseDeck, setStickSide, stickSide } from './engine/deck';
import { showInputLog } from './engine/inputLog';
import { canSwitchLayout, measureFit, startLayout, type LayoutMode, type ScreenFit } from './engine/layout';
import { save, saved } from './engine/save';
import { playMusic } from './engine/music';
import { THEME_MUSIC } from './f1/music';
import { unlockAudio } from './engine/audio';
import { startClock, track } from './f1/metrics';
import { challengeOn, dayOf } from './f1/daily';
import { showDaily } from './f1/screens/daily';
import { F1_TUNING } from './f1/tuning';
import { CHAMPIONSHIP_LAYOUTS, FREE_LAYOUTS, LAYOUTS, layoutById, type CircuitLayout } from './f1/layouts';
import { DESIGNER_DRAFT_ID, designerDraft } from './f1/designerDraft';
import { dropKeptRace, keptLap, keptRace, type KeptRace } from './f1/raceSave';
import { RACE_LAPS, lapsFrom, seasonLength } from './f1/laps';
import { curtainDown, curtainFirstUp, curtainIsDown, curtainUp } from './f1/screens/curtain';
import { YOUTUBE, firstFrameReady, gameHidden, gameReady, onHidden } from './engine/host';
import { askModel, device, expectBusy, lines, note, noteConsole, sightChanged, watchFrames, watchFreezes, watchLongTasks } from './engine/logbook';
import { showStill } from './f1/screens/backdropStill';
import { showSplash } from './f1/screens/splash';
import { useLayoutSwitch } from './f1/settingsRows';
import { applyMotion, applyText, motionReduced, onMotionChange } from './f1/access';
import { reportProblem, watchCrashes } from './f1/crashes';
import { forgetChangedCircuits } from './f1/circuitHash';
import { chooseCircuit, TYRE_PICKS, type GameMode, type TyrePick } from './f1/circuitSelect';
import type { DryCompound } from './f1/tyres';
import { showChampionship } from './f1/screens/championship';
import { loadSeason, newSeason, recordRound, roundSeed, saveSeason, seasonOver, standings, teamOf } from './f1/championship';
import { awardTitle } from './f1/medals';
import { onUnlocked, unlock, unlockedAchievements } from './f1/achievements';
import { startPlayAchievements } from './f1/playAchievements';
import { onReminderTapped, planReminders, shouldAsk } from './f1/reminder';
import { askReminder } from './f1/screens/reminderAsk';
import { PlayGames, playGamesBuild } from './engine/playGames';
import { achievementToast, hintToast } from './f1/screens/celebrate';
import { listenForBack, pressBack } from './engine/backButton';
import { newSeed } from './engine/rng';
import { openCircuits, savedUnlocks, unlockCircuit } from './f1/unlocks';
import { CAPTURE } from './f1/capture';
import { REEL_TIMING, loadScript, showIndex, stepUrl, type ShowStep } from './f1/showreel';
import { captionsOn, showCaption } from './f1/captions';
import { PAYWALL, circuitsOpen, openShop, ownsChampionship } from './f1/purchase';
import { loadRecords } from './f1/records';
import type { RaceOptions } from './f1/race';
import { TEAMS, teamById, type Seat } from './f1/teams';
import { NORMAL, difficultyById } from './f1/difficulty';
import { DRY, WEATHERS, weatherById } from './f1/weather';
import { roundForecast } from './f1/forecast';
import { openReport, reportOpen } from './f1/report';

const screen = document.getElementById('screen')!;
const deck = document.getElementById('deck')!;

const app = document.getElementById('app')!;

// (the save and the chosen language's words are ready by now: f1/boot.ts)
// (LANGUAGE in the settings: the menus are built once, so a change builds the open one again, the settings still open;
// in a race the new language shows from the next screen)
applyLanguage();
onLanguageChange(() => {
  if (racingOn || !MENU_SCREENS.has(menuName)) return;
  if (menuName === 'menu') markSettingsResume();
  void route();
});
// (TEXT: LARGE in the settings, from the start)
applyText();
applyMotion();
globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener?.('change', () => applyMotion());
// (records and ghosts on a circuit an update has reshaped were set on another track: forgotten)
forgetChangedCircuits(LAYOUTS);

// The layout: every device starts in the handheld one. The player can switch
// to the desktop layout (a wide screen with the deck laid over it as a HUD)
// with SCREEN in the settings (on a device with a mouse or trackpad) or the V
// key, and back; the choice is kept on the device.
const savedLayout = () => {
  const v = saved('settings', 'layout');
  return typeof v === 'string' ? v : null;
};
// (the capture build's showreel: the desktop layout in a landscape window, the handheld one in a portrait one, unless the address says)
const showreel = CAPTURE && showIndex(window.location.search) !== undefined;
let layout: LayoutMode = showreel && !/[?&](desktop|mobile)\b/.test(window.location.search) ? (window.innerWidth > window.innerHeight ? 'desktop' : 'handheld') : startLayout(window.location.search, savedLayout());
if (showreel) {
  document.documentElement.classList.add('showreel');
  // (and all its motion, whatever the phone asks: access.ts)
  applyMotion();
}
function applyLayout(): void {
  const desktop = layout === 'desktop';
  document.documentElement.classList.toggle('desktop', desktop);
  // the deck sits over the screen as a HUD on desktop, under it on a phone
  if (desktop) screen.append(deck);
  else app.append(deck);
}
applyLayout();

const controls = new Controls();
bindKeyboard(controls);
bindGamepad(controls);
unlockAudio();
// (the play stats: the game launched, and the time in it from now)
track('launch');
startClock();
// the phone's back button (in the Android app): each screen's own back, and on the menu's first screen a second press
// to leave
void listenForBack(() => hintToast('PRESS BACK AGAIN TO EXIT'));
// (with ?debug, a press of it by hand: __back())
if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { __log: () => ({ device: device(), notes: lines() }), __back: () => pressBack(performance.now() / 1000, () => hintToast('PRESS BACK AGAIN TO EXIT'), () => console.log('exit')) });
bindDeck(deck, controls);
setStickSide(deck, stickSide());
guardInput(controls, () => releaseDeck(deck));
const services: Services = { controls, hud: new Hud(deck) };
// ?inputlog lists the input events the page receives, for debugging controls on a device
if (new URLSearchParams(window.location.search).has('inputlog')) showInputLog(document.getElementById('app')!, controls);

/** Size the screen element: full column width and a height to suit the phone, or the window on a desktop. */
function sizeScreen(): ScreenFit {
  const fit = measureFit(layout);
  screen.style.width = `${fit.width * fit.scale}px`;
  screen.style.height = `${fit.height * fit.scale}px`;
  // (on a phone the deck floats over the screen's lower part: what it covers, for the race's panels to keep clear of)
  const controls = deck.querySelector<HTMLElement>('.controls');
  const cover = fit.desktop || !controls ? 0 : deck.offsetHeight - controls.offsetTop;
  screen.style.setProperty('--deck-cover', `${cover}px`);
  return fit;
}

/** What a window resize (or a layout switch) does: re-fit the screen and tell the running view. */
let onResize: () => void = () => sizeScreen();
window.addEventListener('resize', () => onResize());

/** The player switches layout: no reload, the game carries on in the new shape. */
function switchLayout(): void {
  layout = layout === 'desktop' ? 'handheld' : 'desktop';
  save('settings', 'layout', layout);
  controls.clearAll();
  releaseDeck(deck);
  applyLayout();
  onResize();
}
// (SCREEN in the settings)
useLayoutSwitch({ now: () => layout, can: () => canSwitchLayout(), set: (mode) => mode !== layout && switchLayout() });
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyV' && canSwitchLayout() && !e.repeat && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) switchLayout();
});

/** This page's address with ?circuit set to `id` (or removed: null) and ?mode to a mode other than a race (or removed); other flags (?tune, ?debug…) stay. */
function withCircuit(id: string | null, mode: GameMode | 'tutorial' | 'shop' = 'race'): string {
  const url = new URL(window.location.href);
  if (id) url.searchParams.set('circuit', id);
  else url.searchParams.delete('circuit');
  if (mode !== 'race') url.searchParams.set('mode', mode);
  else url.searchParams.delete('mode');
  return url.href;
}

/** A menu choice saved last time, by id (null for none): the last circuit raced (highlighted first in the menu), and the team, difficulty, weather and qualifying chosen there. */
const choice = (name: string): string | null => {
  const v = saved('choices', name);
  return typeof v === 'string' ? v : null;
};
const savedTeam = () => teamById(choice('team')) ?? TEAMS[0];
const savedSeat = (): Seat => (choice('seat') === '1' ? 1 : 0);
const savedDifficulty = () => difficultyById(choice('difficulty')) ?? NORMAL;
const savedWeather = () => weatherById(choice('weather')) ?? DRY;
const clockWeather = () => WEATHERS.find((w) => w.id === savedWeather().id) ?? DRY;
const savedQualifying = () => choice('qualifying') === 'on';
const savedSeasonLaps = () => seasonLength(Number(choice('season-laps'))).laps;
const savedLaps = () => lapsFrom(choice('laps'));
const savedTyres = (): TyrePick => TYRE_PICKS.find((t) => t === choice('tyres')) ?? 'auto';
/** A Quick Race's start tyres in the dry: undefined for the pit wall's pick (AUTO). */
const startTyres = (): DryCompound | undefined => {
  const t = savedTyres();
  return t === 'auto' ? undefined : t;
};
const asMode = (v: string | null): GameMode => (v === 'timetrial' || v === 'timeattack' || v === 'championship' || v === 'daily' ? v : 'race');
const savedMode = (): GameMode => asMode(choice('mode'));

/** RESUME RACE picked on the menu: the kept race (raceSave.ts) the next race screen picks up */
let resumeNext: KeptRace | undefined;
/**
 * The race kept on the device, if it can still be come back to: its circuit's still there, and a Championship round's
 * still the season's next (a season moved on or started afresh since: it's thrown away).
 */
function keptToOffer(): KeptRace | undefined {
  const k = keptRace();
  if (!k) return undefined;
  const season = k.mode === 'championship' ? loadSeason() : undefined;
  const stale =
    !layoutById(k.circuit) ||
    (k.mode === 'championship' &&
      (!season || seasonOver(season) || season.round !== k.round || season.rounds[season.round] !== k.circuit || k.seed !== roundSeed(season, season.round)));
  if (stale) {
    dropKeptRace();
    return undefined;
  }
  return k;
}

/** The screen showing now (the menu or a race): closed before the next one opens. */
let current: { close(): void } | undefined;
/** Counts screen changes: a screen that finishes opening after a newer change is closed at once. */
let routeId = 0;
/**
 * The TUNE panel (laps, grid, AI pace, camera): a developer's, only with ?debug, mounted with the first race; values
 * are kept on the device. Without it a race runs on the defaults (whatever was tuned on the device before).
 */
let tuning: ReturnType<typeof mountTuning<typeof F1_TUNING>> | undefined;

/**
 * Show the screen the address asks for: ?circuit=<id> races there (?mode=timetrial: a Time Trial there;
 * ?mode=championship: the season's round there), ?mode=championship alone the Championship screen; otherwise
 * the circuit menu. Moving between them changes the address (so the browser's
 * back button works) without loading the page again: the screen before is
 * closed and the next one opened in its place.
 */
async function route(): Promise<void> {
  const id = ++routeId;
  // the capture build's showreel: the step the address is on (?show alone: the first), the next one's address
  const showAt = CAPTURE ? showIndex(window.location.search) : undefined;
  if (showAt !== undefined && !SCRIPT.length) SCRIPT = loadScript(captionsOn(window.location.search));
  const showStep: ShowStep | undefined = showAt === undefined ? undefined : SCRIPT[showAt];
  // (past the last step, or the address a step short of the right one: the menu, no showreel any more)
  if (showAt !== undefined && !showStep) {
    history.replaceState(null, '', stepUrl(window.location.href, 0, undefined));
    location.reload();
    return;
  }
  const showNext = () => navigate(stepUrl(window.location.href, showAt! + 1, SCRIPT[showAt! + 1]));
  // (the address right for the step: ?show alone, or a circuit that isn't the step's)
  if (showStep && stepUrl(window.location.href, showAt!, showStep) !== window.location.href) history.replaceState(null, '', stepUrl(window.location.href, showAt!, showStep));
  note(`screen ${window.location.search.replace(/^\?/, '') || 'menu'}`);
  // (a screen opening takes a moment: no freeze reported for it)
  expectBusy(5);
  // the curtain down over the screen going (going to a race, with its loading card), then the screen closed behind it
  const params0 = new URLSearchParams(window.location.search);
  const going = params0.get('circuit') === DESIGNER_DRAFT_ID ? designerDraft() : layoutById(params0.get('circuit'));
  // (a showreel's model: the circuit as a turning 3D model on the card, nothing raced)
  const model = showStep?.kind === 'model' ? layoutById(showStep.circuit ?? null) : undefined;
  await curtainDown(going ? { layout: going, line: raceLine(params0.get('mode')) } : model ? { layout: model, line: '', hold: 0, glass: !!current && !!racingOn } : undefined);
  if (id !== routeId) return;
  // (a showreel's model over a race: the race kept on behind the card, blurred, till the next race's is built)
  const behind = !!model && !!current && !!racingOn;
  // (the screen going failing to close never keeps the next from opening: the curtain would stay down, the page black)
  try {
    if (!behind) current?.close();
  } catch (e) {
    reportLater(e);
  }
  if (!behind) {
    current = undefined;
    racingOn = undefined;
  }
  // (nothing held on one screen carries over to the next)
  controls.clearAll();
  releaseDeck(deck);
  const params = new URLSearchParams(window.location.search);
  // a showreel's model: the card stays up for its seconds, then the next step
  if (model && showStep) {
    if (showStep.caption && captionsOn(window.location.search)) showCaption(showStep.caption, showStep.secs);
    setTimeout(() => id === routeId && showNext(), showStep.secs * 1000);
    return;
  }
  // a showreel's screen (the menu, the shop, ...): on for its seconds, then the next step
  if (showStep?.kind === 'screen' && showStep.caption && captionsOn(window.location.search)) showCaption(showStep.caption, showStep.secs - 0.6);
  if (showStep?.kind === 'screen') setTimeout(() => id === routeId && showNext(), showStep.secs * 1000);
  // (and a screen longer than the picture, the shop: panned down from its top to its foot while it's up)
  if (CAPTURE && showStep?.kind === 'screen') {
    const began = performance.now();
    const pan = (now: number) => {
      const t = (now - began) / (showStep.secs * 1000);
      if (id !== routeId || t >= 1) return;
      const u = Math.max(0, Math.min(1, (t - 0.2) / 0.65));
      screen.scrollTop = (screen.scrollHeight - screen.clientHeight) * u * u * (3 - 2 * u);
      requestAnimationFrame(pan);
    };
    requestAnimationFrame(pan);
  }
  // (a circuit straight from the track designer: ?circuit=designer-draft)
  const layout = params.get('circuit') === DESIGNER_DRAFT_ID ? designerDraft() : layoutById(params.get('circuit'));
  // (and a draft edited in the designer since it was last driven)
  if (layout?.id === DESIGNER_DRAFT_ID) forgetChangedCircuits([layout], LAYOUTS);
  const mode = asMode(params.get('mode'));
  // a new player: the controls lap first, on the first circuit
  if (!layout && mode !== 'championship' && needsControlsLap()) {
    history.replaceState(null, '', withCircuit(LAYOUTS[0].id, 'tutorial'));
    return route();
  }
  try {
    if (params.get('mode') === 'tutorial' && layout) await showRace(id, layout, 'tutorial');
    else if (mode === 'championship' && !layout) await showSeason(id);
    else if (mode === 'daily' && !layout) await showDailyScreen(id);
    else if (params.get('mode') === 'shop' && !layout) await showCarShopScreen(id);
    else if (!layout) await showMenu(id);
    else await showRace(id, layout, mode, showStep?.kind === 'race' ? { step: showStep, next: showNext } : undefined);
  } catch (e) {
    // (a screen that failed to open: the curtain lifted all the same, on whatever got up, rather than black for good;
    // a race that failed, back to the menu)
    reportLater(e);
    if (id !== routeId) return;
    curtainUp();
    // (the controls lap failing counts as seen: the menu, not the lap again)
    if (params.get('mode') === 'tutorial') save('progress', 'onboarded', true);
    if (layout) navigate(withCircuit(null));
  }
}

/** An error caught to keep the game going, still reported (as nothing caught it: the crash reports, crashes.ts). */
function reportLater(e: unknown): void {
  setTimeout(() => {
    throw e;
  });
}

/** The line under a race's name on its loading card: the mode (a Championship's round) and the weather. */
function raceLine(mode: string | null): string {
  if (mode === 'tutorial') return t('CONTROLS LAP');
  if (mode === 'daily') return `${t('DAILY CHALLENGE')} · ${t(challengeOn(dayOf()).weather.name)}`;
  const season = mode === 'championship' ? loadSeason() : undefined;
  const what = season ? `${t('CHAMPIONSHIP')} · ${t('ROUND {n} OF {total}', { n: season.round + 1, total: season.rounds.length })}` : t(mode === 'timetrial' ? 'TIME TRIAL' : mode === 'timeattack' ? 'TIME ATTACK' : 'QUICK RACE');
  if (season) return `${what} · ${t('FORECAST: {name}', { name: t(roundForecast(roundSeed(season, season.round), 1).name) })}`;
  // (against the clock, the weather's the same all session: a Quick Race's changeable is dry there)
  const weather = mode === 'timetrial' || mode === 'timeattack' ? clockWeather() : savedWeather();
  return `${what} · ${t(weather.name)}`;
}

/** which menu screen is up, for a report made from it (the dashboard says where it came from) */
let menuName = 'menu';
/** the menu screens a language change builds again (menuName's values) */
const MENU_SCREENS = new Set(['menu', 'championship', 'daily', 'car-shop']);
/** the race on now (its circuit and mode), if one is */
let racingOn: { circuit: string; mode: string } | undefined;
// (an error nothing caught: to the play stats, with the screen it happened on; src/f1/crashes.ts)
watchCrashes(() => (racingOn ? { name: 'race', ...racingOn } : { name: menuName }));
// the logbook (engine/logbook.ts): what led up to an error or a REPORT, which carry it; the console's warnings and
// errors in it, the app put away and brought back, the phone's model asked for; and freezes (a frame over 3 s late,
// the app in sight all along) reported as errors, a few lengths apart
noteConsole();
askModel();
// (the game starting up: its first screens built)
expectBusy(5);
onHidden((hidden) => {
  note(hidden ? 'app hidden' : 'app shown');
  // (the reminders planned afresh as the app's put away: played today, today's is dropped)
  if (hidden) void planReminders();
  // (the gap the app was away for isn't a freeze: no frames run while it's out of sight)
  sightChanged();
});
// (not while the curtain's down: a race being built behind it takes a moment on a slow phone, and that's no freeze)
watchFreezes((seconds) => reportProblem(`Freeze: ${seconds < 5 ? '3-5' : seconds < 10 ? '5-10' : 'over 10'} s without a frame`), () => gameHidden() || curtainIsDown());
// slow stretches too, short of a freeze: a rate under 40 fps held for 5 s, or hitches (frames over 100 ms), reported with
// the stretch's numbers, the long tasks in it, the heap, and the screen and picture quality (the logbook's notes and the
// device come along); long tasks (200 ms or more of script) in the logbook
watchLongTasks();
watchFrames((stats, extra) => {
  const where = racingOn ? 'race' : 'menu';
  const what = stats.fps < 40 ? `${stats.fps < 15 ? 'under 15' : stats.fps < 25 ? '15-25' : stats.fps < 30 ? '25-30' : '30-40'} fps` : `hitches up to ${stats.worst < 200 ? '100-200' : stats.worst < 500 ? '200-500' : 'over 500'} ms`;
  reportProblem(`Slow ${where}: ${what}`, { perf: { ...stats, ...extra } });
}, () => gameHidden() || curtainIsDown());
// REPORT on every menu screen (the race has its own, on the pause screen): a little button in the column's top
// right corner, shown while a menu's up; the screen as it is, to draw on and say what's wrong (src/f1/report.ts)
const menuReport = document.createElement('button');
menuReport.className = 'menu-report';
menuReport.type = 'button';
menuReport.setAttribute('aria-label', t('Report a problem with this screen'));
menuReport.innerHTML = `<span aria-hidden="true">⚑</span> ${t('REPORT')}`;
// (on the press's release: in a cross-origin frame on a phone a tap's click can go astray)
{
  let armed = false;
  menuReport.addEventListener('pointerdown', () => (armed = true));
  menuReport.addEventListener('pointerleave', () => (armed = false));
  menuReport.addEventListener('pointerup', () => {
    if (armed && !reportOpen()) void openReport({ mode: menuName }, [menuReport]);
    armed = false;
  });
}
// (not on YouTube: a report goes to the game's own backend)
if (!YOUTUBE) document.getElementById('app')?.append(menuReport);

/** Go to `url` (this page with other flags) and show its screen. */
function navigate(url: string): void {
  history.pushState(null, '', url);
  void route();
}
window.addEventListener('popstate', () => void route());

/**
 * The race's code fetched in the background once the menu's settled (the browser idle), so the first race starts
 * sooner: the menu's backdrop already brings the 3D, but not the race view (and nothing 3D where there's no backdrop).
 */
let raceFetched = false;
function fetchRaceSoon(): void {
  if (raceFetched) return;
  raceFetched = true;
  const fetchIt = () => void import('./f1/race').catch(() => (raceFetched = false));
  if ('requestIdleCallback' in window) window.requestIdleCallback(fetchIt, { timeout: 4000 });
  else setTimeout(fetchIt, 1500);
}

async function showMenu(id: number): Promise<void> {
  // the menu: all touch, no deck; the screen fills the column
  menuScreen();
  fetchRaceSoon();
  menuName = 'menu';
  // the landing screen's anthem (it starts with the first tap: browsers allow no sound before one)
  playMusic(THEME_MUSIC);
  const closed = new AbortController();
  // a race going on behind the menu (loaded once it's up), on the circuit last picked
  let stopBackdrop = () => {};
  current = { close: () => closed.abort() };
  const kept = keptToOffer();
  const picking = chooseCircuit(screen, services, LAYOUTS, layoutById(choice('circuit')), savedTeam(), savedDifficulty(), savedWeather(), savedQualifying(), savedMode(), savedLaps(), openNow(), closed.signal, savedTyres(), kept && { about: lower(`${kept.name} · ${keptLap(kept)}${kept.mode === 'championship' ? ` · ${t('ROUND {n}', { n: (kept.round ?? 0) + 1 })}` : ''}`) });
  curtainUp();
  stopBackdrop = raceBehind(closed.signal);
  // (the app, after a first day's play: a daily reminder offered, once)
  if (shouldAsk()) askReminder(screen, closed.signal);
  const picked = await picking;
  if (id !== routeId) return stopBackdrop();
  // (a race needs the GPU: the backdrop stops; the Championship, Daily Challenge and SHOP screens carry it on)
  if (picked.resume || !(picked.shop || picked.mode === 'championship' || picked.mode === 'daily')) stopBackdrop();
  // RESUME RACE: back to the kept race (its own set-up, not the menu's)
  if (picked.resume && kept) {
    resumeNext = kept;
    navigate(withCircuit(kept.circuit, kept.mode));
    return;
  }
  save('choices', 'circuit', picked.layout.id);
  save('choices', 'team', picked.team.id);
  save('choices', 'seat', String(picked.seat));
  save('choices', 'difficulty', picked.difficulty.id);
  save('choices', 'weather', picked.weather.id);
  save('choices', 'qualifying', picked.qualifying ? 'on' : 'off');
  save('choices', 'laps', String(picked.laps));
  save('choices', 'tyres', picked.tyres);
  save('choices', 'mode', picked.mode);
  // SHOP: the car looks to pick from
  if (picked.shop) return navigate(withCircuit(null, 'shop'));
  // (a Championship picks its own circuits, and the Daily Challenge has the day's: to their screens)
  navigate(withCircuit(picked.mode === 'championship' || picked.mode === 'daily' ? null : picked.layout.id, picked.mode));
}

/** The circuit the menu's backdrop races on: the one last picked, if it's open, else the first. */
const backdropCircuit = (): CircuitLayout => {
  const last = layoutById(choice('circuit'));
  return last && openNow().has(last.id) ? last : LAYOUTS[0];
};

/**
 * A race going on behind a menu screen (the menu, the Championship's, the Daily Challenge's): a still of it up at once, so the screen never
 * opens on black, the live race (loaded then) fading in over it, on the circuit last picked; gone when `signal`
 * aborts. Gives back a stop for the live race (once a race is picked: its view needs the GPU).
 */
function raceBehind(signal: AbortSignal): () => void {
  let still = showStill(screen);
  let stop = () => {};
  // (when the screen closes the race is handed on rather than stopped: the next menu screen carries it on; a race has it stopped)
  let park = (s: () => void) => s();
  const unwatch = onMotionChange(() => {
    if (signal.aborted) return;
    // (MOTION changed: less motion takes the live race away for its still; full brings it back)
    stop();
    stop = () => {};
    still.remove();
    still = showStill(screen);
    if (!motionReduced()) start();
  });
  signal.addEventListener('abort', () => {
    unwatch();
    park(stop);
    still.remove();
  });
  const start = () => {
    void import('./f1/screens/menuBackdrop').then((m) => {
      park = m.parkBackdrop;
      if (!signal.aborted) stop = m.startBackdrop(screen, backdropCircuit(), still);
    });
  };
  start();
  return () => stop();
}

/** The screen fills the column (the menus: all touch, no deck). */
function menuScreen(): void {
  document.documentElement.classList.add('menu');
  const fillScreen = () => {
    screen.style.width = '100%';
    screen.style.height = '100%';
  };
  fillScreen();
  onResize = fillScreen;
}

/** The circuits open for a Quick Race, a Time Attack or a Time Trial now (in the Google Play build, without the Championship bought: the first only). */
const freeIds = FREE_LAYOUTS.map((l) => l.id);
const openNow = () => CAPTURE ? new Set(LAYOUTS.map((l) => l.id)) : circuitsOpen(ownsChampionship(), LAYOUTS[0].id, openCircuits(LAYOUTS.map((l) => l.id), savedUnlocks(), Object.keys(loadRecords().circuits), freeIds), freeIds);
/** A new player: never done (or skipped) the controls lap, and nothing played yet (no records, no season, nothing unlocked). */
const needsControlsLap = () => !CAPTURE && saved('progress', 'onboarded') !== true && !Object.keys(loadRecords().circuits).length && !loadSeason() && !savedUnlocks().length;
/** A circuit the Championship just unlocked (said on its screen once). */
let justUnlocked: string | undefined;
/** The Championship was just won (celebrated on its screen once). */
let justWon = false;
/** ms the showreel's title is up, started from its button, before the reel goes on by itself */
const REEL_TITLE_MS = 2200;
/** The capture build's showreel, built on first use. */
let SCRIPT: ShowStep[] = [];

/** The Championship screen: the season so far and the way on (the next round, a new season, or back to the menu). */
async function showSeason(id: number): Promise<void> {
  menuScreen();
  menuName = 'championship';
  playMusic(THEME_MUSIC);
  const closed = new AbortController();
  current = { close: () => closed.abort() };
  // (the race behind it, as behind the menu)
  raceBehind(closed.signal);
  // (the Google Play build, the Championship not bought yet: its shop first)
  if (!ownsChampionship()) {
    const { showShop } = await import('./f1/screens/shop');
    menuName = 'shop';
    curtainUp();
    const got = await showShop(screen, services, openShop(), closed.signal);
    if (id !== routeId) return;
    if (got === 'back') return navigate(withCircuit(null));
    menuName = 'championship';
  }
  const season = loadSeason();
  const showing = showChampionship(screen, services, season, justUnlocked, { team: savedTeam(), seat: savedSeat(), qualifying: savedQualifying(), laps: savedSeasonLaps() }, closed.signal, justWon, (on) => save('choices', 'qualifying', on ? 'on' : 'off'));
  justWon = false;
  curtainUp();
  const action = await showing;
  justUnlocked = undefined;
  if (id !== routeId) return;
  if (action === 'race' && season) navigate(withCircuit(season.rounds[season.round], 'championship'));
  else if (typeof action === 'object') {
    // a new season with the team and qualifying picked for it (kept as the choices), and the difficulty from
    // the settings: a round on every circuit
    const { team, seat, qualifying, laps } = action.new;
    save('choices', 'team', team.id);
    save('choices', 'seat', String(seat));
    save('choices', 'qualifying', qualifying ? 'on' : 'off');
    save('choices', 'season-laps', String(laps));
    // (a round of the season before, kept mid-race, isn't this season's to come back to)
    dropKeptRace();
    saveSeason(newSeason({ seed: newSeed(), team, seat, difficulty: savedDifficulty().id, qualifying, rounds: CHAMPIONSHIP_LAYOUTS.map((l) => l.id), total: 11, laps }));
    void route();
  } else navigate(withCircuit(null));
}

/** The Daily Challenge's screen: today's challenge, its board, and PLAY. */
async function showDailyScreen(id: number): Promise<void> {
  menuScreen();
  menuName = 'daily';
  playMusic(THEME_MUSIC);
  const closed = new AbortController();
  current = { close: () => closed.abort() };
  raceBehind(closed.signal);
  const today = challengeOn(dayOf());
  const showing = showDaily(screen, services, today, closed.signal);
  curtainUp();
  const action = await showing;
  if (id !== routeId) return;
  navigate(action === 'play' ? withCircuit(today.layout.id, 'daily') : withCircuit(null));
}

/** The shop: the looks your streak has earned for your car, to equip. */
async function showCarShopScreen(id: number): Promise<void> {
  menuScreen();
  menuName = 'car-shop';
  playMusic(THEME_MUSIC);
  const closed = new AbortController();
  current = { close: () => closed.abort() };
  raceBehind(closed.signal);
  const { showCarShop } = await import('./f1/screens/carShop');
  const showing = showCarShop(screen, services, savedTeam(), closed.signal);
  curtainUp();
  await showing;
  if (id !== routeId) return;
  navigate(withCircuit(null));
}

async function showRace(id: number, layout: CircuitLayout, mode: GameMode | 'tutorial', show?: { step: ShowStep; next: () => void }): Promise<void> {
  racingOn = { circuit: layout.id, mode };
  // the Daily Challenge: today's circuit only (another, or yesterday's left open: to today's screen)
  const today = mode === 'daily' ? challengeOn(dayOf()) : undefined;
  if (today && today.layout.id !== layout.id) {
    history.replaceState(null, '', withCircuit(null, 'daily'));
    return route();
  }
  // (a draft from the designer: a quick race or a time trial, never a Championship round)
  // a Championship round: the season's next round (any other circuit: back to its screen)
  if (layout.id === DESIGNER_DRAFT_ID && mode === 'championship') mode = 'race';
  const season = mode === 'championship' ? loadSeason() : undefined;
  // (a round of a Championship not bought, or a circuit not open: to the Championship's screen, its shop first)
  if (mode === 'championship' && (!ownsChampionship() || !season || seasonOver(season) || season.rounds[season.round] !== layout.id)) {
    history.replaceState(null, '', withCircuit(null, 'championship'));
    return route();
  }
  document.documentElement.classList.remove('menu');
  if (new URLSearchParams(location.search).has('debug')) tuning ??= mountTuning(screen, 'f1', F1_TUNING);
  let raceOn: typeof import('./f1/race').raceOn;
  try {
    ({ raceOn } = await import('./f1/race'));
  } catch {
    // (the race's code couldn't be fetched: offline on a first race, or the build replaced under the page: back to
    // the menu, the curtain up, rather than a loading card for good)
    if (id !== routeId) return;
    curtainUp();
    hintToast("COULDN'T LOAD THE RACE");
    navigate(withCircuit(null));
    return;
  }
  if (id !== routeId) return;
  // (the screen measured now: a turn of the phone while the race's code loaded is in the measure)
  const fit = sizeScreen();
  const toSeason = () => navigate(withCircuit(null, 'championship'));
  const quit = season
    ? toSeason
    : today
      ? () => navigate(withCircuit(null, 'daily'))
    : layout.id === DESIGNER_DRAFT_ID
      ? () => {
          // (a draft from the track designer: back to it)
          // (designer.html served, index.html as built beside the game: vite.designer.config.ts)
          window.location.href = `./${import.meta.env.VITE_DESIGNER_PAGE ?? 'designer.html'}`;
        }
    : mode === 'tutorial'
      ? () => {
          // (done or skipped: either way, not shown on its own again)
          save('progress', 'onboarded', true);
          navigate(withCircuit(null));
        }
      : () => navigate(withCircuit(null));
  let options: RaceOptions = season
    ? {
        team: teamOf(season.drivers[season.you]), difficulty: difficultyById(season.difficulty) ?? NORMAL, qualifying: season.qualifying, laps: season.laps ?? RACE_LAPS,
        championship: {
          season,
          onDone: (finish, out) => {
            recordRound(season, finish, out);
            saveSeason(season);
            // the season won: into the trophy cabinet
            if (seasonOver(season) && standings(season)[0]?.driver === season.you) {
              awardTitle();
              justWon = true;
              for (const a of unlock(['champion'])) achievementToast(a);
            }
            // reaching the next round's circuit unlocks it for a Quick Race and a Time Trial
            const next = season.rounds[season.round];
            if (next && !openNow().has(next)) {
              unlockCircuit(next);
              justUnlocked = next;
            }
            toSeason();
          },
        },
      }
    : mode === 'tutorial'
      ? { team: savedTeam(), seat: savedSeat(), difficulty: NORMAL, weather: DRY, mode: 'tutorial' }
    : today
      ? { team: savedTeam(), seat: savedSeat(), difficulty: NORMAL, weather: today.weather, mode: 'timeattack', daily: { day: today.day } }
      : { team: savedTeam(), seat: savedSeat(), difficulty: savedDifficulty(), weather: mode === 'timetrial' || mode === 'timeattack' ? clockWeather() : savedWeather(), qualifying: savedQualifying(), laps: savedLaps(), startTyres: mode === 'timetrial' || mode === 'timeattack' ? undefined : startTyres(), mode: mode === 'timetrial' || mode === 'timeattack' ? mode : 'race' };
  // RESUME RACE: the kept race picked up (a Quick Race with the set-up it was started with; a Championship round as the season has it)
  const resume = resumeNext && resumeNext.circuit === layout.id && (resumeNext.mode === 'championship') === !!season ? resumeNext : undefined;
  resumeNext = undefined;
  if (resume && !season) {
    const k = resume.setup;
    options = {
      team: teamById(k.team) ?? savedTeam(), seat: k.seat === 1 ? 1 : 0, difficulty: difficultyById(k.difficulty) ?? NORMAL, weather: weatherById(k.weather) ?? DRY,
      qualifying: resume.grid !== undefined, laps: k.laps, startTyres: k.startTyres, mode: 'race',
    };
  }
  if (resume) options = { ...options, resume };
  // (the pause screen's MAIN MENU: to the main menu from any mode; a designer's draft goes back to the designer)
  if (season || today) options = { ...options, toMenu: () => navigate(withCircuit(null)) };
  // (a showreel's race: that step's team and weather, the director's plan, and on to the next step when it's over)
  if (show) {
    const { step } = show;
    options = {
      ...options, team: teamById(step.team) ?? TEAMS[0], seat: 0, difficulty: NORMAL, weather: weatherById(step.weather) ?? DRY, qualifying: false, laps: 3, startTyres: undefined,
      toMenu: show.next, show: { events: step.events ?? [], secs: step.secs, ceremonySecs: REEL_TIMING.ceremony, captions: captionsOn(window.location.search), caption: step.caption, shot: step.shot, start: step.start, flyover: step.flyover },
    };
  }
  const view: StandaloneView = await raceOn(layout, show ? show.next : quit, options)({ host: screen, services, tuning, fit });
  if (id !== routeId) {
    view.dispose();
    return;
  }
  current = { close: () => view.dispose() };
  onResize = () => view.resize(sizeScreen());
  curtainUp();
}

// (the Google Play build: the store up from the start, so a Championship bought on another install comes back)
if (PAYWALL) openShop();
// (and Google Play Games: achievements unlocked there too, those from before sent once signed in)
if (playGamesBuild()) {
  const play = startPlayAchievements(PlayGames, unlockedAchievements());
  onUnlocked((ids) => void play.report(ids));
}
// (the app's daily reminders: planned on start, and a tap on one opens the Daily Challenge)
void planReminders();
onReminderTapped(() => navigate(withCircuit(null, 'daily')));
void opening();

/**
 * The game opening: the title splash first, unless the address goes straight to a race or a mode (a link, the
 * track designer); then the screen the address asks for (the menu, or a new player's controls lap).
 */
async function opening(): Promise<void> {
  const params = new URLSearchParams(window.location.search);
  // YouTube Playables: its own loading screen in place of the splash; told the first frame's drawn, and that the game
  // can be played once its first screen is up (engine/host.ts)
  if (YOUTUBE) {
    requestAnimationFrame(() => firstFrameReady());
    void curtainFirstUp().then(() => gameReady());
    void route();
    return;
  }
  if (!params.has('circuit') && !params.has('mode') && !settingsResumePending()) {
    // (the capture build's showreel: nothing drawn or heard until its START button, pressed once the screen is whole
    // and the recorder running; then the title plays through by itself. ?debug keeps the plain tap)
    const gated = showreel && !params.has('debug');
    if (CAPTURE && gated) await (await import('./f1/screens/reelGate')).showReelGate();
    menuScreen();
    document.documentElement.classList.add('splash-up');
    // (the theme from the start: it sounds with the first tap)
    playMusic(THEME_MUSIC);
    const splash = showSplash(screen, backdropCircuit(), controls, gated ? REEL_TITLE_MS : undefined);
    // (the race's code meanwhile: a new player's controls lap is next)
    fetchRaceSoon();
    current = { close: () => {
      splash.close();
      document.documentElement.classList.remove('splash-up');
    } };
    curtainUp();
    await splash.started;
  }
  void route();
}
