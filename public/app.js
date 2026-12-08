// Lowlands Planner — client
// Vijf beoordelingen met eigen kleuren, plus grijs voor "nog niet beoordeeld".
import {
  applyPackingCheck,
  applyPackingMeta,
  applyPackingQueue,
  dropOp,
  hereOp,
  packingAddOp,
  packingCheckOp,
  packingEditOp,
  packingMetaOp,
  packingRemoveOp,
  packingRestoreOp,
  pendingWalks,
  queueSummary,
  routeOp,
  shouldRetry,
  wishAddOp,
  wishRemoveOp,
  spotAddOp,
  spotRemoveOp,
  tentOp,
  upsertOp,
  walkOp,
  walkRemoveOp,
} from './queue.js'
import { departureAdvice, leavePlan, noAdviceNote, originFor } from './leave.js'
import { BIG_DEVIATION, worstStage } from './calibration.js'
import { isUnconfirmedStatus } from './act-status.js'
import { isProgramNews } from './program-news.js'
import { wishGroups, wishesByUser, wishSignal, WISH_STATUS_RANK } from './wishes.js'
import { EXTRA_PLACES, TENT } from './places.js'
import { PACKING_SOURCE } from './packing.js'
import {
  packingCheckFor,
  packingDuplicate,
  packingMatches,
  packingNote,
  packingProgress,
  packingTrash,
} from './packing-view.js'
import { dayTimelineHtml } from './day-timeline-view.js'
import { walkDaySummary } from './dayplan.js'
import { parseGpx } from './gpx.js'
import { icsFilename, saleIcs } from './ics.js'
import {
  EXPECTED_SALE,
  OFFICIAL_TICKETS_URL,
  SALE_HISTORY,
  TICKET_EDITION_YEAR,
  countdownParts,
  countdownText,
  officialFromState,
  saleDayLabel,
  saleMoment,
  salePattern,
  saleStatus,
} from './tickets.js'
import {
  insideMap,
  metersOnMap,
  SPOT_KINDS,
  spotIcon,
  spotKind,
  spotLabel,
  walkMinutesFor,
} from './spots.js'
import {
  accuracyText,
  GEO_POINTS_KEY,
  mergePointStore,
  readFix,
  straightLineMeters,
  tentState,
  TENT_RADIUS,
} from './geofix.js'
import {
  clockText,
  measuredMinutes,
  startWalk,
  stopWalk,
  validWalk,
  walkedToday,
  walkSeconds,
  WALK_CLOCK_KEY,
} from './walkclock.js'
import { LOWLANDS_DAYS, WEATHER_CACHE_KEY, WEATHER_FRESH_MS, forecastStatus, weatherDays, weatherUrl } from './weather.js'
// De kaart zelf staat in weather-card.js, zodat de preview met verzonnen cijfers
// precies dezelfde kaart toont als het dashboard.
import { weatherCardHtml } from './weather-card.js'
import { homeStage, startCountdown } from './home-plan.js'
import { nsPlannerUrl, TRAIN_WINDOW, TRAINS_CACHE_KEY, TRAINS_FRESH_MS, TRAINS_SOURCE } from './trains.js'

// De wachtrij van offline ingevoerde beoordelingen, keuzes en notities. Deze
// sleutel staat bewust bovenaan: de startcode leest hem al voordat de rest van
// het bestand is uitgevoerd.
const QUEUE_KEY = 'll27:queue'

// De loopklok op het terrein. Staat hier om dezelfde reden als de wachtrij-
// sleutel: de startcode leest hem al meteen, de functies staan verderop.
let walkClockTimer = null

// De aftelling (kaartverkoop en het begin van Lowlands) loopt per seconde door
// zonder de pagina opnieuw te bouwen.
let countdownTimer = null

const LEVELS = [
  { score: 5, label: 'Favoriet', color: '#a855f7' },
  { score: 4, label: 'Heel graag', color: '#22c55e' },
  { score: 3, label: 'Interessant', color: '#eab308' },
  { score: 2, label: 'Twijfel', color: '#f97316' },
  { score: 1, label: 'Overslaan', color: '#ef4444' },
]
const UNRATED_COLOR = '#64748b'

// De categorieën die Lowlands zelf op lowlands.nl/acts gebruikt. Muziek is de
// standaard; de rest zet je per act zelf.
const ACT_KINDS = [
  ['muziek', 'Muziek'],
  ['comedie', 'Comedie'],
  ['wetenschap', 'Wetenschap'],
  ['theater-dans', 'Theater & dans'],
  ['film', 'Film'],
  ['kunst', 'Kunst'],
  ['specials', 'Specials'],
  ['talks', 'Talks'],
  ['literatuur', 'Literatuur'],
  ['onbekend', 'Soort onbekend'],
]

// Waarden uit eerdere versies en uit de oefendata blijven werken.
const KIND_ALIASES = {
  dj: 'muziek',
  cabaret: 'comedie',
  'stand-up': 'comedie',
  theater: 'theater-dans',
  dans: 'theater-dans',
  overig: 'specials',
}

// Onbekend blijft onbekend: de app verzint geen categorie voor een artiest.
function normalizeKind(kind) {
  const value = KIND_ALIASES[kind] || kind || ''
  return ACT_KINDS.some(([v]) => v === value) ? value : 'onbekend'
}

const WEEKDAY_SHORT = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za']
const WEEKDAY_LONG = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag']
const MONTH_LONG = [
  'januari',
  'februari',
  'maart',
  'april',
  'mei',
  'juni',
  'juli',
  'augustus',
  'september',
  'oktober',
  'november',
  'december',
]

// De dagen hangen aan de editie: 2026 is vr 21 t/m zo 23 augustus.
let DAYS = buildDays(null)

function buildDays(festival) {
  const start = new Date(String((festival && festival.startDate) || '2027-08-20') + 'T12:00:00Z')
  if (Number.isNaN(start.getTime())) return []
  return [0, 1, 2].map((offset) => {
    const date = new Date(start.getTime() + offset * 86400000)
    return {
      day: offset + 1,
      label: `${WEEKDAY_SHORT[date.getUTCDay()]} ${date.getUTCDate()}`,
      long: `${WEEKDAY_LONG[date.getUTCDay()]} ${date.getUTCDate()} ${MONTH_LONG[date.getUTCMonth()]}`,
    }
  })
}

function dateRange(festival) {
  const days = buildDays(festival)
  if (!days.length) return ''
  return `${days[0].label} – ${days[2].label} ${MONTH_LONG[new Date(festival.endDate + 'T12:00:00Z').getUTCMonth()]}`
}

// Kleur per festivaldag: koele tinten, bewust ver buiten paars, groen, geel,
// oranje en rood — die zijn al van de beoordelingen.
const DAY_COLORS = { 1: '#38bdf8', 2: '#2dd4bf', 3: '#818cf8' }

const STATUS_LABEL = { confirmed: 'BEVESTIGD', rumor: 'GERUCHT', speculation: 'SPECULATIE', cancelled: 'AFGELAST' }

const state = {
  data: null,
  artistInfo: null,
  artistInfoLoading: false,
  hideSkipped: false,
  printMenu: false,
  authRequired: false,
  tab: 'dashboard',
  day: 1,
  query: '',
  sheetActId: null,
  lastSync: null,
  newsFetchedAt: null,
  busy: false,
  preview: null,
  offline: false,
  importEdition: null,
  importMode: 'merge',
  artFilter: 'alles',
  unratedWho: 'mij',
  kindFilter: 'alles',
  artDay: 'alles',
  artStage: 'alles',
  artStatus: 'bevestigd',
  routeCheck: null,
  scaleResult: null,
  positionResult: null,
  queue: [],
  walk: null,
  walkFix: {},
  tentBusy: null,
  tentFind: null,
  geoPoints: {},
  walkConfirm: null,
  gpx: null,
  flushing: false,
  prev: null,
  schemaFilter: 'alles',
  scrollToNow: false,
  follow: true,
  programmaticUntil: 0,
  noteDraft: null,
  tipDraft: null,
  newsFilter: 'alles',
  newsForm: false,
  newsKind: 'nieuws',
  newsDraft: { title: '', summary: '', date: todayISO(), source: '', alert: false },
  // Wat je in het wensveld typt; in de staat, zodat een verversing het niet wist.
  wishDraft: '',
  wishGenre: '',
  // De wensenlijst hangt achter een knop op de artiestentab, niet op het dashboard.
  wishlistOpen: false,
  packingEdit: false,
  packingAdd: false,
  packingBusy: false,
  packingDraft: { label: '', group: '', for: 'shared' },
  packingQuery: '',
  packingFilter: 'alles',
  packingCollapsed: new Set(),
  packingUndo: null,
  // Een eigen item hernoemen of van een notitie voorzien: welk item open staat.
  packingItemEdit: null,
  packingTrashOpen: false,
  // Plekken op de kaart: soort, of je aan het tikken bent, vanaf welke plek de
  // afstand geldt, en welke plek op verwijderen wacht.
  spotKind: 'wc',
  spotName: '',
  spotMode: false,
  spotRef: null,
  spotConfirm: null,
}

// Het weerbericht leeft naast de staat: het is geen gedeelde data maar een
// verwachting van buiten, die ook zonder bereik uit de opslag komt.
let weather = { loading: false, payload: null, at: null, error: null, nextTry: 0 }

// De treinreis van de vrijdagochtend komt van buiten (Transitous) en hoort
// net als het weer niet bij de gedeelde staat.
let trains = { loading: false, trips: [], at: null, date: null, error: null, nextTry: 0 }

const $app = () => document.getElementById('app')

// Na de staat, want deze helper leest hem. Stond hij erboven, dan was `state`
// bij de eerste aanroep nog niet gedeclareerd (temporal dead zone).
function editionOption(id) {
  const options = (state.data && state.data.edition && state.data.edition.options) || []
  return options.find((o) => o.id === id) || null
}

// De invoervelden van de paklijst die een achtergrondverversing niet onder je
// vingers mag weghalen: de focus (en bij tekst de cursor) komt na de render
// terug. Zo blijft het bewerkformulier staan terwijl er verse data binnenkomt.
// Boven de boot, want die roept render() al aan tijdens het laden van dit bestand.
const FORM_FIELDS = new Set([
  'packing-new',
  'packing-search',
  'packing-group',
  'packing-for',
  'packing-edit-label',
  'packing-edit-group',
  'packing-edit-note',
])

/* ------------------------------- boot ------------------------------------ */

state.queue = loadQueue()
state.walk = loadWalk()
state.geoPoints = loadGeoPoints()
walkClockTick()
loadCache()
readWeatherCache()
render()
fetchState().then(checkForNews)

// Elke tabwissel en elk open detailpaneel is een stap in de geschiedenis. Zo
// blijft de terugknop op Android en de veegbeweging op iOS binnen de app in
// plaats van hem te sluiten.
replaceUi()
window.addEventListener('popstate', (event) => {
  const entry = event.state
  if (!entry || !entry.ll27) return
  state.tab = entry.tab || state.tab
  state.sheetActId = entry.act || null
  state.noteDraft = null
  state.tipDraft = null
  state.scrollToNow = state.tab === 'schema' && Boolean(nowInfo())
  render()
  const top = Number(entry.scroll) || 0
  requestAnimationFrame(() => window.scrollTo(0, top))
})
fetchArtistInfo()
setInterval(() => {
  if (document.visibilityState === 'visible' && !state.authRequired) fetchState(true)
}, 20000)

setInterval(() => {
  if (document.visibilityState !== 'visible' || state.authRequired || !state.data) return
  tickSchema()
  checkNearStart()
}, 15000)

// Zelf door het schema bladeren pauzeert het automatisch volgen; de knop
// "Nu" brengt je terug.
document.addEventListener(
  'scroll',
  (event) => {
    const el = event.target
    if (!el || !el.classList || !el.classList.contains('grid-wrap')) return
    if (Date.now() < state.programmaticUntil) return
    pauseFollow()
  },
  true,
)
document.addEventListener('visibilitychange', () => {
  if (state.authRequired) return
  if (document.visibilityState !== 'visible') {
    // De app gaat naar de achtergrond of dicht: wat er nu in de lijst staat is
    // gezien. Bij het volgende bezoek zijn alleen de berichten daarna nieuw.
    storeNewsSeen()
    return
  }
  // Terug uit de achtergrond is ook "de app weer open": eerst de staat ophalen,
  // want een mislukte poging van net zette `state.offline` op true en dan zou de
  // nieuwscontrole overslaan terwijl het bereik al terug is. Daarna kijken of er
  // nieuws is; de server doet dat hooguit één keer per tien minuten.
  fetchState(true).then(checkForNews)
})
// En terwijl de app open blijft: elk half uur. Staat hij op de achtergrond, dan
// slaat deze ronde over; bij terugkomst doet de tabwissel hierboven het al.
setInterval(() => {
  if (document.visibilityState === 'visible') checkForNews()
}, 30 * 60000)

// Bereik terug: eerst de wachtrij wegschrijven, dan pas verversen.
window.addEventListener('online', () => {
  if (state.authRequired) return
  flushQueue().then((sent) => {
    if (sent) toast('Wachtrij verzonden')
  })
})

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}))
  // Een tik op de systeemmelding opent de app bij de act waar de tip over gaat.
  navigator.serviceWorker.addEventListener('message', (event) => {
    const data = event.data || {}
    if (data.type === 'open-act' && data.actId) {
      state.sheetActId = data.actId
      state.prev = state.tab
      pushUi()
      render()
    }
  })
}

function loadCache() {
  state.follow = localStorage.getItem('ll27:follow') !== '0'
  try {
    const raw = localStorage.getItem('ll27:state')
    if (!raw) return
    const cached = JSON.parse(raw)
    if (cached && cached.festival) {
      state.data = cached
      applyQueueToState()
      state.offline = true
      // Van wanneer is deze stand? Zonder die tijd zou de app net doen alsof
      // hij net ververst is, en dat is precies de leugen die je op het terrein
      // niet wilt.
      const at = localStorage.getItem('ll27:state-at')
      const when = at ? new Date(at) : null
      state.lastSync = when && !Number.isNaN(when.getTime()) ? when : null
      DAYS = buildDays(cached.festival)
      state.day = defaultDay(cached)
    }
  } catch {}
}

async function fetchState(silent = false) {
  state.syncing = true
  try {
    const res = await fetch('/api/state', { headers: { accept: 'application/json' } })
    if (res.status === 401) {
      state.authRequired = true
      state.data = null
      render()
      return
    }
    if (!res.ok) throw new Error('HTTP ' + res.status)
    const data = await res.json()
    state.data = data
    // De cache bewaart de serverstand, niet de lokale wachtrij eroverheen: bij
    // het starten legt applyQueueToState() die er opnieuw op.
    localStorage.setItem('ll27:state', JSON.stringify(data))
    localStorage.setItem('ll27:state-at', new Date().toISOString())
    applyQueueToState()
    notifyNewTips(data)
    DAYS = buildDays(data.festival)
    if (!state.importEdition) state.importEdition = (data.edition && data.edition.active) || null
    state.authRequired = false
    state.offline = false
    if (state.queue.length && !state.flushing) setTimeout(() => flushQueue(), 0)
    state.lastSync = new Date()
    state.newsFetchedAt = new Date()
    if (!data.me) {
      render()
      return
    }
    state.day = defaultDay(data)
    // Staat het detailpaneel open, dan niet opnieuw opbouwen: dan sprong de lijst
    // terug naar boven en raakte je de plek in je notitie kwijt. De verse data
    // staat klaar en verschijnt zodra je het paneel sluit.
    if (state.sheetActId) return
    render({ keepScroll: Boolean(silent) })
  } catch (err) {
    state.offline = true
    if (!silent) render()
  } finally {
    state.syncing = false
  }
}

// Bij het openen van de app meteen kijken of er nieuws is, in plaats van
// wachten tot iemand op Ververs tikt. De server doet dit hooguit één keer per
// tien minuten, zodat twee telefoons die samen openen de bronnen niet dubbel
// belasten. Lukt het niet, dan blijft het bij wat je al ziet.
//
// De drie aanleidingen (openen, terug uit de achtergrond, elk half uur) kunnen
// elkaar net raken. De rem op de server leest de vorige controle pas als die
// klaar is, dus twee rondes naast elkaar zouden allebei de bronnen langsgaan;
// daarom doet deze vlag dat niet.
let checkingNews = false
async function checkForNews() {
  if (checkingNews || !state.data?.me || state.offline || withoutNetwork()) return
  checkingNews = true
  try {
    const res = await post('/api/news/refresh', { auto: true })
    // Niets nieuws, een rem die de server zelf oplegde, of een fout: stil blijven.
    if (!res || res.error || !res.added) return
    await fetchState(true)
    announceNewNews(res.added)
  } finally {
    checkingNews = false
  }
}

// Een nieuw bericht over een wens is meer dan een nieuw bericht: dat is waar je
// op zat te wachten. Bevestigd gaat voor een gerucht, en de melding zegt meteen
// welke artiest het is. Zonder wens in het nieuws blijft de gewone melding staan.
function announceNewNews(added) {
  if (!added) return
  const wish = wishBreaking()
  if (!wish) {
    toast(`${added} nieuw bericht${added === 1 ? '' : 'en'} over Lowlands`)
    return
  }
  const confirmed = wish.signal.status === 'bevestigd'
  toast(
    `${added} nieuw bericht${added === 1 ? '' : 'en'} — ${confirmed ? `${wish.name} staat in de line-up` : `gerucht over ${wish.name}`}`,
  )
  systemNotification(
    confirmed ? `Lowlands: ${wish.name}` : `Gerucht over ${wish.name}`,
    confirmed
      ? 'Staat in de line-up volgens het nieuws.'
      : 'Er is een nieuw bericht over een artiest op je wenslijst; het is nog niet bevestigd.',
  )
}

// "Gezien" bij het verlaten van de app. keepalive, zodat het verzoek ook wordt
// afgemaakt als de pagina al weg is; lukt het niet, dan blijft het merkteken
// staan tot het volgende bezoek — geen ramp.
function storeNewsSeen() {
  if (!state.data || !state.data.me) return
  try {
    fetch('/api/news/seen', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ news: true }),
      keepalive: true,
    }).catch(() => {})
  } catch {
    // Geen verbinding: dan telt het volgende bezoek opnieuw.
  }
}

// Nieuwe tip van Guusje: meteen een melding, ook als je op een ander tabblad staat.
let knownTipIds = null
function notifyNewTips(data) {
  if (!data.me) return
  const mine = (data.tips || []).filter((t) => t.to_user === data.me.id && t.from_user !== data.me.id)
  if (knownTipIds) {
    const fresh = mine.filter((t) => !knownTipIds.has(t.id))
    if (fresh.length) {
      const tip = fresh[0]
      const act = (data.acts || []).find((a) => a.id === tip.act_id)
      const from = (data.users || []).find((u) => u.id === tip.from_user)
      const who = from ? from.name : 'Guusje'
      toast(`${who} tipte je over ${act ? act.name : 'een act'}`)
      systemNotification(`${who} tipte je`, act ? `${act.name}: ${tip.message}` : tip.message, tip.act_id)
    }
  }
  knownTipIds = new Set(mine.map((t) => t.id))
}

function defaultDay(data) {
  const start = new Date((data.festival && data.festival.startDate) || '2027-08-20T00:00:00+02:00')
  const now = new Date()
  const diff = Math.floor((now - start) / 86400000)
  if (diff >= 0 && diff <= 2) return diff + 1
  return state.day || 1
}

/* ------------------------------- render ---------------------------------- */

function render({ keepScroll = false } = {}) {
  // Het detailpaneel wordt bij elke render opnieuw opgebouwd. Zonder dit sprong
  // de lijst terug naar boven zodra er iets binnenkwam of je een beoordeling gaf.
  const openSheet = document.querySelector('.sheet')
  const sheetScroll = openSheet ? openSheet.scrollTop : 0
  // Ook de pagina zelf en de tijdas van het schema blijven staan bij een
  // achtergrondverversing; alleen bij het wisselen van tab of dag beginnen we boven.
  const pageScroll = keepScroll ? window.scrollY : 0
  const gridScroll = keepScroll ? (document.querySelector('.grid-wrap')?.scrollLeft ?? 0) : 0
  // Een achtergrondverversing mag het toevoegveld niet onder je vingers
  // weghalen: bewaar focus en cursor en zet ze na de render terug.
  const active = document.activeElement
  const formFocus = active && FORM_FIELDS.has(active.id) ? active.id : null
  const formCaret =
    formFocus && typeof active.selectionStart === 'number'
      ? { start: active.selectionStart, end: active.selectionEnd }
      : null
  if (state.authRequired) {
    $app().innerHTML = authView()
    return
  }
  if (!state.data) {
    $app().innerHTML = `<div class="loading"><div class="spinner"></div><p>Planner laden…</p></div>`
    return
  }
  if (!state.data.me) {
    $app().innerHTML = joinView()
    return
  }
  $app().innerHTML = shellView()
  if (sheetScroll) {
    const next = document.querySelector('.sheet')
    if (next) next.scrollTop = sheetScroll
  }
  bindFocus()
  if (formFocus) {
    const field = document.getElementById(formFocus)
    if (field) {
      field.focus()
      if (formCaret && field.setSelectionRange) field.setSelectionRange(formCaret.start, formCaret.end)
    }
  }
  countdownTick()
  loadWeather()
  loadTrains()
  scrollSchemaToNow()
  if (keepScroll) {
    if (pageScroll) window.scrollTo(0, pageScroll)
    const wrap = document.querySelector('.grid-wrap')
    if (wrap && gridScroll) wrap.scrollLeft = gridScroll
  }
}

function shellView() {
  const data = state.data
  const unread = (data.changes || []).filter((c) => c.isNew)
  const view =
    state.tab === 'artiesten'
      ? artiestenView()
      : state.tab === 'schema'
        ? schemaTabView()
        : state.tab === 'ons'
          ? onsView()
          : state.tab === 'plattegrond'
            ? plattegrondView()
            : state.tab === 'paklijst'
              ? paklijstView()
              : state.tab === 'instellingen'
                ? instellingenView()
                : dashboardView()
  return `
    ${topbarView(unread)}
    <main>${view}</main>
    ${navView()}
    ${state.sheetActId ? sheetView(state.sheetActId) : ''}
  `
}

function topbarView(unread) {
  const dotClass = state.offline ? 'dot stale' : 'dot'
  const syncText = syncLabel()
  const partner = partnerName()
  const pending = state.data.edition && state.data.edition.pendingSwitch
  const alerts = unreadNewsAlerts()
  const wish = wishBreaking()

  return `
    <header class="topbar">
      <div class="topbar-row">
        ${
          canGoBack()
            ? '<button class="back-btn" data-act="back" aria-label="Terug naar de vorige pagina">‹</button>'
            : ''
        }
        <div class="brand">
          <div class="brand-line">
            <img class="brand-mark" src="/logo.svg" alt="" width="26" height="26" />
            <strong class="wordmark">LOWLANDS</strong>
            <span class="brand-tag">PLANNER</span>
          </div>
          <span>${esc(dateRange(state.data.festival))} · ${esc(state.data.me.name)}${partner ? ' & ' + esc(partner) : ''}</span>
        </div>
        <div class="sync"><span class="${dotClass}"></span>${esc(syncText)}</div>
        ${queueChip()}
      </div>
      ${
        pending
          ? `<button class="change-banner" data-act="switch-edition" data-edition="${esc(pending.edition)}">
              <span>🔔</span>
              <span><b>Eerste namen ${esc(pending.edition)}</b> zijn binnen — 2026 afsluiten?</span>
              <span class="chev">›</span>
            </button>`
          : ''
      }
      ${
        wish
          ? `<button class="change-banner wish-${wish.signal.status}" data-act="wishes">
              <span>${wish.signal.status === 'bevestigd' ? '🎯' : '👀'}</span>
              <span><b>${esc(wish.name)}</b> ${
                wish.signal.status === 'bevestigd' ? 'staat in de line-up' : '— gerucht over Lowlands'
              }</span>
              <span class="chev">›</span>
            </button>`
          : ''
      }
      ${
        alerts.length
          ? `<button class="change-banner" data-act="tab" data-tab="dashboard">
              <span>🔔</span>
              <span><b>${esc(userById(alerts[0].user_id))}</b> waarschuwt je voor belangrijk nieuws</span>
              <span class="chev">›</span>
            </button>`
          : ''
      }
      ${
        unread.length
          ? `<button class="change-banner" data-act="tab" data-tab="instellingen">
              <span>⚠</span>
              <span><b>${unread.length} wijziging${unread.length === 1 ? '' : 'en'}</b> in de programmering</span>
              <span class="chev">›</span>
            </button>`
          : ''
      }
    </header>
  `
}

function navView() {
  // Het cijfer op het Dashboard telt wat er sinds je vorige bezoek bij kwam. Zijn
  // er geen nieuwe berichten, dan staat er het aantal waarschuwingen (de bel
  // heeft bovenaan al een eigen balk).
  const alerts = unreadNewsAlerts().length
  const fresh = newNewsCount()
  const tabs = [
    ['dashboard', '🏠', 'Dashboard', fresh || alerts],
    ['artiesten', '🎤', 'Artiesten'],
    ['schema', '🗓️', 'Schema'],
    ['ons', '👥', 'Ons'],
    ['plattegrond', '🗺️', 'Kaart'],
    ['paklijst', '🎒', 'Paklijst'],
    ['instellingen', '⚙️', 'Opties'],
  ]
  return `<nav class="nav">${tabs
    .map(
      ([id, ico, label, badge]) =>
        `<button data-act="tab" data-tab="${id}" class="${state.tab === id ? 'active' : ''}"><span class="ico">${ico}${
          badge ? `<span class="nav-dot">${badge}</span>` : ''
        }</span>${label}</button>`,
    )
    .join('')}</nav>`
}

// "Krappe overstappen op za 21 (2) · zo 22 (1)": elke dag is een knop naar die
// dag, waar de tijdlijn de overstap zelf laat zien.
function walkDaysLine(days) {
  return `<p class="hint walk-days">Krappe overstappen op ${days
    .map((entry) => {
      const label = DAYS[entry.day - 1] ? DAYS[entry.day - 1].label : `dag ${entry.day}`
      return `<button class="day-link" data-act="day" data-day="${entry.day}" style="--day:${dayColor(
        entry.day,
      )}">${esc(label)}</button> (${entry.count})`
    })
    .join(' · ')}</p>`
}

function dayChips() {
  const counts = {}
  for (const act of scheduled()) counts[act.day] = (counts[act.day] || 0) + 1
  return `<div class="daychips">${DAYS.map(
    (d) =>
      `<button class="chip day-chip ${state.day === d.day ? 'active' : ''}" data-act="day" data-day="${d.day}" style="--day:${dayColor(
        d.day,
      )}"><span class="day-dot"></span>${d.label} <span class="sub">${counts[d.day] || 0}</span></button>`,
  ).join('')}</div>`
}

/* ------------------------------- aanloop -------------------------------- */

// Eén korte regel in de merkkaart, in plaats van een eigen kaart onder de hero.
// De aftelling gaat naar het echte begin: vrijdag 10:00 op de eerste dag.
function countdownLine() {
  const festival = state.data.festival
  const end = new Date(festival.endDate + 'T23:59:59+02:00')
  if (Date.now() > end.getTime()) return `Oefenstand · ${festival.name} is geweest`
  const parts = startCountdown(festival.startDate)
  return parts ? parts.text : ''
}

// De vraag die komt zodra er een bevestigde act voor de volgende editie in de app staat.
function switchPromptView() {
  const pending = state.data.edition && state.data.edition.pendingSwitch
  if (!pending) return ''
  const next = editionOption(pending.edition)
  const names = (pending.names || []).join(', ')
  return `<div class="card" style="margin-bottom:12px;border-color:#ff3d8b">
    <b>Eerste namen voor ${esc(next ? next.name : pending.edition)}</b>
    <p class="hint" style="margin:6px 0 10px">${pending.count} bevestigde act${pending.count === 1 ? '' : 's'}${
      names ? ': ' + esc(names) : ''
    }. Kunnen we ${esc(state.data.festival.name)} afsluiten en ${esc(next ? next.name : pending.edition)} gaan starten?</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn pink" data-act="switch-edition" data-edition="${esc(pending.edition)}">Ja, start ${esc(pending.edition)}</button>
      <button class="btn ghost" data-act="dismiss-switch">Nog even bij ${esc(state.data.festival.edition || 'deze editie')} blijven</button>
    </div>
  </div>`
}

function clashCard(c) {
  return `<div class="clash"><b>${esc(c.a.name)} ↔ ${esc(c.b.name)}</b><span>${DAYS[c.a.day - 1].label} · ${fmt(c.a.start_min)}–${fmt(c.a.end_min)} vs ${fmt(
    c.b.start_min,
  )}–${fmt(c.b.end_min)} · ${esc(stageName(c.a.stage_id))} / ${esc(stageName(c.b.stage_id))}</span></div>`
}

/* ------------------------------ programma -------------------------------- */

// De merkkaart bovenaan het dashboard: het woordbeeld van de festival huisstijl,
// met de data en de plek eronder.
function brandHero() {
  const festival = state.data.festival
  return `<div class="hero">
    <div class="hero-bars" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
    <span class="hero-kicker">A campingflight to</span>
    <strong class="wordmark hero-word">LOWLANDS</strong>
    <span class="hero-sub">${esc(festival.name)} · ${esc(dateRange(festival))} · ${esc(festival.location)}</span>
    <span class="hero-count" id="hero-count">${esc(countdownLine())}</span>
  </div>`
}

/* ----------------------------- kaartverkoop ------------------------------ */

function padCount(value) {
  return String(value).padStart(2, '0')
}

// De blokken van de aftelklok. Ze hebben een eigen id, zodat de teller per
// seconde kan bijwerken zonder de rest van het scherm aan te raken.
function countdownBlocks(parts, status) {
  if (parts.started) return `<span class="ticket-started">${esc(status.started)}</span>`
  const block = (id, value, unit) =>
    `<span class="ticket-block"><b id="${id}">${value}</b><i>${unit}</i></span>`
  return [
    block('ticket-days', parts.days, parts.days === 1 ? 'dag' : 'dagen'),
    block('ticket-hours', padCount(parts.hours), 'uur'),
    block('ticket-minutes', padCount(parts.minutes), 'min'),
    block('ticket-seconds', padCount(parts.seconds), 'sec'),
  ].join('')
}

function ticketHistoryRow(entry) {
  const when = entry.date
    ? `${saleDayLabel(entry.date, 'short')}${entry.time ? ` · ${entry.time}` : ''}`
    : 'geen reguliere verkoop'
  return `<li class="ticket-row">
    <div><b>${entry.year}</b> · ${esc(when)}${entry.price ? ` · ${esc(entry.price)}` : ''}</div>
    ${entry.note ? `<div class="hint">${esc(entry.note)}</div>` : ''}
    <a class="hint" href="${esc(entry.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(
      entry.sourceLabel,
    )} ↗</a>
  </li>`
}

// De officiële datum komt uit het nieuws van lowlands.nl; is die er niet, dan
// blijft het bij de aangekondigde datum uit tickets.js (12 december 2026).
function officialSale() {
  return officialFromState(state.data && state.data.sale) || EXPECTED_SALE
}

// De kaartverkoop: een verwachting met aftelklok, en de echte momenten sinds
// 2019 als bewijs. Is er een officiële datum, dan zegt de kaart dat; anders
// staat er met zoveel woorden dat lowlands.nl nog niets heeft gemeld.
function ticketCard() {
  const stateSale = state.data && state.data.sale
  const official = officialFromState(stateSale) || EXPECTED_SALE
  const status = saleStatus(Boolean(official))
  const target = official || EXPECTED_SALE
  const parts = countdownParts(Date.now(), saleMoment(target))
  const pattern = salePattern()
  const when = saleDayLabel(target.date)
  const source = official && official.source && official.source.link ? official.source : null
  const reason = `De ${pattern.sales} reguliere verkopen sinds 2019 begonnen ${
    pattern.allSaturdays ? 'alle op een zaterdag' : 'op een zaterdag'
  } in februari${pattern.allEleven ? ' om 11:00' : ''}.`
  const clock = parts
    ? `<div class="ticket-count" id="ticket-countdown" role="timer" aria-label="${esc(
        `${countdownText(parts)} ${status.countdown}`,
      )}">${countdownBlocks(parts, status)}</div>`
    : '<p class="hint" style="margin:0">De tijd noemt lowlands.nl nog niet; zonder tijd geen aftelklok.</p>'
  // De directe link naar de verkoop, alleen als de worker er een gevonden heeft:
  // een Ticketmaster-event van deze editie of de ticketpagina uit het officiële
  // bericht. Zonder zo'n link staat er niets — geen zelfgemaakte URL.
  const ticketUrl = String((state.data && state.data.ticketUrl) || '')
  const direct = /^https?:\/\//i.test(ticketUrl)
    ? `<p style="margin:10px 0 0"><a class="btn ghost" href="${esc(ticketUrl)}" target="_blank" rel="noopener noreferrer">↗ ${
        /ticketmaster\./i.test(ticketUrl) ? 'Naar de verkoop bij Ticketmaster' : 'Naar de ticketpagina'
      }</a></p>`
    : ''
  // Prijs en maximum per persoon, alleen als lowlands.nl ze noemt. Ze staan in
  // dezelfde regel als de bron, zodat je ziet dat ze uit dat bericht komen.
  const facts = []
  if (official && official.price) facts.push(official.price)
  if (official && official.limit) {
    facts.push(`maximaal ${official.limit} ${official.limit === 1 ? 'ticket' : 'tickets'} per persoon`)
  }
  const saleFacts = facts.length
    ? `<p class="hint" style="margin:8px 0 0">${esc(facts.join(' · '))} — volgens lowlands.nl</p>`
    : ''
  // Alleen bij een bevestigde datum: een agenda-afspraak op een schatting zou
  // een alarm laten afgaan voor een moment dat niemand heeft aangekondigd.
  const agenda = official
    ? `<p style="margin:12px 0 0"><button class="btn ghost" data-act="ticket-ics">📅 Zet de verkoop in je agenda</button></p>
      <p class="hint" style="margin:6px 0 0">${
        official.time
          ? 'Met een alarm 1 uur en 10 minuten vooraf, ook als de app dicht is.'
          : 'De hele dag, zonder alarm: lowlands.nl noemt geen tijd.'
      }</p>`
    : ''
  return `<div class="card ticket-card" style="margin-top:12px">
    <div class="ticket-top">
      <span class="label" style="margin-top:0">Kaartverkoop ${TICKET_EDITION_YEAR}</span>
      <span class="ticket-badge${status.confirmed ? ' official' : ''}">${esc(status.badge)}</span>
    </div>
    <p class="ticket-when"><b>${esc(when)}${target.time ? ` · ${esc(target.time)}` : ''}</b> <span class="hint">via ${esc(
      target.seller,
    )} · ${esc(status.day)}</span></p>
    ${direct}
    ${saleFacts}
    ${clock}
    ${agenda}
    <p class="hint" style="margin:10px 0 0">${
      status.confirmed
        ? source
          ? `Bevestigd door lowlands.nl: <a href="${esc(source.link)}" target="_blank" rel="noopener noreferrer">${esc(
              source.title || 'het officiële bericht',
            )}</a> · ${esc(source.label)}`
          : `Bevestigd: lowlands.nl heeft de verkoop voor ${TICKET_EDITION_YEAR} bekendgemaakt.`
        : `Geschat, <b>niet bevestigd</b>: ${
            stateSale && !stateSale.date
              ? `lowlands.nl meldt de verkoop wel, maar zonder datum die de app kan lezen — <a href="${esc(
                  stateSale.link || '',
                )}" target="_blank" rel="noopener noreferrer">open het bericht</a>.`
              : `er staat nog geen officieel bericht over de verkoop van ${TICKET_EDITION_YEAR} in de updates van lowlands.nl.`
          } ${reason}`
    }</p>
    <details class="ticket-history">
      <summary>De verkoopmomenten 2019–2026</summary>
      <ul class="list-plain">${SALE_HISTORY.map(ticketHistoryRow).join('')}</ul>
    </details>
    <p class="hint" style="margin:10px 0 0">Officiële ticketinfo: <a href="${OFFICIAL_TICKETS_URL}" target="_blank" rel="noopener noreferrer">lowlands.nl/tickets</a></p>
  </div>`
}

// Eén keer de klok bijwerken. Geeft false als de kaart niet in beeld is, zodat
// de teller zichzelf kan stoppen.
function paintCountdown() {
  const el = document.getElementById('ticket-countdown')
  if (!el) return false
  const official = officialSale()
  const status = saleStatus(Boolean(official))
  const parts = countdownParts(Date.now(), saleMoment(official || EXPECTED_SALE))
  if (!parts) return false
  el.setAttribute('aria-label', `${countdownText(parts)} ${status.countdown}`)
  if (parts.started) {
    // Alleen een bevestigde verkoop laat de kaart verdwijnen; zonder officiële
    // datum blijft de schatting eerlijk staan, ook als die voorbij is.
    if (official) {
      render({ keepScroll: true })
      return false
    }
    if (!el.classList.contains('started')) {
      el.classList.add('started')
      el.innerHTML = `<span class="ticket-started">${esc(status.started)}</span>`
    }
    return true
  }
  const set = (id, value) => {
    const node = document.getElementById(id)
    if (node) node.textContent = value
  }
  set('ticket-days', parts.days)
  set('ticket-hours', padCount(parts.hours))
  set('ticket-minutes', padCount(parts.minutes))
  set('ticket-seconds', padCount(parts.seconds))
  return true
}

// De hero-regel telt tot het begin van Lowlands: vrijdag 10:00.
function paintHeroCountdown() {
  const el = document.getElementById('hero-count')
  if (!el) return false
  const text = countdownLine()
  if (el.textContent !== text) el.textContent = text
  return true
}

// Eén tik per seconde voor beide tellers; stopt zodra geen van de twee in beeld
// is. De kaartverkoop ruimt zichzelf op als de bevestigde verkoop begonnen is.
function countdownTick() {
  if (countdownTimer) return
  if (!document.getElementById('ticket-countdown') && !document.getElementById('hero-count')) return
  countdownTimer = setInterval(() => {
    const ticket = paintCountdown()
    const hero = paintHeroCountdown()
    if (!ticket && !hero) {
      clearInterval(countdownTimer)
      countdownTimer = null
    }
  }, 1000)
}

// Een verborgen tab krijgt van de browser veel minder tikken; bij terugkomst
// staat de klok meteen weer goed.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    paintCountdown()
    paintHeroCountdown()
  }
})

/* --------------------------------- weer ---------------------------------- */

// De laatste verwachting bewaren, zodat de kaart ook zonder bereik iets zegt.
function readWeatherCache() {
  try {
    const raw = JSON.parse(localStorage.getItem(WEATHER_CACHE_KEY) || 'null')
    if (raw && raw.payload && raw.at) {
      weather.payload = raw.payload
      weather.at = raw.at
    }
  } catch {
    // Kapotte of geblokkeerde opslag: dan gewoon opnieuw ophalen.
  }
}

function weatherFresh() {
  const at = Date.parse(String(weather.at || ''))
  return Boolean(weather.payload) && Number.isFinite(at) && Date.now() - at < WEATHER_FRESH_MS
}

// Eén keer per half uur, en alleen als de festivaldagen binnen het bereik van
// de weerdienst vallen. Buiten dat bereik vragen we niets op: dan zou elk
// verzoek een fout opleveren en wist de kaart niet meer dan "nog te vroeg".
async function loadWeather(force = false) {
  if (weather.loading) return
  if (!force && weatherFresh()) return
  if (!force && Date.now() < weather.nextTry) return
  if (forecastStatus(LOWLANDS_DAYS, todayISO()).state !== 'forecast') return
  const url = weatherUrl(LOWLANDS_DAYS)
  if (!url) return
  weather.loading = true
  try {
    const res = await fetch(url, { headers: { accept: 'application/json' } })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const payload = await res.json()
    weather.payload = payload
    weather.at = new Date().toISOString()
    weather.error = null
    weather.nextTry = 0
    try {
      localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify({ at: weather.at, payload }))
    } catch {
      // Zonder opslag werkt de kaart ook; hij moet alleen opnieuw ophalen.
    }
  } catch (err) {
    weather.error = err && err.message ? err.message : 'onbekend'
    // Niet bij elke render opnieuw proberen.
    weather.nextTry = Date.now() + 10 * 60 * 1000
  } finally {
    weather.loading = false
  }
  if (state.data) render({ keepScroll: true })
}

function weatherCard() {
  const status = forecastStatus(LOWLANDS_DAYS, todayISO())
  const days = status.state === 'forecast' && weather.payload ? weatherDays(weather.payload, LOWLANDS_DAYS) : []
  return weatherCardHtml({ status, days, at: weather.at, error: weather.error })
}

/* --------------------------------- trein --------------------------------- */

// De laatste reisadviezen bewaren, zodat de kaart ook zonder bereik iets zegt.
function readTrainsCache(date) {
  try {
    const raw = JSON.parse(localStorage.getItem(TRAINS_CACHE_KEY) || 'null')
    if (raw && raw.date === date && Array.isArray(raw.trips) && raw.at) {
      trains.trips = raw.trips
      trains.at = raw.at
      trains.date = date
    }
  } catch {
    // Kapotte opslag: dan gewoon opnieuw vragen.
  }
}

// Alleen in de laatste week, en daarna zes uur uit de opslag. De bron is
// Transitous (open ov-data); zonder antwoord blijft de kaart eerlijk leeg.
async function loadTrains(force = false) {
  const festival = state.data && state.data.festival
  if (!festival || trains.loading) return
  const stage = homeStage({ startDate: festival.startDate, endDate: festival.endDate, sale: state.data.sale })
  if (!stage.weekBefore) return
  const date = festival.startDate
  if (trains.date !== date) readTrainsCache(date)
  const fresh = trains.date === date && Date.parse(trains.at || '') > Date.now() - TRAINS_FRESH_MS
  if (!force && fresh) return
  if (!force && Date.now() < trains.nextTry) return
  trains.loading = true
  try {
    const res = await fetch(`/api/trains?date=${encodeURIComponent(date)}`, { headers: { accept: 'application/json' } })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    if (data && data.error) throw new Error(data.error)
    trains = {
      ...trains,
      loading: false,
      trips: Array.isArray(data && data.trips) ? data.trips : [],
      at: (data && data.at) || new Date().toISOString(),
      date,
      error: null,
      nextTry: 0,
    }
    try {
      localStorage.setItem(TRAINS_CACHE_KEY, JSON.stringify({ date, at: trains.at, trips: trains.trips }))
    } catch {
      // Zonder opslag werkt de kaart ook; hij vraagt dan opnieuw.
    }
  } catch (err) {
    trains = { ...trains, loading: false, error: (err && err.message) || 'onbekend', nextTry: Date.now() + 30 * 60 * 1000 }
  }
  if (state.data) render({ keepScroll: true })
}

/* ------------------------------ dashboard -------------------------------- */

function dashboardView() {
  // De volgorde volgt de kalender: de kaartverkoop verdwijnt als die echt
  // begonnen is, in de laatste week staan weer en trein bovenaan en vanaf de
  // eerste festivaldag de wijzigingen direct onder het weer.
  const stage = homeStage({
    startDate: state.data.festival.startDate,
    endDate: state.data.festival.endDate,
    sale: state.data.sale,
  })
  // Geruchten zijn geen artiesten: alle tellingen hieronder gaan over wat er
  // bevestigd is. Het aantal geruchten staat er los bij.
  const confirmed = confirmedActs()
  const rumors = rumorActs()
  const acts = confirmed.filter((a) => a.day != null)
  const favs = acts.filter((a) => myScore(a.id) === 5)
  const both = acts.filter((a) => myScore(a.id) >= 4 && partnerScore(a.id) >= 4)
  const unrated = confirmed.filter((a) => myScore(a.id) === 0).length
  const differ = acts.filter(disagree).length

  return `
    ${brandHero()}
    ${stage.saleStarted ? '' : ticketCard()}
    ${weatherCard()}
    ${stage.programNews ? programChangesCard() : ''}
    ${stage.weekBefore ? trainCard() : ''}
    <div class="section-title"><b>Nieuws &amp; geruchten</b> · wat er speelt</div>
    ${nieuwsView()}
    ${liveCard()}
    ${hereCard()}
    ${tentCard()}
    ${packingSummary()}
    ${tipsCard()}
    <div class="stat-strip">
      <span><b>${favs.length}</b> Favorieten</span>
      <span><b>${both.length}</b> Beiden 4+</span>
      <span><b>${unrated}</b> Nog niet</span>
      <span><b>${differ}</b> Verschil</span>
      <span><b>${rumors.length}</b> Geruchten</span>
    </div>
  `
}

// Vanaf de eerste festivaldag: alles wat er over de programmering binnenkomt.
// De wijzigingen komen uit de import (tijd, podium, status, afgelast, nieuw);
// daar komen de officiële berichten van lowlands.nl bij die echt over de
// programmering gaan (afzegging, verzetting, nieuwe namen of een act uit de
// line-up). Overige berichten blijven in de nieuwslijst eronder staan, zodat
// dit blok geen tweede nieuwslijst wordt.
function programNewsItems() {
  const kinds = { new: 'nieuw', time: 'tijd', stage: 'podium', status: 'status', cancel: 'afgelast' }
  const changes = ((state.data && state.data.changes) || []).map((c) => ({
    at: String(c.created_at || ''),
    label: kinds[c.kind] || 'gewijzigd',
    name: c.act_name,
    text: c.detail,
    url: '',
    source: '',
    isNew: Boolean(c.isNew),
  }))
  // Alleen berichten van na de eerste festivaldag: dat is wat er tijdens het
  // festival aan nieuws bijkomt. De datum is een kalenderdatum, dus de sortering
  // gebruikt het midden van die dag — getoond wordt alleen de datum zelf.
  const names = ((state.data && state.data.acts) || [])
    .filter((a) => !isUnconfirmed(a))
    .map((a) => a.name)
    .filter(Boolean)
  const official = ((state.data && state.data.news) || [])
    .filter((n) => n.kind === 'nieuws')
    .filter((n) => String(n.published_at || n.created_at || '').slice(0, 10) >= state.data.festival.startDate)
    .filter((n) => isProgramNews(n, names))
    .map((n) => ({
      at: `${String(n.published_at || n.created_at || '').slice(0, 10)}T12:00:00Z`,
      label: 'nieuws',
      name: n.title,
      text: n.summary || '',
      url: n.source_url || '',
      source: n.source_label || '',
      isNew: false,
    }))
  return [...changes, ...official].sort((a, b) => (a.at < b.at ? 1 : -1))
}

function programNewsRow(item) {
  const when = item.label === 'nieuws' ? newsDate(item.at.slice(0, 10)) : shortDate(item.at)
  const name = item.url
    ? `<a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">${esc(item.name)}</a>`
    : esc(item.name)
  return `<li><span class="who-badge" style="background:${
    item.isNew ? 'rgba(255,61,139,.25)' : 'rgba(255,255,255,.08)'
  }">${esc(item.label)}</span><span>${name}${item.text ? ` · ${esc(item.text)}` : ''}<br /><span class="hint">${esc(
    when,
  )}${item.source ? ` · ${esc(item.source)}` : ''}</span></span></li>`
}

function programChangesCard() {
  const items = programNewsItems()
  const unread = items.filter((item) => item.isNew).length
  const shown = items.slice(0, 20)
  return `<div class="card program-changes" style="margin-top:12px">
    <div class="ticket-top">
      <span class="label" style="margin-top:0">Programma · wijzigingen en afzeggingen</span>
      ${unread ? `<span class="ticket-badge official">${unread} nieuw</span>` : ''}
    </div>
    ${
      shown.length
        ? `<ul class="list-plain">${shown.map(programNewsRow).join('')}</ul>`
        : `<p class="hint" style="margin:0">Nog geen wijzigingen of officiële berichten over de programmering. Geruchten staan in de nieuwslijst.</p>`
    }
    ${
      items.length > shown.length
        ? `<p class="hint" style="margin:8px 0 0">Nog ${items.length - shown.length} meer in <b>Nieuws &amp; geruchten</b> hieronder en in <b>Instellingen → Wijzigingen</b>.</p>`
        : ''
    }
    <p class="hint" style="margin:10px 0 0">Wijzigingen komen uit de import; officiële berichten over de programmering van lowlands.nl staan met bron en datum erbij. Alle overige berichten staan in Nieuws &amp; geruchten hieronder. Kort voor een optreden geldt het schema in de app.</p>
  </div>`
}

// In de laatste week: de echte reistijden van de vrijdagochtend, uit
// Transitous (open ov-data). De bron staat eronder; zonder antwoord blijft de
// kaart leeg in plaats van met verzonnen tijden.
function trainCard() {
  const date = state.data.festival.startDate
  const trips = trains.trips
  const list = trips.length
    ? `<ul class="list-plain train-list">${trips
        .map(
          (t) =>
            `<li class="train-trip"><b>${esc(t.departure)} → ${esc(t.arrival)}</b> <span class="hint">${
              t.transfers
                ? `${t.transfers} overstap${t.transfers === 1 ? '' : 'pen'}${t.via.length ? ` in ${esc(t.via.join(', '))}` : ''}`
                : 'rechtstreeks'
            }${t.minutes ? ` · ${t.minutes} min` : ''}${t.lines.length ? ` · ${esc(t.lines.join(' · '))}` : ''}</span></li>`,
        )
        .join('')}</ul>`
    : trains.error
      ? `<p class="hint" style="margin:0">De reistijden konden niet worden opgehaald (${esc(trains.error)}).</p>`
      : trains.at
        ? '<p class="hint" style="margin:0">De bron geeft voor deze ochtend nog geen reistijden.</p>'
        : '<p class="hint" style="margin:0">Reistijden ophalen…</p>'
  return `<div class="card train-card" style="margin-top:12px">
    <div class="ticket-top">
      <span class="label" style="margin-top:0">Trein · ${esc(saleDayLabel(date))}</span>
      <button class="chip" style="padding:4px 10px;font-size:12px" data-act="trains-refresh">Ververs</button>
    </div>
    <p class="ticket-when"><b>Zutphen → Lelystad Centrum</b> <span class="hint">vrijdagochtend, vanaf ${esc(
      TRAIN_WINDOW.from,
    )}</span></p>
    ${list}
    <p class="hint" style="margin:10px 0 0">Bron: <a href="${esc(TRAINS_SOURCE.url)}" target="_blank" rel="noopener noreferrer">${esc(
      TRAINS_SOURCE.label,
    )}</a> · ${esc(TRAINS_SOURCE.detail)}${trains.at ? ` · opgehaald ${esc(timeAgo(trains.at))}` : ''}. Planning volgens de dienstregeling van nu; NS kan tijden wijzigen, controleer kort voor vertrek.</p>
    <p style="margin:10px 0 0"><a class="btn ghost" href="${esc(nsPlannerUrl(date))}" target="_blank" rel="noopener noreferrer">↗ NS-reisplanner</a></p>
  </div>`
}

// Wat speelt er nu, en wat is het eerstvolgende optreden dat jullie hebben
// uitgekozen? Buiten de festivaldagen blijft dit een eerlijke vooruitblik.
function liveCard() {
  // Buiten de festivaldagen zeggen we niets op het dashboard; de uitleg staat
  // waar hij hoort: boven het schema zelf.
  const now = nowInfo()
  if (!now) return ''

  const current = scheduled().filter(
    (a) => a.day === now.day && a.start_min <= now.minute && (a.end_min ?? a.start_min + 45) > now.minute,
  )
  const next = nextPicked(now)
  const dep = departureFor(next, now)
  const minutes = next ? next.start_min - now.minute : null
  return `<div class="card live-card" style="margin-top:12px">
    <span class="label" style="margin-top:0">Nu · ${esc(DAYS[now.day - 1].long)} ${fmt(now.minute)}</span>
    ${
      current.length
        ? current
            .map(
              (a) => `<div class="live-now"><b>${esc(a.name)}</b><span>${esc(stageName(a.stage_id))} · tot ${fmt(a.end_min)}</span></div>`,
            )
            .join('')
        : '<p class="hint" style="margin:0">Even geen optreden op dit moment.</p>'
    }
    ${
      next
        ? `<div class="live-next ${dep.plan && dep.plan.minutesUntilLeave <= 10 ? 'soon' : ''}">
            <span class="label">Hierna · over ${minutes} min</span>
            <b>${esc(next.name)}</b> <span class="hint">${esc(stageName(next.stage_id))} · ${fmt(next.start_min)}</span>
            ${departureLine(dep)}
          </div>`
        : ''
    }
  </div>`
}

// Eén gps-meting voor iets anders dan de loopklok. De tijd telt hier niet; het
// gaat om de plek, dus we vragen één fix en laten de app gewoon doorwerken.
function requestFix(callback) {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    callback(null, 'unavailable')
    return
  }
  navigator.geolocation.getCurrentPosition(
    (position) => callback(readFix(position), null),
    (error) => callback(null, error && error.code === 1 ? 'denied' : 'failed'),
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
  )
}

// Paklijst: overgenomen van Festileaks, met de bron erbij. Wat je afvinkt zien
// jullie beiden, en het blijft staan als de app een nieuwe versie van de lijst
// binnenhaalt.
// De serverstand met de offline-wachtrij eroverheen. Zo zie je een item dat je
// in de tent toevoegde meteen, en verdwijnt iets dat je daar weghaalde meteen.
function packingUsers() {
  return (state.data && state.data.users) || []
}

function packingMe() {
  return (state.data && state.data.me) || null
}

// Staat dit item zelf nog in de wachtrij (offline toegevoegd)? Dan gaat een
// vinkje, keuze of bewerking achter die toevoeging aan in plaats van naar de
// server, want de server kent het item nog niet.
function packingQueuedAdd(id) {
  return state.queue.some((op) => op.type === 'packing-add' && String(op.payload.id) === String(id))
}

function packingUser(id) {
  return packingUsers().find((user) => user.id === id) || null
}

function packingList() {
  const base = (state.data && state.data.packing) || []
  const me = packingMe()
  const list = state.queue.some((op) => op.type && op.type.startsWith('packing'))
    ? applyPackingQueue(base, state.queue, me, packingUsers())
    : base
  // Een oude cache of een offline toegevoegd item heeft nog niet alle velden.
  // Zo werkt dezelfde regel ook voordat de server de nieuwe stand heeft gestuurd.
  return list.map((item) => ({
    ...item,
    scope: item.scope || 'shared',
    owner_id: item.owner_id || null,
    buy: item.buy ? 1 : 0,
    checks: item.checks || [],
  }))
}

// Wat de prullenbak van een item laat zien. Ook een item dat je offline
// weghaalde, staat daar meteen met zijn naam, groep en notitie.
function packingTrashInfo(item) {
  if (!item) return null
  return {
    label: item.label,
    group_label: item.group_label,
    note: item.note || null,
    custom: item.custom ? 1 : 0,
  }
}

// Een bestaand item aanwijzen in plaats van het nog eens toe te voegen: het
// formulier gaat dicht, de zoekopdracht en het filter vallen weg en de groep
// klapt open, zodat je het item meteen ziet.
function packingRevealItem(item) {
  state.packingAdd = false
  state.packingQuery = ''
  state.packingFilter = 'alles'
  if (item && item.group_label) state.packingCollapsed.delete(item.group_label)
}

function packingRequired(item, users) {
  if (item.scope === 'owner') {
    const owner = users.find((user) => user.id === item.owner_id)
    return owner ? [owner] : []
  }
  return item.scope === 'both' ? users : []
}

function packingChecksFor(item, users) {
  const current = new Map((item.checks || []).map((check) => [String(check.user_id), check]))
  return packingRequired(item, users).map((user) => {
    const check = current.get(String(user.id))
    return {
      user_id: user.id,
      name: user.name,
      checked: Boolean(check && check.checked),
    }
  })
}

function paklijstView() {
  const list = packingList()
  if (!list.length) return '<div class="empty">De paklijst wordt nog geladen.</div>'
  const users = packingUsers()
  const me = packingMe()
  // Wat de server al verborg, plus wat je op dit toestel weghaalde maar nog
  // niet verzond: dat staat er meteen in, anders kun je het zonder bereik niet
  // terugzetten.
  const trash = packingTrash(state.data && state.data.packingTrash, state.queue)
  const stats = packingProgress(list, users)
  const groups = new Map()
  for (const item of list) {
    if (!groups.has(item.group_label)) groups.set(item.group_label, [])
    groups.get(item.group_label).push(item)
  }
  const labels = [...groups.keys()]
  const query = state.packingQuery.trim()
  const filtering = Boolean(query) || state.packingFilter !== 'alles'
  const matches = (item) => packingMatches(item, { query, filter: state.packingFilter, meId: me && me.id })
  const visible = list.filter(matches)
  const percent = stats.total ? Math.round((stats.done / stats.total) * 100) : 0
  const filters = [
    ['alles', 'Alles'],
    ['open', 'Nog te gaan'],
    ['mijn', 'Mijn spullen'],
    ['kopen', 'Te kopen'],
  ]
  return `
    <div class="section-title" style="margin-top:0"><b>Paklijst</b> · ${stats.done}/${stats.total} items${
      stats.buy ? ` · ${stats.buy} te kopen` : ''
    }</div>
    <div class="packing-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${stats.total}" aria-valuenow="${stats.done}" aria-label="${percent}% ingepakt"><span style="width:${percent}%"></span></div>
    ${
      stats.personal && stats.people.length
        ? `<div class="packing-people">${stats.people
            .map((person) => `<span>${esc(person.name)} ${person.done}/${person.total}</span>`)
            .join('')}</div>`
        : ''
    }
    <p class="hint" style="margin-top:0">Wat je afvinkt, zien jullie beiden. Alles is standaard gedeeld; zet een item op
      <b>Allebei</b> of op een naam via <b>Bewerken</b>. De eerste zeven groepen komen van
      <a href="${esc(PACKING_SOURCE.url)}" target="_blank" rel="noreferrer">${esc(PACKING_SOURCE.label)}</a>;
      <b>Vaak vergeten</b> is onze aanvulling.</p>
    <div class="packing-actions">
      <button class="btn ghost" data-act="packing-add-open">+ Item toevoegen</button>
      <button class="btn ghost" data-act="packing-edit">${state.packingEdit ? 'Klaar' : 'Bewerken'}</button>
    </div>
    ${
      state.packingAdd
        ? `<div class="card packing-add">
            <label class="label" for="packing-new" style="margin-top:0">Wat wil je toevoegen?</label>
            <input class="field" id="packing-new" maxlength="120" autocomplete="off" placeholder="Bijv. extra batterijen" value="${esc(
              state.packingDraft.label,
            )}" />
            <label class="label" for="packing-group">In welke groep?</label>
            <select class="field" id="packing-group">
              ${labels
                .map(
                  (label) =>
                    `<option value="${esc(label)}"${label === state.packingDraft.group ? ' selected' : ''}>${esc(label)}</option>`,
                )
                .join('')}
            </select>
            <label class="label" for="packing-for">Voor wie?</label>
            <select class="field" id="packing-for">
              <option value="shared"${state.packingDraft.for === 'shared' ? ' selected' : ''}>Samen (één vinkje)</option>
              <option value="both"${state.packingDraft.for === 'both' ? ' selected' : ''}>Allebei (een vinkje per persoon)</option>
              ${users
                .map(
                  (user) =>
                    `<option value="owner:${esc(user.id)}"${
                      state.packingDraft.for === `owner:${user.id}` ? ' selected' : ''
                    }>Alleen ${esc(user.name)}</option>`,
                )
                .join('')}
            </select>
            <div class="packing-add-actions">
              <button class="btn" data-act="packing-add-save"${state.packingBusy ? ' disabled' : ''}>${
                state.packingBusy ? 'Toevoegen…' : 'Toevoegen'
              }</button>
              <button class="btn ghost" data-act="packing-add-cancel">Annuleren</button>
            </div>
          </div>`
        : ''
    }
    <div class="packing-search">
      <input class="field" id="packing-search" type="search" autocomplete="off" placeholder="Zoek in de paklijst" value="${esc(
        state.packingQuery,
      )}" aria-label="Zoek in de paklijst" />
    </div>
    <div class="filter-row packing-filters">
      ${filters
        .map(
          ([value, label]) =>
            `<button class="chip${state.packingFilter === value ? ' active' : ''}" data-act="packing-filter" data-filter="${value}">${label}</button>`,
        )
        .join('')}
    </div>
    ${state.packingEdit ? '<p class="hint" style="margin:0 0 8px">Kies voor wie een item is, wie het meeneemt of wat je nog moet kopen. Een andere keuze wist de vinkjes van dat item; × haalt het uit de lijst. Bij elk item zet je een notitie; bij een eigen item pas je ook de naam en de groep aan. Wat je weghaalt, staat in de prullenbak.</p>' : ''}
    <section class="card">
      ${[...groups]
        .map(([label, items]) => {
          const groupItems = filtering ? items.filter(matches) : items
          if (!groupItems.length) return ''
          const groupDone = items.filter((item) => item.checked).length
          const groupBuy = items.filter((item) => item.buy && !item.checked).length
          const collapsed = !filtering && state.packingCollapsed.has(label)
          return `<div class="packing-group">
            <button class="packing-head" data-act="packing-collapse" data-group="${esc(label)}" aria-expanded="${!collapsed}">
              <b>${esc(label)}</b>
              <span class="hint">${groupDone}/${items.length}${groupBuy ? ` · ${groupBuy} te kopen` : ''} ${collapsed ? '▸' : '▾'}</span>
            </button>
            ${collapsed ? '' : groupItems.map((item) => packingRow(item, state.packingEdit, users)).join('')}
          </div>`
        })
        .join('')}
      ${
        visible.length
          ? ''
          : `<div class="empty">Geen items gevonden voor deze zoekopdracht. <button class="btn ghost" data-act="packing-clear">Alles tonen</button></div>`
      }
    </section>
    <div class="packing-trash">
      <button class="btn ghost" data-act="packing-trash">${
        state.packingTrashOpen ? 'Prullenbak sluiten' : `Prullenbak (${trash.length})`
      }</button>
      ${
        !state.packingTrashOpen
          ? ''
          : trash.length
            ? `<div class="packing-trash-list">${trash
                .map(
                  (item) => `<div class="packing-trash-row">
                    <span class="packing-text"><span class="packing-label">${esc(item.label)}</span>${
                      item.note ? `<span class="packing-note">${esc(item.note)}</span>` : ''
                    }</span>
                    <span class="packing-tag">${esc(item.group_label)}</span>
                    ${item.queued ? '<span class="packing-tag">wachtrij</span>' : ''}
                    <button class="btn ghost" data-act="packing-trash-restore" data-id="${esc(item.id)}">Terugzetten</button>
                  </div>`,
                )
                .join('')}</div>`
            : '<p class="hint" style="margin:8px 0 0">De prullenbak is leeg.</p>'
      }
    </div>
  `
}

function packingTags(item, users) {
  const tags = []
  if (item.pending) tags.push('wachtrij')
  if (item.buy) tags.push('te kopen')
  if (item.scope === 'both') tags.push('allebei')
  if (item.scope === 'owner') {
    const owner = users.find((user) => user.id === item.owner_id)
    tags.push(owner ? owner.name : 'persoonlijk')
  } else if (item.owner_id) {
    const owner = users.find((user) => user.id === item.owner_id)
    tags.push(owner ? `${owner.name} neemt mee` : 'toegewezen')
  }
  if (item.scope === 'shared' && item.checked && item.checked_by) tags.push(item.checked_by)
  return tags.length
    ? `<span class="packing-tags">${tags.map((tag) => `<span class="packing-tag">${esc(tag)}</span>`).join('')}</span>`
    : ''
}

function packingRow(item, editable = false, users = []) {
  const remove = editable
    ? `<button class="packing-remove" data-act="packing-remove" data-id="${esc(item.id)}" aria-label="Verwijder ${esc(
        item.label,
      )}">×</button>`
    : ''
  if (item.scope === 'both') {
    const checks = packingChecksFor(item, users)
    return `<div class="packing-row">
      <div class="packing-item packing-both ${item.checked ? 'done' : ''}">
        <span class="packing-checks">
          ${checks
            .map(
              (check) =>
                `<button class="packing-check${check.checked ? ' on' : ''}" data-act="packing-toggle" data-id="${esc(
                  item.id,
                )}" data-for="${esc(check.user_id)}" aria-pressed="${check.checked ? 'true' : 'false'}" aria-label="${esc(
                  check.name,
                )}: ${esc(item.label)}">${check.checked ? '✓' : esc(initials(check.name))}</button>`,
            )
            .join('')}
        </span>
        <span class="packing-text"><span class="packing-label">${esc(item.label)}</span>${
          item.note ? `<span class="packing-note">${esc(item.note)}</span>` : ''
        }</span>
        ${packingTags(item, users)}
      </div>
      ${remove}
    </div>
    ${editable ? packingEditTools(item, users) : ''}`
  }
  const ownerCheck =
    item.scope === 'owner'
      ? Boolean((item.checks || []).find((check) => String(check.user_id) === String(item.owner_id))?.checked)
      : Boolean(item.checked)
  const row = `<button class="packing-item ${item.checked ? 'done' : ''}" data-act="packing-toggle" data-id="${esc(
    item.id,
  )}" aria-pressed="${ownerCheck ? 'true' : 'false'}">
    <span class="packing-box" aria-hidden="true">${ownerCheck ? '✓' : '○'}</span>
    <span class="packing-text"><span class="packing-label">${esc(item.label)}</span>${
      item.note ? `<span class="packing-note">${esc(item.note)}</span>` : ''
    }</span>
    ${packingTags(item, users)}
  </button>`
  if (!editable) return `<div class="packing-row">${row}</div>`
  return `<div class="packing-row">${row}${remove}</div>${packingEditTools(item, users)}`
}

function packingEditTools(item, users) {
  const scopeValue = item.scope === 'owner' ? `owner:${item.owner_id || ''}` : item.scope
  return `<div class="packing-tools">
    <label class="packing-tool"><span>Voor</span>
      <select class="field" data-act="packing-scope" data-id="${esc(item.id)}">
        <option value="shared"${scopeValue === 'shared' ? ' selected' : ''}>Samen</option>
        <option value="both"${scopeValue === 'both' ? ' selected' : ''}>Allebei</option>
        ${users
          .map(
            (user) =>
              `<option value="owner:${esc(user.id)}"${scopeValue === `owner:${user.id}` ? ' selected' : ''}>Alleen ${esc(
                user.name,
              )}</option>`,
          )
          .join('')}
      </select>
    </label>
    ${
      item.scope === 'shared'
        ? `<label class="packing-tool"><span>Neemt mee</span>
            <select class="field" data-act="packing-owner" data-id="${esc(item.id)}">
              <option value=""${!item.owner_id ? ' selected' : ''}>Nog niet verdeeld</option>
              ${users
                .map(
                  (user) =>
                    `<option value="${esc(user.id)}"${item.owner_id === user.id ? ' selected' : ''}>${esc(user.name)}</option>`,
                )
                .join('')}
            </select>
          </label>`
        : ''
    }
    <button class="chip packing-buy${item.buy ? ' active' : ''}" data-act="packing-buy" data-id="${esc(
      item.id,
    )}" aria-pressed="${item.buy ? 'true' : 'false'}">${item.buy ? 'Te kopen ✓' : 'Te kopen'}</button>
    <button class="chip packing-edit-open" data-act="packing-edit-item" data-id="${esc(
      item.id,
    )}">${item.custom ? 'Naam &amp; notitie' : 'Notitie'}</button>
  </div>${packingItemEditForm(item)}`
}

// Een notitie bij elk item; bij een eigen item ook de naam en de groep. De
// bronlijst van Festileaks houdt zijn eigen naam en groep.
function packingItemEditForm(item) {
  const edit = state.packingItemEdit
  if (!edit || String(edit.id) !== String(item.id)) return ''
  const labels = [...new Set(((state.data && state.data.packing) || []).map((row) => row.group_label))]
  return `<div class="packing-item-edit">
    ${
      item.custom
        ? `<label class="label" for="packing-edit-label">Naam</label>
    <input class="field" id="packing-edit-label" maxlength="120" autocomplete="off" value="${esc(edit.label)}" />
    <label class="label" for="packing-edit-group">Groep</label>
    <select class="field" id="packing-edit-group">
      ${labels
        .map(
          (label) =>
            `<option value="${esc(label)}"${label === edit.group ? ' selected' : ''}>${esc(label)}</option>`,
        )
        .join('')}
    </select>`
        : ''
    }
    <label class="label" for="packing-edit-note">Notitie</label>
    <input class="field" id="packing-edit-note" maxlength="280" autocomplete="off" placeholder="Bijv. ligt in de blauwe tas" value="${esc(
      edit.note,
    )}" />
    <div class="packing-add-actions">
      <button class="btn" data-act="packing-edit-save"${state.packingBusy ? ' disabled' : ''}>${
        state.packingBusy ? 'Opslaan…' : 'Opslaan'
      }</button>
      <button class="btn ghost" data-act="packing-edit-cancel">Annuleren</button>
    </div>
  </div>`
}

async function savePackingMeta(item, patch) {
  const payload = {
    scope: patch.scope || item.scope || 'shared',
    owner: patch.owner !== undefined ? patch.owner : item.owner_id || null,
    buy: patch.buy !== undefined ? (patch.buy ? 1 : 0) : item.buy ? 1 : 0,
  }
  const op = packingMetaOp(item.id, payload)
  // Een item dat zelf nog in de wachtrij staat, houdt zijn keuze daar: de
  // toevoeging gaat toch al als eerste naar de server.
  if (packingQueuedAdd(item.id)) {
    state.queue = upsertOp(state.queue, op)
    persistQueue()
    render()
    return
  }
  const res = await post('/api/packing/meta', { id: item.id, ...payload })
  if (!res || res.error) {
    if (shouldRetry(res)) {
      enqueue(op)
      toast('Offline bewaard — gaat mee zodra je weer bereik hebt')
      return
    }
    return toast(res && res.error ? res.error : 'Niet opgeslagen')
  }
  await fetchState(true)
}

// Home houdt alleen de voortgang bij: de hele lijst staat in het tabblad.
function packingSummary() {
  const list = packingList()
  if (!list.length) return ''
  const stats = packingProgress(list, packingUsers())
  const remaining = stats.total - stats.done
  const percent = stats.total ? Math.round((stats.done / stats.total) * 100) : 0
  return `
    <section class="card packing-summary">
      <div class="section-title"><b>Paklijst</b> · ${stats.done}/${stats.total}</div>
      <div class="packing-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${stats.total}" aria-valuenow="${stats.done}" aria-label="${percent}% ingepakt"><span style="width:${percent}%"></span></div>
      <p class="hint" style="margin:0 0 10px">${
        remaining ? `${remaining} ${remaining === 1 ? 'ding' : 'dingen'} nog te gaan.` : 'Alles afgevinkt.'
      }${stats.buy ? ` ${stats.buy} nog te kopen.` : ''} Wat je afvinkt, zien jullie beiden.</p>
      <button class="btn" data-act="tab" data-tab="paklijst">Open de paklijst</button>
    </section>`
}

// De tent terugvinden: één gedeeld punt op de camping. Binnen 5 meter zegt de
// app dat je er staat — en als de meting daar te grof voor is, zegt hij dat
// erbij in plaats van te doen alsof het klopt.
function tentCard() {
  const tent = state.data.tent
  const busy = state.tentBusy
  const find = state.tentFind

  if (!tent) {
    return `<div class="card tent-card" style="margin-top:12px">
      <span class="label" style="margin-top:0">Onze tent</span>
      <p class="hint" style="margin:0 0 8px">Leg de tent één keer vast als je er staat. De app onthoudt de plek, zodat je hem later terugvindt — ook zonder bereik.</p>
      <button class="btn" data-act="tent-save"${busy ? ' disabled' : ''}>${busy === 'save' ? 'gps zoeken…' : 'Leg de tent vast'}</button>
      ${
        busy === 'denied'
          ? '<p class="hint" style="margin:6px 0 0">Zonder toestemming voor locatie kan de app de tent niet vastleggen. Zet locatie aan voor deze app en probeer opnieuw.</p>'
          : busy === 'failed' || busy === 'unavailable'
            ? '<p class="hint" style="margin:6px 0 0">Geen bruikbare gps-meting. Probeer het opnieuw in de open lucht.</p>'
            : ''
      }
    </div>`
  }

  let result = ''
  if (find && find.kind === 'here') {
    result = find.certain
      ? '<div class="tent-find here">Je staat bij de tent.</div>'
      : `<div class="tent-find here">Je bent binnen ${TENT_RADIUS} m van de tent, maar de meting is ${esc(
          accuracyText(find.accuracy),
        )} — kijk even rond.</div>`
  } else if (find && find.kind === 'near') {
    const trend =
      find.trend === 'closer' ? ' · je komt dichterbij' : find.trend === 'farther' ? ' · je loopt ervandaan' : ''
    result = `<div class="tent-find">Nog <b>${find.meters} m</b>${trend} <span class="hint">(${esc(
      accuracyText(find.accuracy),
    )})</span></div>`
  } else if (find) {
    result =
      '<p class="hint" style="margin:6px 0 0">Geen bruikbare gps-meting. Probeer het opnieuw, of loop een stukje naar open lucht.</p>'
  }

  return `<div class="card tent-card" style="margin-top:12px">
    <span class="label" style="margin-top:0">Onze tent</span>
    <p class="hint" style="margin:0">Vastgelegd ${esc(shortDate(tent.updated_at))} · ${esc(accuracyText(tent.accuracy))}${
      tent.pending ? ' · nog niet verzonden' : ''
    }</p>
    ${result}
    <div class="filter-row" style="gap:8px;flex-wrap:wrap;margin-top:8px">
      <button class="btn" data-act="tent-find"${busy ? ' disabled' : ''}>${
        busy === 'find' ? 'gps zoeken…' : find ? 'Opnieuw meten' : 'Zoek de tent'
      }</button>
      <button class="btn ghost" data-act="tent-save"${busy ? ' disabled' : ''}>Opnieuw vastleggen</button>
      <button class="btn ghost" data-act="tent-remove">Wissen</button>
    </div>
    ${
      Number(tent.accuracy) > 20
        ? '<p class="hint" style="margin:6px 0 0">De tent is met een onnauwkeurige meting vastgelegd. Leg hem opnieuw vast als je er staat, dan wordt het punt scherper.</p>'
        : ''
    }
  </div>`
}

async function saveTent(fix) {
  const payload = { lat: fix.lat, lon: fix.lon, accuracy: fix.accuracy }
  const res = withoutNetwork() ? { error: 'Geen verbinding' } : await post('/api/tent', payload)
  if (res && res.error) {
    if (!shouldRetry(res)) {
      state.tentBusy = null
      render({ keepScroll: true })
      return toast(res.error)
    }
    // Zonder bereik onthouden we hem lokaal en gaat hij mee zodra het kan.
    state.data.tent = { ...payload, updated_at: new Date().toISOString(), pending: true }
    state.tentBusy = null
    state.tentFind = null
    enqueue(tentOp(payload))
    return toast('Geen bereik — de tent gaat mee zodra er verbinding is')
  }
  state.data.tent = res.tent
  state.tentBusy = null
  state.tentFind = null
  await fetchState(true)
  render({ keepScroll: true })
  return toast(`Tent vastgelegd · ${accuracyText(fix.accuracy)}`)
}

// Waar sta je: bij een podium of op de camping. Eén keuze per account, zodat
// het vertrekadvies ook bij het eerste optreden van de dag een vertrekpunt
// heeft in plaats van "afstand onbekend".
function hereCard() {
  const here = (state.data.me && state.data.me.here) || ''
  const stages = (state.data.stages || []).slice().sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
  const routes = state.data.routes || []
  const campingKnown = routes.some((r) => String(r.id || '').includes('camping'))
  const tentKnown = routes.some((r) => String(r.id || '').includes(TENT))
  let hint
  if (here === 'camping') {
    hint = campingKnown
      ? 'Je staat op de camping. Het advies rekent met de afstand vanaf de camping naar het podium.'
      : 'Je staat op de camping, maar de afstand camping → podium is nog niet bekend. Vul hem één keer in op de plattegrond, onder <b>Camping → podium</b>; daarna rekent het advies ermee.'
  } else if (here === TENT) {
    hint = tentKnown
      ? 'Je staat bij de tent. Het advies telt de metingen <b>tent → ingang</b> en <b>ingang → podium</b> bij elkaar.'
      : 'Je staat bij de tent, maar die twee stukken zijn nog niet gemeten. Start de loopklok bij de tent en stop bij de ingang; meet daarna vanaf de ingang naar het podium.'
  } else if (here) {
    hint = `Je staat bij ${esc(placeName(here))}. Het advies rekent vanaf daar, ook als je nog niets hebt gezien.`
  } else {
    hint = 'Zet hier waar je staat, dan weet het vertrekadvies ook bij het eerste optreden van de dag waar je vandaan komt.'
  }
  return `<div class="card here-card" style="margin-top:12px">
    <span class="label" style="margin-top:0">Waar sta je</span>
    <div class="filter-row" style="gap:8px;flex-wrap:wrap">
      <select class="field" id="here-choice">
        <option value="">Nog niet gekozen</option>
        ${stages.map((s) => `<option value="${esc(s.id)}"${here === s.id ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}
        ${EXTRA_PLACES.map(
          (place) => `<option value="${esc(place.id)}"${here === place.id ? ' selected' : ''}>${esc(place.label)}</option>`,
        ).join('')}
      </select>
      <button class="btn" data-act="here-save">Bewaren</button>
      ${here === 'camping' && !campingKnown ? '<button class="btn ghost" data-act="tab" data-tab="plattegrond">Afstanden invullen</button>' : ''}
    </div>
    <p class="hint" style="margin:6px 0 0">${hint}</p>
  </div>`
}

// Tips van Guusje staan bovenaan het dashboard, tot je ze gezien hebt.
function tipsCard() {
  const tips = unreadTips()
  if (!tips.length) return ''
  return `<div class="card tip-card" style="margin-top:12px">
    <b>💡 ${esc(partnerName())} tipte je</b>
    ${tips
      .slice(0, 3)
      .map((t) => {
        const act = findAct(t.act_id)
        return `<div class="tip-item unread">
          <b>${esc(act ? act.name : 'Onbekende act')}</b> <span class="hint">${esc(shortDate(t.created_at))}</span>
          <p>${esc(t.message)}</p>
          ${act ? `<button class="chip" data-act="open" data-id="${esc(t.act_id)}">Bekijk</button>` : ''}
        </div>`
      })
      .join('')}
    <button class="btn ghost" style="margin-top:8px;width:100%" data-act="tips-seen">Gezien</button>
  </div>`
}

/* ------------------------------ artiesten -------------------------------- */

function artiestenView() {
  // De wensenlijst staat hier achter één knop: op het dashboard nam hij te veel
  // ruimte in en duwde hij het nieuws naar beneden.
  const wishlistToggle = `<div class="filters status-tabs">
    <button class="chip ${state.wishlistOpen ? 'active' : ''}" data-act="wishlist-toggle">Wensenlijst <span class="sub">${(state.data.wishes || []).length}</span></button>
  </div>`
  if (state.wishlistOpen) return `${wishlistToggle}${wishlistView()}`
  const q = state.query.trim().toLowerCase()
  // Dezelfde splitsing als op het dashboard: bevestigd tegenover gerucht. De
  // tabbladen zorgen dat je geruchten alleen ziet als je er zelf naartoe gaat.
  const rumors = rumorActs()
  const confirmed = confirmedActs()
  const rumorTotal = rumors.length
  const hiddenCandidates = state.artStatus === 'gerucht' ? state.data.hiddenCandidates || [] : []
  const confirmedTotal = confirmed.length
  const all = state.artStatus === 'gerucht' ? rumors : confirmed
  // Deze tab kijkt altijd over alle dagen; de lijst is per dag gegroepeerd.
  const base = all
  const matches = q
    ? all.filter(
        (a) =>
          a.name.toLowerCase().includes(q) ||
          String(a.genre || '').toLowerCase().includes(q) ||
          kindLabel(a.kind).toLowerCase().includes(q),
      )
    : base
  const stages = (state.data.stages || []).slice().sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
  const list = applyArtFilter(matches)
    .filter((a) => state.kindFilter === 'alles' || normalizeKind(a.kind) === state.kindFilter)
    .filter((a) => state.artDay === 'alles' || a.day === Number(state.artDay))
    .filter((a) => state.artStage === 'alles' || a.stage_id === state.artStage)
  const mineOpen = all.filter((a) => myScore(a.id) === 0)
  const partnerOpen = partnerId() ? all.filter((a) => partnerScore(a.id) === 0) : []
  const bothOpen = mineOpen.filter((a) => partnerScore(a.id) === 0)
  const unknownKind = all.filter((a) => normalizeKind(a.kind) === 'onbekend').length
  const counts = {
    alles: all.length,
    onbeoordeeld: mineOpen.length,
    favorieten: all.filter((a) => myScore(a.id) === 5).length,
    verschil: all.filter(disagree).length,
  }
  const filters = [
    ['alles', 'Alles', counts.alles],
    ['onbeoordeeld', 'Onbeoordeeld', counts.onbeoordeeld],
    ['favorieten', 'Favorieten', counts.favorieten],
    ['verschil', 'Verschil', counts.verschil],
  ]
  const groups = DAYS.map((d) => ({ d, acts: list.filter((a) => a.day === d.day).sort(byStart) })).filter((g) => g.acts.length)
  const loose = list.filter((a) => a.day == null)
  const pickedDay = DAYS.find((d) => String(d.day) === state.artDay)
  const pickedStage = stages.find((s) => s.id === state.artStage)
  const scope =
    (q ? `voor “${esc(state.query.trim())}”` : state.artFilter === 'onbeoordeeld' ? unratedScope() : pickedDay ? `op ${esc(pickedDay.label)}` : 'over alle dagen') +
    (pickedStage ? ` · ${esc(pickedStage.name)}` : '')

  return `
    ${wishlistToggle}
    <div class="filters status-tabs">
      <button class="chip ${state.artStatus === 'bevestigd' ? 'active' : ''}" data-act="art-status" data-status="bevestigd">Bevestigd <span class="sub">${confirmedTotal}</span></button>
      <button class="chip ${state.artStatus === 'gerucht' ? 'active' : ''}" data-act="art-status" data-status="gerucht">Geruchten <span class="sub">${rumorTotal}</span></button>
    </div>
    ${
      state.artStatus === 'gerucht'
        ? '<p class="hint" style="margin-top:8px">Nog niet bevestigd: aanwijzingen en speculaties. Bij elke naam staat de bron en de datum waarop die de naam noemde.</p>'
        : ''
    }
    <div class="filters">
      ${filters
        .map(
          ([id, label, n]) =>
            `<button class="chip ${state.artFilter === id ? 'active' : ''}" data-act="art-filter" data-filter="${id}">${label} <span class="sub">${n}</span></button>`,
        )
        .join('')}
    </div>
    <div class="filter-row">
      <select class="field" id="art-day" data-act="art-day" aria-label="Filter op dag">
        <option value="alles" ${state.artDay === 'alles' ? 'selected' : ''}>Alle dagen</option>
        ${DAYS.map(
          (d) => `<option value="${d.day}" ${state.artDay === String(d.day) ? 'selected' : ''}>${esc(d.label)}</option>`,
        ).join('')}
      </select>
      <select class="field" id="art-stage" data-act="art-stage" aria-label="Filter op podium">
        <option value="alles" ${state.artStage === 'alles' ? 'selected' : ''}>Alle podia</option>
        ${stages
          .map(
            (s) => `<option value="${s.id}" ${state.artStage === s.id ? 'selected' : ''}>${esc(s.name)}</option>`,
          )
          .join('')}
      </select>
    </div>
    <select class="field kind-filter" id="kind-filter" aria-label="Soort optreden">
      <option value="alles">Alle soorten optredens</option>
      ${ACT_KINDS.map(([value, label]) => `<option value="${value}" ${state.kindFilter === value ? 'selected' : ''}>${esc(label)}</option>`).join('')}
    </select>
    ${
      unknownKind
        ? `<button class="chip ${state.kindFilter === 'onbekend' ? 'active' : ''}" data-act="kind-filter" data-kind="onbekend">${unknownKind} zonder soort</button>`
        : ''
    }
    ${
      state.artFilter === 'onbeoordeeld' && partnerId()
        ? `<div class="filters subfilters">
            ${[
              ['mij', `${state.data.me.name} nog`, mineOpen.length],
              ['partner', `${partnerName()} nog`, partnerOpen.length],
              ['beiden', 'Beiden nog', bothOpen.length],
            ]
              .map(
                ([id, label, n]) =>
                  `<button class="chip ${state.unratedWho === id ? 'active' : ''}" data-act="unrated-who" data-who="${id}">${esc(label)} <span class="sub">${n}</span></button>`,
              )
              .join('')}
          </div>`
        : ''
    }
    <div style="margin-top:10px">
      <input class="field" id="search" type="search" placeholder="Zoek een artiest, alle dagen…" value="${esc(state.query)}" />
    </div>
    <div class="search-head">
      <b>${list.length}</b> ${list.length === 1 ? 'artiest' : 'artiesten'} ${scope}
      ${q ? '<button class="chip" data-act="clear-search">Wissen</button>' : ''}
    </div>
    ${list.length ? groups.map((g) => dayGroup(g.d, g.acts, false, state.artStatus === 'gerucht')).join('') : emptyArtView()}
    ${
      loose.length
        ? `<div class="section-title"><b>Nog geen dag</b> · ${loose.length}</div>${loose.map(candidateRow).join('')}`
        : ''
    }
    ${hiddenCandidates.length ? hiddenCandidatesHtml(hiddenCandidates) : ''}
  `
}

function applyArtFilter(list) {
  if (state.artFilter === 'onbeoordeeld') {
    const who = partnerId() ? state.unratedWho : 'mij'
    if (who === 'partner') return list.filter((a) => partnerScore(a.id) === 0)
    if (who === 'beiden') return list.filter((a) => myScore(a.id) === 0 && partnerScore(a.id) === 0)
    return list.filter((a) => myScore(a.id) === 0)
  }
  if (state.artFilter === 'favorieten') return list.filter((a) => myScore(a.id) === 5)
  if (state.artFilter === 'verschil') return list.filter(disagree)
  return list
}

function disagree(a) {
  const mine = myScore(a.id)
  const theirs = partnerScore(a.id)
  return Boolean(mine && theirs && mine !== theirs)
}

function unratedScope() {
  if (state.unratedWho === 'partner' && partnerId()) return `die ${esc(partnerName())} nog moet beoordelen`
  if (state.unratedWho === 'beiden') return 'die jullie beiden nog moeten beoordelen'
  return 'die jij nog moet beoordelen'
}

// Gerucht of speculatie: nog niet bevestigd voor Lowlands. De lijst staat in
// public/act-status.js, dezelfde die de Worker voor de editie-tellingen gebruikt.
function isUnconfirmed(act) {
  return isUnconfirmedStatus(act.status)
}

// Bevestigde artiesten en geruchten op één plek, zodat het dashboard en de
// artiestenlijst dezelfde grens trekken.
function confirmedActs() {
  return (state.data.acts || []).filter((a) => !a.cancelled && !isUnconfirmed(a))
}

function rumorActs() {
  return (state.data.acts || []).filter((a) => !a.cancelled && isUnconfirmed(a))
}

// Een kandidaat zonder dag kun je verbergen als je hem niet meer verwacht: hij
// verdwijnt uit de lijst en de tellingen, maar blijft bestaan met zijn
// beoordelingen en komt bij een herstart niet terug. Terugzetten staat eronder.
function candidateRow(act) {
  // Alleen een gerucht kun je verbergen; een bevestigde act zonder dag is
  // programmering en houdt geen verbergknop (de Worker weigert die ook).
  const hide = isUnconfirmed(act)
    ? `<button class="chip candidate-hide" data-act="candidate-hide" data-id="${esc(act.id)}" aria-label="${esc(
        act.name,
      )} verbergen">verbergen</button>${candidateSource(act)}`
    : ''
  return `<div class="candidate-row">${actRow(act, false)}${hide}</div>`
}

// Waar komt dit gerucht vandaan? De link wijst naar het artikel of de post zelf,
// met de kop of de titel erboven, zodat je hem terug kunt lezen en zelf kunt
// beoordelen of het echt een gerucht is. Daaronder de letterlijke passage waarin
// de bron de naam aan Lowlands koppelt, met de naam van de bron en de datum.
// Noemt de bron geen datum of passage, dan blijft dat weg; zonder bron staat er
// niets.
function candidateSource(act, withLabel = true) {
  if (!act.source_url) return ''
  const host = String(act.source_url).replace(/^https?:\/\//, '').split('/')[0]
  const name = act.source_name || host.replace(/^www\./, '')
  const date = act.source_date ? candidateDate(act.source_date) : ''
  const title = String(act.source_title || '').trim()
  const quote = String(act.source_quote || '').trim()
  const meta = (title ? [name, date] : [date]).filter(Boolean).join(' · ')
  return `<div class="candidate-source">
    <p>${withLabel ? 'Bron: ' : ''}<a href="${esc(act.source_url)}" target="_blank" rel="noopener noreferrer">${esc(
      title || name,
    )} ↗</a>${meta ? ` · ${esc(meta)}` : ''}</p>
    ${quote ? `<p class="candidate-quote">“${esc(quote)}”</p>` : ''}
  </div>`
}

// Dezelfde bron ook in het detailpaneel van de artiest: de kop met link, de
// bronnaam, de datum en de letterlijke passage. Zo hoef je niet in de
// geruchtenlijst te staan om te kunnen nalezen waar een naam vandaan komt.
function sheetSourceView(act) {
  if (!act.source_url) return ''
  return `<div class="sheet-source">
    <span class="label">Bron</span>
    ${candidateSource(act, false)}
  </div>`
}

// Alleen het datumdeel: '2026-11-04' wordt 4 november 2026, dezelfde dag als in
// de bron. Rekenen met een tijdzone zou er zomaar een dag naast kunnen zitten.
function candidateDate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''))
  if (!match) return ''
  return `${Number(match[3])} ${MONTH_LONG[Number(match[2]) - 1]} ${match[1]}`
}

function hiddenCandidatesHtml(list) {
  return `<div class="section-title"><b>Verborgen</b> · ${list.length}</div>
    <p class="hint">Deze namen staan niet meer in de lijst of in de tellingen. Je kunt ze terugzetten.</p>
    ${list
      .map(
        (act) =>
          `<div class="candidate-row hidden-candidate"><div class="candidate-name"><b>${esc(act.name)}</b>${
            act.genre ? ` <span class="hint">${esc(act.genre)}</span>` : ''
          }</div><button class="chip" data-act="candidate-show" data-id="${esc(act.id)}">terugzetten</button></div>`,
      )
      .join('')}`
}

function emptyArtView() {
  if (state.artStatus === 'gerucht' && state.artFilter === 'alles') {
    return '<div class="empty">Nog geen geruchten. Een nieuw gerucht komt mee met Nieuws &amp; geruchten.</div>'
  }
  if (state.artFilter === 'onbeoordeeld') {
    if (state.unratedWho === 'partner' && partnerId()) return `<div class="empty">${esc(partnerName())} heeft alles beoordeeld. Netjes.</div>`
    if (state.unratedWho === 'beiden') return '<div class="empty">Niets meer open bij jullie beiden.</div>'
    return '<div class="empty">Alles is beoordeeld. Netjes.</div>'
  }
  if (state.artFilter === 'favorieten') return '<div class="empty">Nog geen favorieten. Tik op een artiest en kies “Favoriet”.</div>'
  if (state.artFilter === 'verschil') return '<div class="empty">Geen meningsverschillen — of er is nog te weinig beoordeeld.</div>'
  return '<div class="empty">Geen artiest gevonden. Zoek op een andere naam of kies een andere dag.</div>'
}

// In de geruchtenlijst hoort bij elke naam waar hij vandaan komt. Een gerucht
// met een dag (bijvoorbeeld uit een programma-import) staat tussen de dagen in
// plaats van onder "Nog geen dag", dus daar komt dezelfde bronregel onder de rij.
function dayGroup(d, acts, showDay, withCandidateSource = false) {
  if (!acts.length) return ''
  const rows = withCandidateSource
    ? acts.map((a) => `<div class="candidate-row">${actRow(a, showDay)}${candidateSource(a)}</div>`).join('')
    : acts.map((a) => actRow(a, showDay)).join('')
  return `<div class="section-title"><b style="color:${dayColor(d.day)}">${esc(d.label)}</b> · ${esc(d.long)}</div>
    ${rows}`
}

/* ---------------------------- blokkenschema ------------------------------- */

function schemaTabView() {
  const dayActs = (state.data.acts || []).filter((a) => a.day === state.day && !a.cancelled)
  const filtered = applySchemaFilter(dayActs).filter((a) => !state.hideSkipped || !isSkipped(a.id))
  return `
    ${dayChips()}
    <div class="filters">
      ${[
        ['alles', 'Alles'],
        ['mijn', state.data.me.name],
        ['partner', partnerName() || 'Guusje'],
        ['samen', 'Beiden 4+'],
        ['favorieten', 'Favorieten'],
      ]
        .map(
          ([id, label]) =>
            `<button class="chip ${state.schemaFilter === id ? 'active' : ''}" data-act="schema-filter" data-filter="${id}">${esc(label)}</button>`,
        )
        .join('')}
      <button class="chip" data-act="print-menu" aria-expanded="${state.printMenu ? 'true' : 'false'}">🖨 Printen</button>
      <button class="chip icon-chip ${state.hideSkipped ? 'active' : ''}" data-act="toggle-skipped" aria-pressed="${
        state.hideSkipped ? 'true' : 'false'
      }" title="Acts die je overslaat verbergen" aria-label="Acts die je overslaat verbergen">🚫</button>
    </div>
    ${state.printMenu ? printMenuView() : ''}
    <div class="schema-key"><span><i class="k-bar"></i>jouw beoordeling</span><span><i class="k-dot"></i>${esc(
      partnerName() || 'Guusje',
    )}</span><span><b class="k-bang">!</b> botsing</span></div>
    ${liveBar()}
    ${schemaView(dayActs, filtered)}
  `
}

// De twee printstanden achter één knop, zodat de filterrij kort blijft.
function printMenuView() {
  return `<div class="card print-menu">
    <span class="label" style="margin-top:0">Printen of pdf maken</span>
    <div class="filters">
      <button class="btn" data-act="print-schema" data-scope="filter">Zoals gefilterd</button>
      <button class="btn ghost" data-act="print-schema" data-scope="top">Alleen favorieten + heel graag</button>
    </div>
    <p class="hint" style="margin:8px 0 0">Wit papier, zwarte tekst en alleen de beoordelingskleuren. Eén pagina per festivaldag, liggend A4.</p>
    <button class="chip" data-act="print-menu" style="margin-top:8px">Sluiten</button>
  </div>`
}

function applySchemaFilter(acts) {
  if (state.schemaFilter === 'mijn') return acts.filter((a) => myScore(a.id) > 0)
  if (state.schemaFilter === 'partner') return acts.filter((a) => partnerScore(a.id) > 0)
  if (state.schemaFilter === 'samen') return acts.filter((a) => myScore(a.id) >= 4 && partnerScore(a.id) >= 4)
  if (state.schemaFilter === 'favorieten') return acts.filter((a) => myScore(a.id) === 5)
  return acts
}

function liveBar() {
  const now = nowInfo()
  return `<div class="live-bar">
    <button class="chip ${state.follow ? 'active' : ''}" data-act="follow">${state.follow ? '⏸ Volgen' : '▶ Volgen'}</button>
    <button class="chip" data-act="now" ${now ? '' : 'disabled'}>⌖ Nu</button>
    <span class="hint">${
      now ? `Het is nu ${fmt(now.minute)} · ${esc(DAYS[now.day - 1].long)}` : 'Buiten de festivaldagen staat de tijdas stil'
    }</span>
  </div>`
}

// Net als het schema op het festivalterrein: podia onder elkaar, de tijd loopt
// van links naar rechts. 1 minuut = 1,35 px, dus een uur is 81 px.
const GRID_PX_PER_MIN = 1.35

function schemaView(dayActs, filtered) {
  if (!dayActs.length) {
    return `<div class="empty" style="margin-top:14px">Nog geen acts met datum op deze dag. Importeer de programmering zodra Lowlands namen bekendmaakt (Instellingen → Programma bijwerken).</div>`
  }

  const starts = dayActs.map((a) => Number(a.start_min)).filter(Number.isFinite)
  const ends = dayActs.map((a) => Number(a.end_min == null ? Number(a.start_min) + 45 : a.end_min)).filter(Number.isFinite)
  const from = Math.floor(Math.min(...starts) / 60) * 60
  const to = Math.ceil(Math.max(...ends) / 60) * 60
  const width = Math.round((to - from) * GRID_PX_PER_MIN)
  const hourWidth = Math.round(60 * GRID_PX_PER_MIN)

  const stages = (state.data.stages || []).slice().sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
  const rows = []
  for (const stage of stages) {
    const acts = filtered.filter((a) => a.stage_id === stage.id).sort((a, b) => a.start_min - b.start_min)
    if (acts.length) rows.push({ id: stage.id, name: stage.name, acts })
  }
  const loose = filtered.filter((a) => !stages.some((s) => s.id === a.stage_id)).sort((a, b) => a.start_min - b.start_min)
  if (loose.length) rows.push({ id: 'overig', name: 'Overig', acts: loose })

  const ticks = []
  for (let m = from; m <= to; m += 60) ticks.push(m)

  if (!rows.length) {
    return `<div class="empty" style="margin-top:14px">Geen acts in deze filter${state.schemaFilter === 'alles' ? '' : ' — kies “Alles” om alles te zien'}.${
      state.hideSkipped ? ' Zet “Overslaan verbergen” uit om ook de acts te zien die je overslaat.' : ''
    }</div>`
  }

  // Alleen op de dag zelf schuift het schema naar de klok en lichten de acts op
  // die nu bezig zijn. Buiten het festival staat de tijdas gewoon op het begin.
  const now = nowInfo()
  const nowMinute = now && now.day === state.day ? now.minute : null
  const showNow = nowMinute != null && nowMinute >= from && nowMinute <= to
  const nowLeft = showNow ? Math.round((nowMinute - from) * GRID_PX_PER_MIN) : 0
  const targetScroll = showNow ? Math.max(0, nowLeft - 120) : 0
  const overlapIds = overlappingIds(filtered)

  return `
    <div class="grid-wrap" data-now="${targetScroll}" data-from="${from}" data-to="${to}">
      <div class="grid">
        <div class="grid-row head">
          <div class="grid-label head-label">Podium</div>
          <div class="grid-lane head-lane" style="width:${width}px;background-size:${hourWidth}px 100%">
            ${ticks
              .map((m) => `<span class="grid-tick" style="left:${Math.round((m - from) * GRID_PX_PER_MIN)}px">${hourText(m)}</span>`)
              .join('')}
            ${showNow ? `<span class="now-tick" style="left:${nowLeft}px">NU</span>` : ''}
          </div>
        </div>
        ${rows
          .map(
            (row) => `<div class="grid-row">
              <div class="grid-label">${esc(row.name)}</div>
              <div class="grid-lane" style="width:${width}px;background-size:${hourWidth}px 100%">
                ${row.acts.map((act) => gridBlock(act, from, showNow ? nowMinute : null, overlapIds.has(act.id))).join('')}
                ${showNow ? `<span class="now-line" style="left:${nowLeft}px"></span>` : ''}
              </div>
            </div>`,
          )
          .join('')}
      </div>
    </div>
    <p class="hint" style="margin-top:10px">${
      showNow ? `Het is nu ${hourText(nowMinute)} — de acts die nu spelen lichten op. ` : ''
    }Sleep opzij voor de late uren. Kleur = jouw beoordeling, het rondje rechtsboven = ${esc(
      partnerName() || 'Guusje',
    )}. Een rood “!” betekent dat twee optredens overlappen waarvan een van jullie er minstens één wil zien (interessant of hoger). Tik op een blok voor beoordeling, notitie en jullie keuze.</p>
    <div class="grid-legend">${LEVELS.map((l) => `<span><i style="background:${l.color}"></i>${esc(l.label)}</span>`).join('')}<span><i style="background:${UNRATED_COLOR}"></i>Nog niet</span></div>
  `
}

// Welke optredens op dezelfde dag overlappen elkaar? Dat markeren we in het
// schema, maar alleen als het ertoe doet: minstens één van jullie heeft een van
// beide acts op zijn minst "interessant" (score 3) gezet. Twee acts waar niemand
// iets mee wil leveren geen "!" op, ook al lopen ze gelijk.
function overlappingIds(acts) {
  const ids = new Set()
  const byDay = {}
  for (const act of acts) {
    if (myScore(act.id) >= 3 || partnerScore(act.id) >= 3) (byDay[act.day] ||= []).push(act)
  }
  for (const day of Object.values(byDay)) {
    const sorted = day.slice().sort(byStart)
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        if (sorted[j].start_min >= (sorted[i].end_min ?? sorted[i].start_min + 45)) break
        ids.add(sorted[i].id)
        ids.add(sorted[j].id)
      }
    }
  }
  return ids
}

function gridBlock(act, from, nowMinute, overlaps) {
  const start = Number(act.start_min)
  const end = Number(act.end_min == null ? start + 45 : act.end_min)
  const mine = myScore(act.id)
  const theirs = partnerScore(act.id)
  const choice = choiceOf(act.id)
  const color = levelColor(mine)
  const left = Math.round((start - from) * GRID_PX_PER_MIN)
  const width = Math.max(Math.round((end - start) * GRID_PX_PER_MIN) - 3, 40)
  const changed = isRecentlyChanged(act.id)
  const live = nowMinute != null && start <= nowMinute && nowMinute < end
  const cls = ['blok']
  if (changed) cls.push('changed')
  if (live) cls.push('live')
  if (overlaps) cls.push('overlap')
  if (choice) cls.push('choice-' + choice)

  return `<button class="${cls.join(' ')}" data-act="open" data-id="${esc(act.id)}" data-start="${start}" data-end="${end}" title="${esc(
    act.name,
  )} · ${fmt(start)}–${fmt(end)}${live ? ' · speelt nu' : ''}" style="left:${left}px;width:${width}px;border-left-color:${color};background:${alpha(
    color,
    mine ? 0.22 : 0.07,
  )}">
    <span class="blok-time">${live ? 'NU · ' : ''}${fmt(start)}</span>
    <span class="blok-name">${esc(act.name)}</span>
    ${choice ? `<span class="blok-choice">${esc(choiceLabel(choice))}</span>` : ''}
    ${overlaps ? '<span class="blok-overlap" title="Overlapt met een ander optreden">!</span>' : ''}
    ${
      theirs
        ? `<span class="blok-theirs" title="${esc(partnerName())}: ${esc(levelLabel(theirs))}" style="background:${levelColor(theirs)}">${esc(
            initials(partnerName()).slice(0, 1),
          )}</span>`
        : ''
    }
  </button>`
}

function alpha(hex, amount) {
  const raw = String(hex).replace('#', '')
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw
  const num = parseInt(full, 16)
  if (Number.isNaN(num)) return `rgba(255, 255, 255, ${amount})`
  return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${amount})`
}

/* -------------------------------- printen -------------------------------- */

// Afdrukstand van het blokkenschema: papier is wit met zwarte tekst. Alleen de
// beoordelingskleuren van jullie beiden blijven staan — jouw kleur als balk links
// van het blok, die van Guusje als balk rechts met haar label eronder. De
// afdruklaag bestaat alleen tijdens het printen en wordt daarna weer weggehaald.
function printSchema(scope = 'filter') {
  const sheet = document.createElement('div')
  sheet.id = 'print-sheet'
  sheet.innerHTML = printSheetHtml(scope)
  document.body.appendChild(sheet)
  const cleanup = () => {
    sheet.remove()
    window.removeEventListener('afterprint', cleanup)
  }
  window.addEventListener('afterprint', cleanup)
  window.print()
}

function printSheetHtml(scope = 'filter') {
  const days = [1, 2, 3].filter((day) => (state.data.acts || []).some((a) => a.day === day && !a.cancelled))
  const filterLabel =
    scope === 'top'
      ? 'Alleen favorieten en heel graag'
      : { alles: 'Alle optredens', mijn: state.data.me.name, partner: partnerName() || 'Guusje', samen: 'Samen', favorieten: 'Favorieten' }[
          state.schemaFilter
        ] || 'Alle optredens'
  return `<div class="print-head">
      <div>
        <strong class="print-title">Lowlands · blokkenschema</strong>
        <span class="print-sub">${esc(state.data.festival.name)} · ${esc(state.data.me.name)} &amp; ${esc(
          partnerName() || 'Guusje',
        )} · ${esc(dateRange(state.data.festival))}</span>
      </div>
      <span class="print-sub">${esc(filterLabel)}</span>
    </div>
    ${days.map((day) => printDay(day, scope)).join('')}
    <div class="print-legend">
      ${LEVELS.map(
        (l) => `<span class="print-legend-item"><i style="background:${l.color};border-color:${l.color}"></i>${esc(l.label)}</span>`,
      ).join('')}
      <span class="print-legend-item">${`<i style="background:${UNRATED_COLOR};border-color:${UNRATED_COLOR}"></i>`}Nog niet</span>
      <span class="print-note">Linkerbalk en tijd = jouw beoordeling · rechterbalk met ${esc(
        initials(partnerName() || 'Guusje'),
      )} en het label = die van ${esc(partnerName() || 'Guusje')}.</span>
    </div>`
}

function printDay(day, scope = 'filter') {
  const all = (state.data.acts || []).filter((a) => a.day === day && !a.cancelled)
  // "top" is de compacte afdruk: alleen wat een van jullie beiden favoriet of
  // heel graag vindt, zodat er een kort lijstje met must-sees op papier staat.
  const acts = (scope === 'top'
    ? all.filter((a) => myScore(a.id) >= 4 || partnerScore(a.id) >= 4)
    : applySchemaFilter(all)
  ).filter((a) => !state.hideSkipped || !isSkipped(a.id))
  const label = DAYS[day - 1] ? DAYS[day - 1].long : `Dag ${day}`
  if (!acts.length)
    return `<section class="print-day"><h2>${esc(label)}</h2><p>${
      scope === 'top' ? 'Nog geen favorieten of “heel graag” op deze dag.' : 'Geen optredens in deze selectie.'
    }</p></section>`

  const starts = acts.map((a) => Number(a.start_min)).filter(Number.isFinite)
  const ends = acts.map((a) => Number(a.end_min == null ? Number(a.start_min) + 45 : a.end_min)).filter(Number.isFinite)
  const from = Math.floor(Math.min(...starts) / 60) * 60
  const to = Math.ceil(Math.max(...ends) / 60) * 60
  // De breedte van een A4-landscape past ongeveer 960 px: verdeel de dag daarover,
  // maar nooit breder dan het schermformaat.
  const pxPerMin = Math.min(GRID_PX_PER_MIN, 960 / Math.max(to - from, 60))
  const laneWidth = Math.round((to - from) * pxPerMin)
  const hourWidth = Math.max(Math.round(60 * pxPerMin), 24)

  const stages = (state.data.stages || []).slice().sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
  const rows = []
  for (const stage of stages) {
    const list = acts.filter((a) => a.stage_id === stage.id).sort((a, b) => a.start_min - b.start_min)
    if (list.length) rows.push({ name: stage.name, acts: list })
  }
  const loose = acts.filter((a) => !stages.some((s) => s.id === a.stage_id)).sort((a, b) => a.start_min - b.start_min)
  if (loose.length) rows.push({ name: 'Overig', acts: loose })

  const ticks = []
  for (let m = from; m <= to; m += 60) ticks.push(m)

  return `<section class="print-day">
    <h2>${esc(label)}</h2>
    <div class="ps-grid">
      <div class="ps-row ps-head">
        <div class="ps-label">Podium</div>
        <div class="ps-lane" style="width:${laneWidth}px;background-size:${hourWidth}px 100%">
          ${ticks.map((m) => `<span class="ps-tick" style="left:${Math.round((m - from) * pxPerMin)}px">${hourText(m)}</span>`).join('')}
        </div>
      </div>
      ${rows
        .map(
          (row) => `<div class="ps-row">
            <div class="ps-label">${esc(row.name)}</div>
            <div class="ps-lane" style="width:${laneWidth}px;background-size:${hourWidth}px 100%">
              ${row.acts.map((act) => printBlock(act, from, pxPerMin)).join('')}
            </div>
          </div>`,
        )
        .join('')}
    </div>
  </section>`
}

function printBlock(act, from, pxPerMin) {
  const start = Number(act.start_min)
  const end = Number(act.end_min == null ? start + 45 : act.end_min)
  const theirs = partnerScore(act.id)
  const mine = levelColor(myScore(act.id))
  const theirColor = theirs ? levelColor(theirs) : ''
  const left = Math.round((start - from) * pxPerMin)
  const width = Math.max(Math.round((end - start) * pxPerMin) - 2, 26)
  // Kleur op de rand en de tekst, niet op een achtergrond: een printer laat vlakken
  // vaak weg, randen en tekst komen altijd mee. Jouw beoordeling zit links, die van
  // Guusje rechts met haar label erbij, zodat je op papier leest wat zij vond.
  return `<span class="ps-blok" style="left:${left}px;width:${width}px;border-color:${mine};border-left-color:${mine}${
    theirColor ? `;border-right:5px solid ${theirColor}` : ''
  }">
    <span class="ps-time" style="color:${mine}">${fmt(start)}</span>
    <span class="ps-name">${esc(act.name)}</span>
    ${
      theirColor
        ? `<span class="ps-theirs" style="color:${theirColor}">${esc(initials(partnerName()))} · ${esc(levelLabel(theirs))}</span>`
        : ''
    }
  </span>`
}

function hourText(min) {
  return fmt(((Number(min) % 1440) + 1440) % 1440)
}

// Welke festivaldag is het nu, en hoe laat is het op die dag? Nachtsets horen bij
// de dag ervoor, dus de dag loopt van 08:00 tot 08:00 en de klok telt door boven
// de 1440 minuten (01:30 wordt 1530).
function nowInfo() {
  const festival = state.data && state.data.festival
  if (!festival) return null
  const start = new Date(String(festival.startDate) + 'T00:00:00')
  if (Number.isNaN(start.getTime())) return null
  const now = new Date()
  for (let offset = 0; offset < 3; offset++) {
    const dayStart = new Date(start.getTime())
    dayStart.setDate(dayStart.getDate() + offset)
    const from = dayStart.getTime() + 8 * 3600000
    if (now.getTime() >= from && now.getTime() < from + 24 * 3600000) {
      return { day: offset + 1, minute: Math.floor((now.getTime() - dayStart.getTime()) / 60000) }
    }
  }
  return null
}

function scrollSchemaToNow() {
  const wrap = document.querySelector('.grid-wrap')
  if (!wrap) return
  if (state.scrollToNow) {
    state.scrollToNow = false
    scrollWrapTo(wrap, Number(wrap.dataset.now || 0))
    return
  }
  const now = nowInfo()
  if (state.follow && now && now.day === state.day) scrollWrapTo(wrap, followTarget(wrap, now.minute), 400)
}

function scrollWrapTo(wrap, left, hold = 700) {
  state.programmaticUntil = Date.now() + hold
  wrap.scrollLeft = Math.max(0, left)
}

function followTarget(wrap, minute) {
  const from = Number(wrap.dataset.from || 0)
  const left = Math.round((minute - from) * GRID_PX_PER_MIN)
  return Math.max(0, left - Math.round((wrap.clientWidth || 320) * 0.3))
}

// Elke 15 seconden: schuif de nu-lijn en de oplichtende blokken bij zonder de
// pagina opnieuw op te bouwen. Alleen als je zelf niet net hebt gescrold.
function tickSchema() {
  const wrap = document.querySelector('.grid-wrap')
  if (!wrap) return
  const from = Number(wrap.dataset.from || 0)
  const to = Number(wrap.dataset.to || 0)
  const now = nowInfo()
  const show = now && now.day === state.day && now.minute >= from && now.minute <= to
  const left = show ? Math.round((now.minute - from) * GRID_PX_PER_MIN) : null
  if (left != null) {
    for (const el of document.querySelectorAll('.now-line, .now-tick')) el.style.left = left + 'px'
  }
  for (const el of document.querySelectorAll('.blok[data-start]')) {
    const live =
      now != null && now.day === state.day && Number(el.dataset.start) <= now.minute && now.minute < Number(el.dataset.end)
    el.classList.toggle('live', live)
  }
  if (show && state.follow && Date.now() > state.programmaticUntil + 4000) {
    state.programmaticUntil = Date.now() + 400
    wrap.scrollLeft = followTarget(wrap, now.minute)
  }
}

function pauseFollow() {
  if (!state.follow) return
  state.follow = false
  localStorage.setItem('ll27:follow', '0')
  const btn = document.querySelector('[data-act="follow"]')
  if (btn) {
    btn.textContent = '▶ Volgen'
    btn.classList.remove('active')
  }
}

// Waarschuwing om weg te gaan naar je volgende gekozen optreden: in de app én
// als systeemmelding, als je daar toestemming voor hebt gegeven. De looptijd is
// de afstand tussen het podium waar je nu staat en het volgende podium.
const NOTIFIED_KEY = 'll27:notified'

function pickedAct(a) {
  return (choiceOf(a.id) && choiceOf(a.id) !== 'overslaan') || myScore(a.id) >= 4
}

// Waar je vandaan komt: het laatst gekozen optreden dat al begon.
function currentStageAct(now) {
  return (
    scheduled()
      .filter((a) => a.day === now.day && pickedAct(a) && a.start_min <= now.minute)
      .sort(byStart)
      .pop() || null
  )
}

function departureFor(next, now) {
  if (!next || !now) return null
  const act = currentStageAct(now)
  // Sta je nog nergens (eerste optreden van de dag), dan telt de plek die je
  // zelf hebt ingesteld: een podium of de camping.
  const origin = originFor({ actStage: act ? act.stage_id : null, here: state.data.me && state.data.me.here })
  const from = origin.place ? { stage_id: origin.place, here: origin.source === 'here' } : null
  const advice = departureAdvice({
    fromStage: origin.place,
    toStage: next.stage_id,
    routes: state.data.routes,
  })
  if (!advice) return null
  // Geen bekende afstand: geen vertrektijd. Een geschat kwartier is verzonnen.
  if (advice.travel == null)
    return { from, travel: null, plan: null, kind: advice.kind, sameStage: false, via: advice.via || [], measures: advice.measures || 0 }
  const plan = leavePlan({ nowMinute: now.minute, startMinute: next.start_min, travel: advice.travel })
  if (!plan) return null
  return {
    from,
    travel: advice.travel,
    plan,
    kind: advice.kind,
    sameStage: advice.kind === 'same-stage',
    via: advice.via || [],
    measures: advice.measures || 0,
  }
}

function nextPicked(now) {
  return (
    scheduled()
      .filter((a) => a.day === now.day && a.start_min > now.minute && pickedAct(a))
      .sort(byStart)[0] || null
  )
}

function departureWalk(dep) {
  if (dep.sameStage) return 'je hoeft niet te lopen'
  // Loopt de som via een tussenplek, dan staat die erbij: je weet dan dat de tijd
  // uit twee metingen komt en waar je langs gaat.
  const via =
    dep.via && dep.via.length
      ? ` via ${dep.via.map((place) => viaPlace(place)).join(' en ')} (${dep.measures} metingen)`
      : ''
  return `${dep.travel} min lopen vanaf ${esc(placeName(dep.from.stage_id))}${esc(via)}`
}

// "Weg om 21:18 — 12 min lopen vanaf Alpha", of "Nu weg" als het zover is.
// Zonder bekende afstand staat er geen tijd maar de reden: liever geen advies
// dan een verzonnen kwartier.
function departureLine(dep) {
  if (!dep) return ''
  if (!dep.plan) {
    const why = noAdviceNote(dep, dep.from ? esc(placeName(dep.from.stage_id)) : '')
    return `<div class="leave-line hint">Geen vertrektijd — ${why}</div>`
  }
  const walk = departureWalk(dep)
  if (dep.plan.late) return `<div class="leave-line late">Nu weg — ${walk}</div>`
  const soon = dep.plan.minutesUntilLeave <= 10 ? 'soon' : ''
  return `<div class="leave-line ${soon}">Weg om ${fmt(Math.max(0, dep.plan.leaveAt))} — ${walk}</div>`
}

function checkNearStart() {
  if (!state.data) return
  const now = nowInfo()
  if (!now) return
  const next = nextPicked(now)
  if (!next) return
  const dep = departureFor(next, now)
  // Pas waarschuwen als je echt moet lopen, niet al een half uur vooraf — en
  // alleen als de looptijd bekend is.
  if (!dep || !dep.plan || !dep.plan.late) return
  let seen = {}
  try {
    seen = JSON.parse(localStorage.getItem(NOTIFIED_KEY) || '{}')
  } catch {
    seen = {}
  }
  if (seen[next.id] === todayISO()) return
  seen[next.id] = todayISO()
  localStorage.setItem(NOTIFIED_KEY, JSON.stringify(seen))
  const walk = departureWalk(dep)
  toast(`Nu weg naar ${next.name} · ${walk}`)
  systemNotification('Tijd om te gaan', `${next.name} begint ${fmt(next.start_min)} · ${walk}`, next.id)
}

function actRow(act, showDay = false, extraClass = '') {
  const mine = myScore(act.id)
  const theirs = partnerScore(act.id)
  const changed = isRecentlyChanged(act.id)
  const meta = [
    showDay && act.day
      ? `<span class="tag daytag" style="--day:${dayColor(act.day)}">${esc(DAYS[act.day - 1].label)}</span>`
      : '',
    act.stage_id ? `<span class="tag stage">${esc(stageName(act.stage_id))}</span>` : '',
    choiceOf(act.id) ? `<span class="tag choice-${esc(choiceOf(act.id))}">${esc(choiceLabel(choiceOf(act.id)))}</span>` : '',
    // In de lijst zegt "bevestigd" niets: wat er staat is bevestigd. Alleen
    // bijzondere statussen (afgelast, gerucht, verwacht) blijven zichtbaar.
    act.status === 'confirmed' && !act.cancelled ? '' : statusTag(act),
    `<span class="tag soort ${normalizeKind(act.kind) === 'onbekend' ? 'soort-onbekend' : ''}">${esc(
      kindLabel(act.kind),
    )}</span>`,
    partnerTippedMe(act.id) ? '<span class="tag tip">💡 getipt</span>' : '',
    act.genre ? `<span>${esc(act.genre)}</span>` : '',
    act.country ? `<span>· ${esc(act.country)}</span>` : '',
  ]
    .filter(Boolean)
    .join('')

  // Geen bronlink onder de rij: bij de bevestigde acts wijst die naar de
  // programmafeed of naar de eigen lowlands.nl-pagina, en dan staat dezelfde
  // regel bij elke rij. Het detailpaneel noemt de bron altijd.
  return `
    <button class="act ${extraClass} ${changed ? 'changed' : ''}" data-act="open" data-id="${esc(act.id)}">
      <div class="act-time">${act.start_min != null ? fmt(act.start_min) : '—'}<small>${act.end_min != null ? fmt(act.end_min) : ''}</small></div>
      <div class="act-body">
        <div class="act-name">${esc(act.name)} ${changed ? '<span class="tag new">gewijzigd</span>' : ''}</div>
        <div class="act-meta">${meta}</div>
        <div class="scores">
          ${scorePill(state.data.me.id, mine, 'Jij')}
          ${state.data.users.length > 1 ? scorePill(partnerId(), theirs, partnerName()) : ''}
          ${compareTag(mine, theirs)}
        </div>
      </div>
    </button>
  `
}

function dayColor(day) {
  return DAY_COLORS[day] || '#64748b'
}

function byStart(a, b) {
  return (a.start_min ?? 0) - (b.start_min ?? 0)
}

function levelOf(score) {
  return LEVELS.find((l) => l.score === Number(score)) || null
}

function levelColor(score) {
  const level = levelOf(score)
  return level ? level.color : UNRATED_COLOR
}

function levelLabel(score) {
  const level = levelOf(score)
  return level ? level.label : 'Nog niet'
}

// Beoordeling als pil: eigen kleur, naam erbij en het label voluit, zodat je in
// de lijst meteen ziet wat jij en Guusje van een artiest vinden.
function scorePill(userId, score, label) {
  const level = levelOf(score)
  const color = level ? level.color : UNRATED_COLOR
  return `<span class="score-pill ${level ? 'rated' : 'unrated'}" style="--c:${color}">
    <span class="score-dot"></span>
    <span class="who">${esc(label)}</span>
    <b>${esc(level ? level.label : 'Nog niet')}</b>
  </span>`
}

// Eén woord over jullie twee samen: alleen als jullie beiden al beoordeeld hebben.
function compareTag(mine, theirs) {
  if (!mine || !theirs) return ''
  if (mine === theirs) return '<span class="tag agree">eens</span>'
  if (mine >= 4 && theirs >= 4) return '<span class="tag agree">beiden 4+</span>'
  return '<span class="tag differ">verschil</span>'
}

function statusTag(act) {
  const status = act.cancelled ? 'cancelled' : act.status
  return `<span class="tag ${esc(status)}">${esc(STATUS_LABEL[status] || status)}</span>`
}

/* ----------------------------- nieuws & geruchten ------------------------- */

function nieuwsView() {
  const items = (state.data.news || []).slice().sort(byNewsDate)
  const alerts = unreadNewsAlerts()
  const counts = {
    alles: items.length,
    nieuws: items.filter((n) => n.kind === 'nieuws').length,
    gerucht: items.filter((n) => n.kind === 'gerucht').length,
    belangrijk: items.filter((n) => n.important).length,
  }
  const filter = state.newsFilter
  const list = filter === 'alles' ? items : items.filter((n) => (filter === 'belangrijk' ? n.important : n.kind === filter))
  const filters = [
    ['alles', 'Alles'],
    ['nieuws', 'Nieuws'],
    ['gerucht', 'Geruchten'],
    ['belangrijk', 'Belangrijk'],
  ]

  return `
    ${switchPromptView()}
    ${alerts.length ? newsAlertView(alerts) : ''}
    <div class="daychips" style="margin-top:12px">
      ${filters
        .map(
          ([id, label]) =>
            `<button class="chip ${filter === id ? 'active' : ''}" data-act="news-filter" data-filter="${id}">${label} <span class="sub">${counts[id]}</span></button>`,
        )
        .join('')}
    </div>

    <div class="news-fresh">
      <span class="hint" style="margin:0">${newsFreshness(items)}</span>
      <button class="chip" style="padding:4px 10px;font-size:12px" data-act="news-refresh">Ververs</button>
      ${newsSourcesLine()}
    </div>

    <div class="card" style="margin-top:12px">
      <b>Nieuws of gerucht?</b>
      <p class="hint" style="margin:6px 0 0">
        <b class="kind-news">Nieuws</b> is echt aangekondigd, met bron en datum.
        <b class="kind-rumor">Gerucht</b> is een aanwijzing die nog niet bevestigd is.
        Nieuws over een ander festival is geen Lowlands-bevestiging — dat staat er dan bij.
      </p>
    </div>

    <div class="section-title">
      <b>${list.length}</b> bericht${list.length === 1 ? '' : 'en'} · nieuwste bovenaan
      <button class="chip" style="margin-left:auto;padding:4px 10px;font-size:12px" data-act="news-form">${state.newsForm ? 'Sluiten' : 'Toevoegen'}</button>
    </div>

    ${state.newsForm ? newsFormView() : ''}
    ${list.length ? list.map(newsCard).join('') : `<div class="empty">Nog geen berichten in deze filter.</div>`}
  `
}

// Hoe vers is het nieuws? Laat de datum van het nieuwste bericht zien, hoe oud
// dat is en wanneer de app het voor het laatst bij de server ophaalde. Zo zie je
// meteen of er niets nieuws is of dat het ophalen niet lukte.
function newsFreshness(items) {
  const newest = items.length ? String(items[0].published_at || items[0].created_at || '').slice(0, 10) : ''
  if (!newest) return 'Nog geen berichten opgehaald.'
  const age = Math.floor((Date.now() - new Date(newest + 'T12:00:00Z').getTime()) / 86400000)
  const fetched = state.newsFetchedAt ? ` · opgehaald ${timeAgo(state.newsFetchedAt)}` : ''
  const ageText = age > 0 ? `, ${age} ${age === 1 ? 'dag' : 'dagen'} oud` : ', van vandaag'
  return `Nieuwste bericht ${esc(newsDate(newest) + ageText)}${fetched}`
}

// De bel: alleen meldingen van de ander, en alleen zolang je ze niet hebt gezien.
function newsAlertView(alerts) {
  const names = [...new Set(alerts.map((a) => userById(a.user_id)))]
  const onlyPlanner = names.length === 1 && names[0] === 'de planner'
  const items = []
  for (const alert of alerts) {
    const item = (state.data.news || []).find((n) => n.id === alert.news_id)
    if (item && !items.some((n) => n.id === item.id)) items.push(item)
  }
  return `<div class="card news-alert" style="margin-top:12px">
    <b>🔔 ${onlyPlanner ? 'De planner waarschuwt je' : `${esc(names.join(' en '))} waarschuwt je`}</b>
    <p class="hint" style="margin:6px 0 10px">${esc(items.map((n) => n.title).join(' · '))}</p>
    <button class="btn pink" data-act="news-seen">Gezien</button>
  </div>`
}

function newsCard(n) {
  const flagger = n.important && n.flagged_by ? userById(n.flagged_by) : ''
  const partner = partnerName()
  const gerucht = n.kind === 'gerucht'
  return `<article class="news ${gerucht ? 'gerucht' : 'nieuws'} ${n.important ? 'important' : ''}">
    <div class="news-head">
      <span class="news-date">${esc(newsDate(n.published_at || n.created_at))}</span>
      ${n.isNew ? '<span class="tag new">NIEUW</span>' : ''}
      <span class="tag ${gerucht ? 'rumor' : 'news'}">${gerucht ? 'GERUCHT' : 'NIEUWS'}</span>
      <span class="kind-note">${gerucht ? 'niet bevestigd' : 'officieel bericht'}</span>
      ${n.important ? '<span class="tag important">BELANGRIJK</span>' : ''}
    </div>
    <h3>${esc(n.title)}</h3>
    ${n.summary ? `<p class="news-summary">${esc(n.summary)}</p>` : ''}
    <div class="news-foot">
      ${
        n.source_url
          ? `<a href="${esc(n.source_url)}" target="_blank" rel="noopener noreferrer">${esc(n.source_label || 'Bron')} ↗</a>`
          : ''
      }
      ${flagger ? `<span class="hint">Gemarkeerd door ${esc(flagger)}</span>` : ''}
      <button class="btn ghost news-flag" data-act="news-flag" data-id="${esc(n.id)}" data-important="${n.important ? 1 : 0}">${
        n.important ? 'Bel eraf' : partner ? `Waarschuw ${esc(partner)}` : 'Markeer belangrijk'
      }</button>
    </div>
  </article>`
}

// De bronregel komt uit de laatste verversing, niet uit een lijstje in de app:
// zo kan hij niet afwijken van de bronnen die echt langsgingen. Een bron die niet
// antwoordde houdt zijn naam en krijgt de reden erachter.
function newsSourcesLine() {
  const info = (state.data && state.data.newsSources) || null
  const sources = (info && info.sources) || []
  if (!sources.length) return ''
  // In de regel alleen wat afwijkt: het aantal bronnen en de namen met een fout.
  // De volledige lijst staat één tik dieper, zodat de gewone regel kort blijft.
  const kop = [
    `Bronnen (${sources.length})`,
    ...sources.filter((source) => source.error).map((source) => `${esc(source.name)}: ${esc(source.error)}`),
    info.at ? '' : 'nog niet ververst',
  ]
    .filter(Boolean)
    .join(' · ')
  return `<details class="news-sources">
      <summary>${kop}</summary>
      <ul class="news-source-list">${sources
        .map(
          (source) =>
            `<li>${esc(source.name)}${
              source.error ? ` <span class="src-error">— ${esc(source.error)}</span>` : ''
            }</li>`,
        )
        .join('')}</ul>
    </details>`
}

function newsFormView() {
  const d = state.newsDraft
  return `<div class="card" style="margin-bottom:10px">
    <span class="label" style="margin-top:0">Titel</span>
    <input class="field" id="news-title" maxlength="120" placeholder="Waar gaat het over?" value="${esc(d.title)}" />
    <span class="label">Nieuws of gerucht</span>
    <div class="badge-row">
      <button class="chip ${state.newsKind === 'nieuws' ? 'active' : ''}" data-act="news-kind" data-kind="nieuws">Nieuws</button>
      <button class="chip ${state.newsKind === 'gerucht' ? 'active' : ''}" data-act="news-kind" data-kind="gerucht">Gerucht</button>
    </div>
    <span class="label">Datum</span>
    <input class="field" id="news-date" type="date" value="${esc(d.date)}" />
    <span class="label">Samenvatting</span>
    <textarea class="field" id="news-summary" style="min-height:84px;font-family:inherit;font-size:15px" placeholder="Wat is er precies bekend, en wat niet?">${esc(
      d.summary,
    )}</textarea>
    <span class="label">Bron (link)</span>
    <input class="field" id="news-source" placeholder="https://…" value="${esc(d.source)}" />
    <label class="check"><input type="checkbox" id="news-alert" ${d.alert ? 'checked' : ''} /> Waarschuw ${esc(
      partnerName() || 'Guusje',
    )} meteen</label>
    <button class="btn" data-act="news-add" style="width:100%;margin-top:12px">Opslaan</button>
  </div>`
}

/* --------------------------------- wensen --------------------------------- */

// De wenslijst per persoon, met wat de app er zelf over weet. Hij zoekt niet het
// hele web af: hij vergelijkt de wens met de line-up, de kandidaten en het nieuws
// dat toch al binnenkomt. Een bevestiging of gerucht verschijnt als balk bovenin.

// De korte genrelijst uit de Worker (dezelfde families als het smaakprofiel).
function tasteGenres() {
  return (state.data && state.data.genres) || []
}

// Een zelf gekozen genre is een sleutel uit die lijst; de bron levert vrije
// tekst. Beide tonen we met dezelfde naam.
function genreLabel(value) {
  const key = String(value || '').trim()
  if (!key) return ''
  const hit = tasteGenres().find((entry) => entry.key === key)
  return hit ? hit.label : key
}

// Wat de app van het genre van deze act weet: de bron gaat voor, anders de
// keuze die jullie zelf maakten.
function actGenreText(act) {
  if (!act) return ''
  return act.genre || genreLabel(act.genre_chosen)
}

function wishItems() {
  return wishGroups(state.data.wishes || [], state.data.users || [])
    .map((group) => ({
      ...group,
      signal: wishSignal(group.name, state.data.acts || [], state.data.news || []),
    }))
    .sort(
      (a, b) =>
        WISH_STATUS_RANK[a.signal.status] - WISH_STATUS_RANK[b.signal.status] || a.name.localeCompare(b.name, 'nl'),
    )
}

// Het sterkste signaal dat er sinds je vorige bezoek bij kwam: een bevestiging
// gaat voor een gerucht. Dit is de balk bovenaan en de systeemmelding, zodat je
// het niet van de korte nieuwsmelding hoeft te hebben.
function wishBreaking() {
  const fresh = wishItems().filter((item) => {
    const { status, act, news } = item.signal
    if (status !== 'bevestigd' && status !== 'gerucht') return false
    return Boolean((news && news.isNew) || (act && isRecentlyChanged(act.id)))
  })
  return fresh.find((item) => item.signal.status === 'bevestigd') || fresh[0] || null
}

// De compacte wensregel: de artiestennaam, het genre erachter en voor je eigen
// wens een kruisje of de genrelijst. De toelichting (bron, dag, status) staat
// niet meer in de lijst; een bevestiging of gerucht komt als balk bovenin.
function wishCompactRow(wish, mine) {
  const signal = wishSignal(wish.name, state.data.acts || [], state.data.news || [])
  const known = actGenreText(signal.act)
  const picked = genreLabel(wish.genre)
  const genre = known || picked
  return `<li class="wish">
    <span class="wish-name">${esc(wish.name)}</span>
    ${genre ? `<span class="wish-genre-text">${esc(genre)}</span>` : mine ? '' : '<span class="wish-genre-text">genre onbekend</span>'}
    ${
      mine && !known
        ? `<select class="field wish-genre-inline" data-act="wish-genre" data-id="${esc(wish.id)}" data-name="${esc(wish.name)}" aria-label="Genre voor ${esc(wish.name)}">
            <option value="">${picked ? 'genre wijzigen…' : 'genre?'}</option>
            ${tasteGenres()
              .map(
                (entry) =>
                  `<option value="${esc(entry.key)}"${wish.genre === entry.key ? ' selected' : ''}>${esc(entry.label)}</option>`,
              )
              .join('')}
          </select>`
        : ''
    }
    ${mine ? `<button class="wish-remove" data-act="wish-remove" data-id="${esc(wish.id)}" aria-label="Wens weghalen">×</button>` : ''}
  </li>`
}

// Bovenaan de naam van wie de wens deed, daaronder die persoon zijn of haar
// wensen. Zo zie je meteen van wie wat is, zonder een extra kolom per regel.
function wishPersonList(group) {
  const me = state.data.me ? state.data.me.id : null
  return `<div class="wish-person">
    <p class="wish-person-name">${esc(group.user.name || 'Onbekend')}</p>
    <ul class="list-plain wish-list compact">${group.wishes
      .map((wish) => wishCompactRow(wish, wish.user_id === me))
      .join('')}</ul>
  </div>`
}

function wishlistView() {
  const withWishes = wishesByUser(state.data.wishes || [], state.data.users || []).filter(
    (group) => group.wishes.length,
  )
  const inNews = wishItems().filter(
    (item) => item.signal.status === 'bevestigd' || item.signal.status === 'gerucht',
  ).length
  return `<div class="card wishes" id="wishes">
    <div class="ticket-top">
      <span class="label" style="margin-top:0">Wensen · wie willen jullie zien</span>
      ${inNews ? `<span class="ticket-badge official">${inNews} in het nieuws</span>` : ''}
    </div>
    ${
      withWishes.length
        ? withWishes.map(wishPersonList).join('')
        : '<p class="hint" style="margin:0">Nog geen wensen. Zet hieronder een artiest die je graag zou zien; de app houdt het nieuws en de geruchten erover in de gaten.</p>'
    }
    <div class="wish-add">
      <input class="field" id="wish-name" maxlength="80" placeholder="Artiest of band" value="${esc(state.wishDraft)}" />
      <button class="btn" data-act="wish-add">Wensen</button>
      <select class="field" id="wish-genre" aria-label="Genre (als de app het niet kent)">
        <option value="">Genre (als je het weet)</option>
        ${tasteGenres()
          .map(
            (entry) =>
              `<option value="${esc(entry.key)}"${state.wishGenre === entry.key ? ' selected' : ''}>${esc(entry.label)}</option>`,
          )
          .join('')}
      </select>
    </div>
    <p class="hint" style="margin:8px 0 0">De app vergelijkt je wens met de line-up, de kandidaten en het nieuws; een gerucht of bevestiging verschijnt bovenaan als melding. Kent de app het genre van de artiest niet, kies het dan bij de wens — dan telt hij mee voor jullie smaak.</p>
  </div>${tasteCard()}`
}

/* -------------------------------- smaak ----------------------------------- */

// Jullie smaak, uit de wensen en beoordelingen, met namen die erbij passen. De
// Worker rekent het uit (src/taste.js); hier staat alleen wat je ziet. Elk
// voorstel komt uit de line-up of de kandidatenlijst, met zijn eigen bron — er
// wordt geen artiest bij verzonnen.
function tasteCard() {
  const taste = (state.data && state.data.taste) || null
  const families = (taste && taste.families) || []
  const suggestions = (state.data && state.data.suggestions) || []
  if (!families.length) {
    // Nog niets om op af te gaan; wel laten zien dat het er is, zodat je weet
    // waar het verschijnt zodra je wensen of beoordelingen er genoeg voor zijn.
    return `<div class="card taste" id="smaak">
      <div class="ticket-top">
        <span class="label" style="margin-top:0">Smaak · hier lijken jullie op</span>
      </div>
      <p class="hint" style="margin:0">Zodra je een paar artiesten beoordeelt of wensen neerzet waarvan de app het genre kent, staat hier jullie smaak — met namen uit de line-up en de kandidaten die erbij passen.</p>
    </div>`
  }
  const top = families.slice(0, 3)
  const examples = [...new Set(top.flatMap((family) => family.examples || []))].slice(0, 4)
  // Wat ieder van jullie het zwaarst weegt; alleen als jullie verschillen.
  const perPerson = (state.data.users || [])
    .map((user) => {
      const best = families
        .filter((family) => (family.people || {})[user.id] > 0)
        .sort((a, b) => (b.people[user.id] || 0) - (a.people[user.id] || 0))[0]
      return best ? `${user.name}: ${best.label}` : ''
    })
    .filter(Boolean)
  return `<div class="card taste" id="smaak">
    <div class="ticket-top">
      <span class="label" style="margin-top:0">Smaak · hier lijken jullie op</span>
    </div>
    <p class="taste-line">${top.map((family) => `${esc(family.label)} <span class="hint">${family.weight}</span>`).join(' · ')}</p>
    ${examples.length ? `<p class="hint" style="margin:0">Vooral door ${esc(examples.join(', '))}.</p>` : ''}
    ${perPerson.length > 1 ? `<p class="hint" style="margin:4px 0 0">${esc(perPerson.join(' · '))}</p>` : ''}
    <p class="label" style="margin:14px 0 6px">Voorstellen · om te beluisteren</p>
    ${
      suggestions.length
        ? `<ul class="list-plain taste-list">${suggestions.map(tasteRow).join('')}</ul>`
        : '<p class="hint" style="margin:0">Geen namen in de app die in deze smaak vallen. Zet een wens neer of kijk op de artiestenlijst.</p>'
    }
  </div>`
}

function tasteRow(item) {
  const current = state.data.edition && item.edition === state.data.edition.active
  const label = current
    ? item.status === 'confirmed'
      ? '<span class="tag confirmed">BEVESTIGD</span>'
      : `<span class="tag ${item.status === 'speculation' ? 'speculation' : 'rumor'}">${item.status === 'speculation' ? 'SPECULATIE' : 'GERUCHT'}</span>`
    : `<span class="tag stage">${esc(item.edition || 'eerder')}</span>`
  const info = artistInfo(item.id)
  const listen = info && info.topTrack && info.topTrack.link ? esc(info.topTrack.link) : ''
  return `<li class="taste-item">
    ${label}
    <span class="wish-name">${esc(item.name)}</span>
    <span class="hint taste-why">${esc(genreLabel(item.genre) || 'genre onbekend')}${
      item.like ? ` · zoals ${esc(item.like)}` : ''
    }${item.family ? ` · ${esc(item.family)}` : ''}</span>
    ${
      current
        ? `<button class="chip" style="padding:4px 10px;font-size:12px" data-act="open" data-id="${esc(item.id)}">Bekijk</button>`
        : ''
    }
    ${listen ? `<a class="wish-search" href="${listen}" target="_blank" rel="noopener noreferrer">Luister ↗</a>` : ''}
    ${
      item.source_url
        ? `<a class="wish-search" href="${esc(item.source_url)}" target="_blank" rel="noopener noreferrer">bron ↗</a>`
        : ''
    }
  </li>`
}

/* ---------------------------- ons programma ------------------------------ */

function onsView() {
  const partner = partnerId()
  const acts = scheduled()
  const chosen = acts.filter((a) => choiceOf(a.id) && choiceOf(a.id) !== 'overslaan')
  const byStatus = { samen: [], eric: [], guusje: [], apart: [], overslaan: [] }
  for (const a of acts) {
    const status = choiceOf(a.id)
    if (status) byStatus[status].push(a)
  }
  const dayChosen = chosen.filter((a) => a.day === state.day).sort(byStart)
  const clashes = findClashes(chosen)
  const walks = walkIssues(chosen)
  // De teller alleen zegt niet waar het misgaat; de dagen erbij wel.
  const walkDays = walkDaySummary(walks)
  const openChoices = acts
    .filter((a) => !choiceOf(a.id) && (myScore(a.id) >= 4 || partnerScore(a.id) >= 4))
    .sort(byStart)

  return `
    <div class="stat-grid" style="margin-top:12px">
      <div class="stat"><b>${byStatus.samen.length}</b><span>Samen</span></div>
      <div class="stat"><b>${clashes.length}</b><span>Overlap</span></div>
      <div class="stat"><b>${walks.length}</b><span>Krappe overstap</span></div>
      <div class="stat"><b>${openChoices.length}</b><span>Nog te beslissen</span></div>
    </div>
    ${walkDays.length ? walkDaysLine(walkDays) : ''}
    ${dayChips()}
    <div class="section-title"><b>${esc(DAYS[state.day - 1].long)}</b> · tijdlijn</div>
    ${dayTimelineView(dayChosen)}
    ${clashes.length ? `<div class="section-title"><b>Conflicten</b> · overlappende keuzes</div>${clashes.map(clashCard).join('')}` : ''}
    <div class="section-title"><b>Nog te beslissen</b> · 4 of hoger bij een van jullie</div>
    ${openChoices.length ? openChoices.slice(0, 15).map((a) => actRow(a)).join('') : '<div class="empty">Alles waar jullie warm voor lopen heeft een keuze.</div>'}
    ${partner ? '' : '<p class="hint">Zodra Guusje meedoet, zie je hier ook zijn of haar beoordelingen en de overlap tussen jullie planning.</p>'}
  `
}

// Ons programma gebruikt dezelfde rij als de artiestenlijst, met de dag erbij en
// de keuze die er al in staat.
function onsRow(act) {
  return actRow(act, true, 'ons')
}

// De dag als tijdlijn: de gekozen optredens op tijd, met tussen elk tweetal het
// loopstuk. De rijen zijn dezelfde als in de lijsten, dus je kunt erop tikken om
// te beoordelen of je keuze te wijzigen.
function dayTimelineView(dayChosen) {
  return dayTimelineHtml({
    acts: dayChosen,
    routes: state.data.routes || [],
    rowOf: onsRow,
    placeName,
  })
}

// Looptijden: alleen als jullie ze zelf hebben ingesteld. Anders zeggen we
// eerlijk dat de overstap onbekend is in plaats van te gokken.
function walkIssues(acts) {
  const out = []
  const byDay = {}
  for (const a of acts) (byDay[a.day] ||= []).push(a)
  for (const list of Object.values(byDay)) {
    const sorted = list.slice().sort(byStart)
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1]
      const next = sorted[i]
      if (!prev.stage_id || !next.stage_id || prev.stage_id === next.stage_id) continue
      const gap = next.start_min - (prev.end_min ?? prev.start_min + 45)
      if (gap < 0) continue
      const minutes = routeMinutes(prev.stage_id, next.stage_id)
      if (minutes == null || gap < minutes)
        out.push({ prev, next, minutes, gap, source: routeSource(prev.stage_id, next.stage_id) })
    }
  }
  return out
}


/* -------------------------------- profiel -------------------------------- */

/* ------------------------------ plattegrond ------------------------------ */

// De afstand vanaf de camping naar een podium, zoals hij nu in de routes staat.
function campingRoute(stageId) {
  const id = ['camping', stageId].sort().join('|')
  return (state.data.routes || []).find((r) => r.id === id) || null
}

// De camping ligt voor elk podium op een andere afstand, en die tien los invullen
// via het algemene formulier is onnodig werk. Deze lijst zet ze onder elkaar en
// bewaart in één keer wat je hebt ingevuld; wat je leeg laat blijft staan.
function campingDistanceView() {
  const stages = (state.data.stages || []).slice().sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
  if (!stages.length) return ''
  const known = stages.filter((s) => campingRoute(s.id)).length
  return `
    <div class="section-title"><b>Camping → podium</b> · ${known}/${stages.length} bekend</div>
    <div class="card">
      <p class="hint" style="margin-top:0">Vul hier hoe ver je vanaf de camping naar elk podium loopt, in meter. Je kunt meerdere podia tegelijk invullen en in één keer bewaren; wat je leeg laat blijft zoals het is. Deze afstand gebruikt het vertrekadvies als je bij <b>Waar sta je</b> op Camping staat.</p>
      <div class="camping-list">
        ${stages
          .map((stage) => {
            const route = campingRoute(stage.id)
            return `<label class="camping-row">
              <span class="camping-name">${esc(stage.name)}</span>
              <input class="field camping-input" type="number" min="10" max="3000" step="10" inputmode="numeric"
                data-camping="${esc(stage.id)}" value="${route ? routeMeters(route) : ''}" placeholder="—"
                aria-label="Afstand camping naar ${esc(stage.name)} in meter" />
              <span class="camping-note">${route ? `${Number(route.minutes)} min · ${routeSourceTag(route)}` : 'nog niet bekend'}</span>
            </label>`
          })
          .join('')}
      </div>
      <div class="filter-row" style="gap:8px;flex-wrap:wrap;margin-top:10px">
        <button class="btn" data-act="camping-save">Alle ingevulde afstanden bewaren</button>
      </div>
    </div>`
}

/* --------------------------- plekken op de kaart -------------------------- */

// De plek waar de afstand vandaan gerekend wordt: het podium waar je staat als
// je dat hebt gekozen, anders Alpha. Je kunt ook een andere plek kiezen.
function defaultSpotRef() {
  const here = (state.data.me && state.data.me.here) || ''
  const stages = (state.data.map && state.data.map.stages) || {}
  return here && stages[here] ? `stage:${here}` : 'stage:alpha'
}

function spotRefPoint() {
  const ref = state.spotRef || defaultSpotRef()
  const map = state.data.map || {}
  if (ref.startsWith('spot:')) {
    const id = ref.slice(5)
    const spot = (state.data.spots || []).find((s) => s.id === id)
    return spot ? { label: spotLabel(spot), point: spot } : null
  }
  const stageId = ref.replace('stage:', '')
  const point = (map.stages || {})[stageId]
  const stage = (state.data.stages || []).find((s) => s.id === stageId)
  return point ? { label: stage ? stage.name : stageId, point } : null
}

// De punten op de kaart zelf. Ze liggen op een percentage van de afbeelding,
// zodat ze meeschalen met elke schermbreedte.
function spotMarkers() {
  const map = state.data.map || {}
  const spots = state.data.spots || []
  if (!map.width || !map.height) return ''
  return spots
    .filter((spot) => Number.isFinite(Number(spot.x)) && Number.isFinite(Number(spot.y)))
    .map((spot) => {
      const left = (Number(spot.x) / map.width) * 100
      const top = (Number(spot.y) / map.height) * 100
      return `<span class="map-spot kind-${esc(spot.kind)}" style="left:${left.toFixed(2)}%;top:${top.toFixed(2)}%" title="${esc(
        spotLabel(spot),
      )}" aria-label="${esc(spotLabel(spot))}">${spotIcon(spot)}</span>`
    })
    .join('')
}

// De plekkenlijst: soort kiezen, op de kaart tikken, en per plek de afstand tot
// het punt waar je staat (of een ander punt dat je kiest).
function spotSection() {
  const map = state.data.map || {}
  const spots = (state.data.spots || []).slice()
  const mpp = Number(map.metersPerPixel) || 0
  const ref = spotRefPoint()
  const chosen = state.spotRef || defaultSpotRef()
  const withDistance = spots
    .map((spot) => ({ spot, meters: ref ? metersOnMap(spot, ref.point, mpp) : null }))
    .sort((a, b) => (a.meters == null ? Infinity : a.meters) - (b.meters == null ? Infinity : b.meters))
  const stages = (state.data.stages || [])
    .filter((stage) => (map.stages || {})[stage.id])
    .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))

  const rows = withDistance
    .map(({ spot, meters }) => {
      const kind = spotKind(spot.kind)
      const distance = meters == null ? 'afstand onbekend' : `${meters} m · ${walkMinutesFor(meters)} min`
      const remove =
        state.spotConfirm === spot.id
          ? `<button class="chip danger" data-act="spot-remove" data-id="${esc(spot.id)}">Weg</button> <button class="chip" data-act="spot-remove-cancel">Nee</button>`
          : `<button class="chip" data-act="spot-ask" data-id="${esc(spot.id)}" aria-label="Plek verwijderen">✕</button>`
      return `<li>
        <span>${esc(spotIcon(spot))} <b>${esc(spotLabel(spot))}</b> <span class="hint">${esc(
          kind ? kind.label : 'plek',
        )}${spot.pending ? ' · wachtrij' : ''}</span></span>
        <b>${esc(distance)}</b>${remove}
      </li>`
    })
    .join('')

  return `
    <div class="section-title"><b>Plekken</b> · wc, ehbo, eten, kraam, afspraak</div>
    <div class="card">
      <p class="hint" style="margin-top:0">Kies het soort, tik op <b>Plaats op de kaart</b> en tik daarna op de plattegrond. De plek komt te staan waar je tikt, en de afstand rekent met dezelfde schaal en dezelfde 3 km/u als de podia.</p>
      <div class="daychips" style="margin-top:8px">
        ${SPOT_KINDS.map(
          (kind) =>
            `<button class="chip ${state.spotKind === kind.id ? 'active' : ''}" data-act="spot-kind" data-kind="${kind.id}">${kind.icon} ${kind.label}</button>`,
        ).join('')}
      </div>
      <div class="spot-form">
        <input class="field" id="spot-name" maxlength="40" placeholder="Naam (optioneel)" value="${esc(
          state.spotName,
        )}" />
        <button class="btn ${state.spotMode ? 'pink' : ''}" data-act="spot-place">${
          state.spotMode ? 'Tik nu op de kaart' : 'Plaats op de kaart'
        }</button>
        ${state.spotMode ? '<button class="btn ghost" data-act="spot-cancel">Annuleer</button>' : ''}
      </div>
      ${
        state.spotMode
          ? '<p class="hint" style="margin:6px 0 0">Tik op de plattegrond hierboven; daar komt de plek te staan.</p>'
          : ''
      }
      ${
        spots.length
          ? `<div class="spot-ref">
              <label class="hint" for="spot-ref">Afstand vanaf</label>
              <select class="field" id="spot-ref">
                <optgroup label="Jouw plek">
                  ${stages
                    .map(
                      (stage) =>
                        `<option value="stage:${esc(stage.id)}"${chosen === `stage:${stage.id}` ? ' selected' : ''}>${esc(
                          stage.name,
                        )}</option>`,
                    )
                    .join('')}
                </optgroup>
                <optgroup label="Plekken">
                  ${spots
                    .map(
                      (spot) =>
                        `<option value="spot:${esc(spot.id)}"${chosen === `spot:${spot.id}` ? ' selected' : ''}>${esc(
                          spotLabel(spot),
                        )}</option>`,
                    )
                    .join('')}
                </optgroup>
              </select>
            </div>
            <ul class="list-plain route-list spot-list">${rows}</ul>
            <p class="hint" style="margin:6px 0 0">Afstand vanaf ${esc(ref ? ref.label : 'je plek')} · hemelsbreed op de kaart × ${mpp.toFixed(
              2,
            )} m per pixel, dezelfde rekenregel als de podia. Herijk je de kaart, dan schuift deze afstand mee.</p>`
          : '<p class="hint" style="margin:8px 0 0">Nog geen plekken op de kaart.</p>'
      }
    </div>`
}

// De tik omzetten naar kaartpixels (de kaart is 2560 × 2560) en bewaren. Zonder
// bereik gaat de plek de wachtrij in en staat ze meteen op de kaart.
async function saveSpot(point) {
  const kind = state.spotKind || 'wc'
  const name = String(state.spotName || '').trim().slice(0, 40)
  const id = `spot-${crypto.randomUUID()}`
  const payload = { id, kind, name, x: Math.round(point.x), y: Math.round(point.y) }
  state.spotMode = false
  state.spotName = ''

  const res = withoutNetwork() ? { error: 'Geen verbinding' } : await post('/api/spots', payload)
  if (res && res.error) {
    if (!shouldRetry(res)) {
      render({ keepScroll: true })
      return toast(res.error)
    }
    enqueue(spotAddOp(payload))
    return toast('Geen bereik — de plek staat in de wachtrij en op de kaart')
  }
  await fetchState(true)
  render({ keepScroll: true })
  return toast(`${spotLabel({ kind, name })} geplaatst`)
}

function plattegrondView() {
  const stages = (state.data.stages || []).slice().sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
  const routes = (state.data.routes || []).slice().sort((a, b) => a.minutes - b.minutes)
  return `
    <div class="section-title"><b>Plattegrond 2026</b> · oefenstand</div>
    <div class="card" style="margin-top:8px">
      <div class="map-wrap">
        <a class="map-figure" href="https://lowlands.nl/media/images/LL26_Plattegrond.original.jpg" target="_blank" rel="noopener noreferrer">
          <img class="map-img" src="/plattegrond-2026.jpg" alt="Plattegrond van Lowlands 2026 met de podia, campings en voorzieningen" loading="lazy" data-act="map-tap" />
        </a>
        ${spotMarkers()}
      </div>
      <p class="hint" style="margin:8px 0 0">De officiële plattegrond van Lowlands 2026, overgenomen van <a href="https://lowlands.nl/plattegrond/" target="_blank" rel="noopener noreferrer">lowlands.nl/plattegrond</a> (geraadpleegd 6 november 2026). Tik op de kaart voor het volledige formaat. <b>Voor 2027 is er nog geen plattegrond</b> — de indeling hier geldt voor 2026 en kan volgend jaar anders zijn.</p>
    </div>

    ${spotSection()}

    <div class="section-title"><b>${stages.length}</b> podia · 2026 als referentie</div>
    <div class="card">
      <div class="stage-list">
        ${stages.map((s) => `<span class="tag stage">${esc(s.name)}</span>`).join('')}
      </div>
    </div>

        <div class="section-title"><b>Loopklok</b> · onderweg meten</div>
    <div class="card" id="loopklok">
      <p class="hint" style="margin-top:0">Op het terrein meet je de overstap zelf: tik bij het podium waar je weggaat op <b>Start lopen</b>, en bij aankomst op <b>Aankomst</b>. Die tijd komt als eigen meting in de berekening — het vertrekadvies en de waarschuwingen bij te krappe overstappen gebruiken hem daarna in plaats van de kaart.</p>
      ${walkClockView()}
      ${gpxImportView()}
    </div>

    ${campingDistanceView()}

    <div class="section-title"><b>Afstanden</b> · zelf instellen</div>
    <div class="card">
      <p class="hint" style="margin-top:0">Zet hier hoe ver je tussen twee podia loopt, in meter. De app rekent met een gemiddelde wandelsnelheid van 3 km/u — ongeveer 50 meter per minuut — en waarschuwt in Ons programma als een overstap te krap is. Zonder ingevulde afstand zegt hij eerlijk dat de looptijd onbekend is. De afstanden hieronder zijn al berekend uit de plattegrond van 2026 (ijkpunt: Heineken–Alpha, 602 meter); vul je er zelf een in, dan telt jouw waarde. Achter elke afstand staat waar hij vandaan komt: <b>kaart</b> is berekend uit de plattegrond, <b>zelf gemeten</b> is door jullie ingevuld.</p>
      <div class="route-form">
        <select class="field" id="route-from">
          <option value="">Van…</option>
          ${stages.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}
          <option value="camping">Camping</option>
        </select>
        <select class="field" id="route-to">
          <option value="">Naar…</option>
          ${stages.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}
          <option value="camping">Camping</option>
        </select>
        <input class="field" id="route-meters" type="number" min="10" max="3000" step="10" inputmode="numeric" placeholder="afstand in meter" />
        <button class="btn" data-act="route-save">Bewaren</button>
      </div>
      <p class="hint" id="route-walk" style="margin:8px 0 0">Vul de afstand in meter in; de app rekent met 3 km/u, dus ongeveer 50 meter per minuut.</p>
      ${
        routes.length
          ? `<ul class="list-plain route-list">${routes
              .map(
                (r) =>
                  `<li class="route-row"><div class="route-line"><span>${esc(placeName(r.from_stage))} ↔ ${esc(placeName(r.to_stage))}</span><b>${routeMeters(r)} m · ${Number(r.minutes)} min</b> ${routeSourceTag(r)}</div>${routeMeasuresHtml(r)}</li>`,
              )
              .join('')}</ul>`
          : '<p class="hint">Nog geen afstanden ingevuld.</p>'
      }
    </div>

    <div class="section-title"><b>Klopt de kaart?</b> · controle</div>
    <div class="card">
      <p class="hint" style="margin-top:0">Vergelijkt de afstanden die jullie zelf hebben ingevuld met de berekende afstanden uit de plattegrond van 2026. Een groot verschil betekent dat de kaart daar niet klopt — of dat de gelopen route een omweg was.</p>
      <div class="filter-row" style="gap:8px;flex-wrap:wrap">
        <button class="btn ghost" data-act="route-check">Controleer de kaart</button>
        <button class="btn ghost" data-act="route-calibrate">Herijk met mijn afstanden</button>
      </div>
      ${calibrationHistoryView()}
      ${routeCheckView()}
      ${routePositionView()}
      ${routeScaleView()}
    </div>
  `
}

// Wat er het laatst is herijkt, uit de database: blijft staan als je de app
// opnieuw opent, anders dan de uitleg van je laatste tik.
function calibrationHistoryView() {
  const history = state.data && state.data.mapCalibration
  if (!history) return ''
  const parts = []
  if (history.scale) {
    parts.push(
      `schaal × ${Number(history.scale.value).toFixed(3)} met ${history.scale.used} ${
        Number(history.scale.used) === 1 ? 'meting' : 'metingen'
      } (${calibrationWhen(history.scale.at)})`,
    )
  }
  for (const [stage, entry] of Object.entries(history.positions || {})) {
    parts.push(
      `${esc(stageName(stage))} ${entry.movedMeters} m verschoven met ${entry.used} ${
        Number(entry.used) === 1 ? 'meting' : 'metingen'
      } (${calibrationWhen(entry.at)})`,
    )
  }
  if (!parts.length) {
    return '<p class="hint">De kaart is nog niet herijkt met eigen metingen.</p>'
  }
  return `<p class="hint">Laatst herijkt: ${parts.join(' · ')}.</p>`
}

function calibrationWhen(value) {
  const date = new Date(String(value || ''))
  if (Number.isNaN(date.getTime())) return 'onbekend'
  const days = Math.floor((Date.now() - date.getTime()) / 86400000)
  if (days <= 0) return 'vandaag'
  if (days === 1) return 'gisteren'
  if (days < 7) return `${days} dagen geleden`
  return newsDate(String(value).slice(0, 10))
}

function routeCheckView() {
  const rows = state.routeCheck
  if (!rows) return ''
  if (!rows.length) return '<p class="hint">Nog niets te vergelijken: vul eerst zelf een afstand in.</p>'
  const big = rows.filter((r) => Math.abs(r.pct) >= BIG_DEVIATION)
  const target = worstStage(rows)
  return `<p class="hint">${rows.length} ${rows.length === 1 ? 'overstap' : 'overstappen'} vergeleken · ${
    big.length ? `${big.length} met een groot verschil` : 'alles binnen 25%'
  }</p>
    <ul class="list-plain route-list">${rows
      .map(
        (r) =>
          `<li><span>${esc(stageName(r.from))} ↔ ${esc(stageName(r.to))}</span><b>jij ${r.userMeters} m · kaart ${r.mapMeters} m (${r.pct > 0 ? '+' : ''}${r.pct}%)</b>${
            Math.abs(r.pct) >= BIG_DEVIATION ? ' <span class="tag">groot verschil</span>' : ''
          }</li>`,
      )
      .join('')}</ul>${
      target
        ? `<p class="hint">${target.count} eigen metingen vanaf ${esc(
            stageName(target.stage),
          )} zeggen allemaal hetzelfde: het is ${target.direction > 0 ? 'verder' : 'korter'} dan de kaart tekent. Dan staat dat podium waarschijnlijk op de verkeerde plek; het verschuiven daarvan helpt meer dan de schaal.</p>
          <button class="btn ghost" style="width:100%;margin-top:6px" data-act="route-position" data-stage="${esc(
            target.stage,
          )}">Herijk de positie van ${esc(stageName(target.stage))}</button>`
        : ''
    }`
}

function routePositionView() {
  const result = state.positionResult
  if (!result) return ''
  const excluded = result.excluded || []
  const name = stageName(result.stage)
  const lead =
    result.changed === false
      ? `${esc(name)} stond al op de juiste plek: met deze metingen schuift er niets.`
      : `Positie van ${esc(name)} herijkt: ${result.movedMeters} m verschoven op de kaart · gemiddelde afwijking ${result.meanAbsBefore}% → <b>${result.meanAbsAfter}%</b>, grootste ${result.maxAbsBefore}% → ${result.maxAbsAfter}%. ${result.updated} kaartafstanden van en naar ${esc(
          name,
        )} opnieuw doorgerekend; de andere podia en je eigen meters bleven staan.`
  return `<p class="hint">${lead}</p>
    ${
      excluded.length
        ? `<p class="hint">Buiten beschouwing gelaten: ${excluded
            .map((e) => `${esc(stageName(e.from))} ↔ ${esc(stageName(e.to))} (jij ${e.userMeters} m, kaart ${e.mapMeters} m)`)
            .join('; ')}. Zo'n uitschieter zou het podium de verkeerde kant op duwen.</p>`
        : ''
    }
    <ul class="list-plain route-list">${result.pairs
      .map(
        (p) =>
          `<li><span>${esc(stageName(p.from))} ↔ ${esc(stageName(p.to))}</span><b>jij ${p.userMeters} m · kaart ${p.mapBefore} → ${p.mapAfter} m (${p.pctAfter > 0 ? '+' : ''}${p.pctAfter}%)</b></li>`,
      )
      .join('')}</ul>`
}

function routeScaleView() {
  const result = state.scaleResult
  if (!result) return ''
  const excluded = result.excluded || []
  const count = result.used == null ? result.pairs.length : result.used
  const lead =
    result.changed === false
      ? `De kaart was al herijkt met deze metingen: schaal × ${result.scale.toFixed(3)}, er is niets veranderd.`
      : `Schaal herijkt met ${count} eigen ${count === 1 ? 'meting' : 'metingen'} · kaart × ${Number(result.before || 1).toFixed(
          3,
        )} → <b>× ${result.scale.toFixed(3)}</b> · gemiddelde afwijking ${result.meanAbsBefore}% → <b>${result.meanAbsAfter}%</b>, grootste ${result.maxAbsBefore}% → ${result.maxAbsAfter}%. ${result.updated} kaartafstanden opnieuw doorgerekend; zelf gemeten afstanden bleven staan.`
  return `<p class="hint">${lead}</p>
    ${
      excluded.length
        ? `<p class="hint">Buiten beschouwing gelaten: ${excluded
            .map(
              (e) =>
                `${esc(stageName(e.from))} ↔ ${esc(stageName(e.to))} (jij ${e.userMeters} m, kaart ${e.mapMeters} m)`,
            )
            .join('; ')}. Zo'n uitschieter zou de hele kaart scheeftrekken.</p>`
        : ''
    }
    <ul class="list-plain route-list">${result.pairs
      .map(
        (p) =>
          `<li><span>${esc(stageName(p.from))} ↔ ${esc(stageName(p.to))}</span><b>jij ${p.userMeters} m · kaart ${p.mapAfter} m (${p.pctAfter > 0 ? '+' : ''}${p.pctAfter}%, was ${p.pctBefore > 0 ? '+' : ''}${p.pctBefore}%)</b></li>`,
      )
      .join('')}</ul>`
}

function instellingenView() {
  const changes = state.data.changes || []
  const unread = changes.filter((c) => c.isNew)
  const partner = partnerName()

  return `
    ${switchPromptView()}
    <div class="card" style="margin-top:12px">
      <b>${esc(state.data.me.name)}</b>
      <p class="hint">${partner ? 'Samen met ' + esc(partner) + ' in dezelfde omgeving.' : 'Deel de huiscode met Guusje zodra die inlogt.'}</p>
      <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
        <button class="btn ghost" data-act="rename">Naam wijzigen</button>
      </div>
    </div>

    <div class="section-title"><b>Op je telefoon</b> · samen delen</div>
    <div class="card">
      <p class="hint" style="margin-top:0">Jullie zitten in dezelfde omgeving: wat jij beoordeelt ziet ${esc(
        partner || 'de ander',
      )} meteen, en andersom. Nodig de ander uit met de link hieronder — de huiscode zit er dan al in.</p>
      <p style="margin:0 0 10px">Huiscode: <b>${esc(state.data.joinCode || '')}</b></p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn" data-act="share-app">Deel de app</button>
        <button class="btn ghost" data-act="copy-invite">Kopieer link</button>
      </div>
      <p class="hint">Op je beginscherm zetten: op de <b>iPhone</b> in Safari via Deel → Zet op beginscherm; op <b>Android</b> in Chrome via het menu ⋮ → App installeren. Daarna opent hij zonder adresbalk.</p>
    </div>

    <div class="section-title"><b>Back-up</b> · export</div>
    <div class="card">
      <p class="hint" style="margin-top:0">Download al jullie beoordelingen, notities, keuzes, looptijden en het volledige schema als één JSON-bestand. Bewaar het veilig — dit is de terugvaloptie.</p>
      <a class="btn ghost" href="/api/export" download="lowlands-planner-backup.json">Download back-up</a>
    </div>

    <div class="section-title"><b>Meldingen</b> · tips en volgende optreden</div>
    <div class="card">
      <p class="hint" style="margin-top:0">Krijg een melding als Guusje je tipt, en wanneer je weg moet naar je volgende gekozen optreden: de app rekent met de loopafstand van het podium waar je nu staat naar dat podium (3 km/u, dus 50 meter per minuut). Je hoort het op het moment dat je moet vertrekken, niet een half uur vooraf. Tik je op de melding, dan opent de app bij die artiest. De app moet daarvoor open staan of op de achtergrond draaien; zonder toestemming zie je alleen de waarschuwing in de app zelf.</p>
      <button class="btn ghost" data-act="notify">Meldingen aanzetten</button>
    </div>

    <div class="section-title"><b>Wijzigingen</b> in de programmering ${unread.length ? `· ${unread.length} nieuw` : ''}</div>
    ${
      changes.length
        ? `<div class="card">
            ${unread.length ? `<button class="btn pink" data-act="seen" style="width:100%;margin-bottom:10px">Markeer ${unread.length} als gelezen</button>` : ''}
            <ul class="list-plain">
              ${changes
                .slice(0, 25)
                .map(
                  (c) =>
                    `<li><span class="who-badge" style="background:${c.isNew ? 'rgba(255,61,139,.25)' : 'rgba(255,255,255,.08)'}">${
                      c.isNew ? 'nieuw' : 'gelezen'
                    }</span><span>${esc(c.detail)}<br /><span class="hint">${esc(shortDate(c.created_at))}</span></span></li>`,
                )
                .join('')}
            </ul>
          </div>`
        : `<div class="empty">Nog geen wijzigingen. Zodra de organisatie iets verzet of afzegt en jullie importeren de nieuwe programmering, verschijnt hier een waarschuwing.</div>`
    }

    <div class="section-title"><b>Editie</b> · ${esc(state.data.festival.name)}</div>
    <div class="card">
      <p class="hint" style="margin-top:0">Oefenen op 2026 of de echte planning van 2027. Beoordelingen blijven per act bewaard.</p>
      <div class="badge-row">
        ${((state.data.edition && state.data.edition.options) || [])
          .map(
            (o) =>
              `<button class="chip ${state.data.edition.active === o.id ? 'active' : ''}" data-act="switch-edition" data-edition="${esc(
                o.id,
              )}">${esc(o.name)} <span class="sub">${o.confirmed} bevestigd · ${o.rumors} gerucht${
                Number(o.rumors) === 1 ? '' : 'en'
              }</span></button>`,
          )
          .join('')}
      </div>
    </div>

    <div class="section-title"><b>Programma bijwerken</b> · import</div>
    <div class="card">
      <p class="hint" style="margin-top:0">Plak de nieuwe programmering als CSV of JSON. De app vergelijkt met wat er al in staat en waarschuwt bij verschillen. Een bestaande act herkent hij aan de naam.</p>
      <span class="label">Soort import</span>
      <div class="badge-row" style="margin-bottom:8px">
        <button class="chip ${state.importMode === 'merge' ? 'active' : ''}" data-act="import-mode" data-mode="merge">Aanvullen</button>
        <button class="chip ${state.importMode === 'replace' ? 'active' : ''}" data-act="import-mode" data-mode="replace">Vervangen</button>
      </div>
      <p class="hint" style="margin-top:0">Aanvullen laat alles staan wat niet in de import staat — gebruik dit bij de eerste namen en losse wijzigingen. Vervangen is het volledige schema: wat ontbreekt wordt afgelast.</p>
      <span class="label">Importeer in</span>
      <div class="badge-row" style="margin-bottom:8px">
        ${((state.data.edition && state.data.edition.options) || [])
          .map(
            (o) =>
              `<button class="chip ${state.importEdition === o.id ? 'active' : ''}" data-act="import-edition" data-edition="${esc(
                o.id,
              )}">${esc(o.name)}</button>`,
          )
          .join('')}
      </div>
      <textarea class="field" id="program-input" placeholder="naam,dag,start,eind,podium,status&#10;Voorbeeld Act,1,21:00,22:00,Alpha,bevestigd"></textarea>
      <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
        <button class="btn ghost" data-act="preview">Controleer</button>
        <button class="btn" data-act="apply" ${state.busy ? 'disabled' : ''}>Toepassen</button>
      </div>
      <p class="hint">Dag: 1 = ${esc((DAYS[0] || {}).label || 'vr')}, 2 = ${esc((DAYS[1] || {}).label || 'za')}, 3 = ${esc(
        (DAYS[2] || {}).label || 'zo',
      )}. Status: bevestigd, gerucht of speculatie. Alleen jij en Guusje kunnen dit doen. Een bevestigde act in 2027 zet de vraag klaar of 2026 afgesloten kan worden.</p>
      ${state.preview ? previewView(state.preview) : ''}
    </div>

    <div class="section-title"><b>Op je telefoon</b></div>
    <div class="card">
      <p class="hint" style="margin-top:0"><b>iPhone:</b> open de site in Safari → deelknop → “Zet op beginscherm”.<br /><b>Android:</b> Chrome → menu ⋮ → “App installeren”. Daarna opent de planner als een app en werkt de planning ook bij slecht bereik.</p>
    </div>

    <form method="post" action="/auth/freebuff/signout" style="margin:18px 0 6px">
      <button class="btn ghost" type="submit" style="width:100%">Uitloggen</button>
    </form>
    <p class="hint" style="text-align:center">${esc(state.data.festival.name)} · ${esc(dateRange(state.data.festival))} · ${esc(
      state.data.festival.location,
    )}</p>
  `
}

function previewView(preview) {
  const { counts, preview: p, errors } = preview
  const nothing = !counts.added && !counts.changed && !counts.removed
  return `<div style="margin-top:12px;border-top:1px solid var(--line);padding-top:10px">
    ${
      nothing
        ? `<p class="hint" style="margin:0">Geen verschillen met de huidige programmering.</p>`
        : `<p class="hint" style="margin:0 0 6px"><b>${counts.added}</b> nieuw · <b>${counts.changed}</b> gewijzigd · <b>${counts.removed}</b> verwijderd</p>
           <ul class="list-plain">
             ${p.added.map((a) => `<li><span class="who-badge">nieuw</span><span>${esc(a.name)}</span></li>`).join('')}
             ${p.changed.map((c) => `<li><span class="who-badge">wijziging</span><span>${esc(c.detail)}</span></li>`).join('')}
             ${p.removed.map((r) => `<li><span class="who-badge">weg</span><span>${esc(r.name)}</span></li>`).join('')}
           </ul>`
    }
    ${
      errors && errors.length
        ? `<p class="hint" style="color:#fca5a5">${errors.length} regel(s) overgeslagen: ${esc(errors.slice(0, 3).map((e) => e.message).join('; '))}</p>`
        : ''
    }
  </div>`
}

/* --------------------------------- sheet --------------------------------- */

function sheetView(actId) {
  const act = (state.data.acts || []).find((a) => a.id === actId)
  if (!act) return ''
  const mine = myScore(act.id)
  const theirs = partnerScore(act.id)
  const partner = partnerName()
  const choice = choiceOf(act.id)
  const draft = state.noteDraft && state.noteDraft.actId === act.id ? state.noteDraft.text : myNote(act.id)
  const changedAt = ratingUpdatedAt(state.data.me.id, act.id)

  return `<div class="sheet-backdrop" data-act="close-sheet">
    <div class="sheet" data-stop="1">
      <div class="sheet-head">
        <div>
          <h2>${esc(act.name)}</h2>
          <div class="badge-row">
            ${statusTag(act)}
            ${act.stage_id ? `<span class="tag stage">${esc(stageName(act.stage_id))}</span>` : ''}
            ${act.day ? `<span class="tag daytag" style="--day:${dayColor(act.day)}">${esc(DAYS[act.day - 1].long)}</span>` : ''}
            ${act.start_min != null ? `<span class="tag stage">${fmt(act.start_min)}–${fmt(act.end_min)}</span>` : ''}
          </div>
        </div>
        <button class="close" data-act="close-sheet">✕</button>
      </div>
      ${actGenreText(act) || act.country ? `<p class="hint">${esc([actGenreText(act), act.country].filter(Boolean).join(' · '))}</p>` : ''}
      ${act.cancelled ? `<p class="hint" style="color:#fca5a5">Deze act is afgelast of uit het schema gehaald.</p>` : ''}

      ${
        act.genre
          ? ''
          : `<span class="label">Muzieksoort</span>
      <div class="choice-row">
        ${tasteGenres()
          .map(
            (entry) =>
              `<button class="chip ${act.genre_chosen === entry.key ? 'active' : ''}" data-act="act-genre" data-id="${esc(
                act.id,
              )}" data-genre="${esc(entry.key)}">${esc(entry.label)}</button>`,
          )
          .join('')}
        ${act.genre_chosen ? `<button class="chip" data-act="act-genre" data-id="${esc(act.id)}" data-genre="">Wissen</button>` : ''}
      </div>
      <p class="hint">${
        act.genre_chosen
          ? 'Jullie kozen dit genre; het telt mee voor het smaakprofiel.'
          : 'De app kent het genre van deze artiest niet. Kies er een, dan telt je beoordeling mee voor jullie smaak.'
      }</p>`
      }

      ${sheetSourceView(act)}

      ${artistLinksView(act)}

      <span class="label">Soort optreden</span>
      <div class="choice-row">
        ${ACT_KINDS.map(
          ([value, label]) =>
            `<button class="chip ${normalizeKind(act.kind) === value ? 'active' : ''}" data-act="act-kind" data-id="${esc(act.id)}" data-kind="${value}">${esc(label)}</button>`,
        ).join('')}
      </div>
      <p class="hint">Geldt voor jullie beiden.${
        normalizeKind(act.kind) === 'onbekend' ? ' Het soort is nog niet bepaald — kies hierboven wat het is.' : ''
      }${actGenreText(act) ? ` Muzieksoort: ${esc(actGenreText(act))}.` : ''}</p>

      <span class="label">Jouw beoordeling</span>
      <div class="rate-row">
        ${LEVELS.map(
          (l) => `<button class="rate-btn ${mine === l.score ? 'active' : ''}" data-act="rate" data-id="${esc(act.id)}" data-score="${l.score}" style="${
            mine === l.score ? `background:${l.color}` : ''
          }"><span class="bar" style="background:${l.color}"></span>${esc(l.label)}</button>`,
        ).join('')}
      </div>
      <div class="rate-reset">
        <button class="chip ${mine === 0 ? 'active' : ''}" data-act="rate" data-id="${esc(act.id)}" data-score="0">Nog niet</button>
        <span class="hint">${changedAt ? `Laatst gewijzigd ${esc(shortDate(changedAt))}` : 'Nog niet beoordeeld'}</span>
      </div>

      <span class="label">Jouw notitie</span>
      <textarea class="field notitie" id="note-input" maxlength="280" placeholder="Bijv. vorige keer sterk live, of juist te druk">${esc(draft)}</textarea>
      <button class="btn ghost" style="margin-top:8px;width:100%" data-act="note-save" data-id="${esc(act.id)}">Notitie bewaren</button>

      ${partner ? comparisonView(act, mine, theirs, partner) : ''}

      <span class="label">Met wie ga je?</span>
      <div class="choice-row">
        ${[
          ['samen', 'Samen'],
          ['eric', 'Eric alleen'],
          ['guusje', 'Guusje alleen'],
          ['apart', 'Apart / nog te bepalen'],
          ['overslaan', 'Overslaan'],
        ]
          .map(
            ([value, label]) =>
              `<button class="chip ${choice === value ? 'active' : ''}" data-act="choice" data-id="${esc(act.id)}" data-status="${value}">${esc(label)}</button>`,
          )
          .join('')}
      </div>
      ${choice ? `<button class="chip" style="margin-top:8px" data-act="choice" data-id="${esc(act.id)}" data-status="">Keuze wissen</button>` : ''}
      <p class="hint">Deze keuze geldt voor jullie beiden: allebei zien hem meteen in het blokkenschema en in Ons programma.</p>

      ${partner ? tipView(act) : ''}
    </div>
  </div>`
}

// Beoordelingen naast elkaar, met notitie en moment van wijzigen.
function comparisonView(act, mine, theirs, partner) {
  const both = mine && theirs
  const verdict = !both ? 'Nog niet compleet' : mine === theirs ? 'Jullie zitten op één lijn' : 'Verschil van mening'
  return `
    <div class="cmp">
      <div class="cmp-col">
        <span class="tag">${esc(state.data.me.name)}</span>
        <b style="color:${levelColor(mine)}">${esc(levelLabel(mine))}</b>
        <p class="hint">${myNote(act.id) ? esc(myNote(act.id)) : 'Geen notitie'}</p>
        <span class="hint">${ratingUpdatedAt(state.data.me.id, act.id) ? esc(shortDate(ratingUpdatedAt(state.data.me.id, act.id))) : ''}</span>
      </div>
      <div class="cmp-col">
        <span class="tag">${esc(partner)}</span>
        <b style="color:${levelColor(theirs)}">${esc(levelLabel(theirs))}</b>
        <p class="hint">${partnerNote(act.id) ? esc(partnerNote(act.id)) : 'Geen notitie'}</p>
        <span class="hint">${partnerId() && ratingUpdatedAt(partnerId(), act.id) ? esc(shortDate(ratingUpdatedAt(partnerId(), act.id))) : ''}</span>
      </div>
    </div>
    <p class="cmp-verdict ${both ? (mine === theirs ? 'ok' : 'diff') : ''}">${verdict}</p>`
}

// Artiestinformatie komt uit /artist-info.json (zie scripts/build-artist-info.mjs):
// een beschrijving uit Wikipedia, één YouTube-video en één Spotify-nummer. Die twee
// spelen binnen het scherm zelf; de knoppen eronder openen de externe pagina's.
async function fetchArtistInfo() {
  if (state.artistInfo || state.artistInfoLoading) return
  state.artistInfoLoading = true
  try {
    const res = await fetch('/artist-info.json', { headers: { accept: 'application/json' } })
    if (res.ok) {
      const data = await res.json()
      state.artistInfo = data && data.acts ? data.acts : {}
      if (state.sheetActId) render()
    }
  } catch {}
  state.artistInfoLoading = false
}

function artistInfo(actId) {
  return (state.artistInfo && state.artistInfo[actId]) || null
}

function artistLinksView(act) {
  const info = artistInfo(act.id)
  const yt = info && info.youtube
  const sp = info && info.spotify
  const search = encodeURIComponent(act.name)
  const ytHref = yt
    ? `https://www.youtube.com/watch?v=${encodeURIComponent(yt.id)}`
    : `https://www.youtube.com/results?search_query=${encodeURIComponent(act.name + ' live')}`
  const spHref = sp ? `https://open.spotify.com/track/${encodeURIComponent(sp.id)}` : `https://open.spotify.com/search/${search}`
  const extraHref = info && info.bioUrl ? info.bioUrl : `https://www.google.com/search?q=${encodeURIComponent(act.name + ' Lowlands')}`

  return `<div class="artist-block">
    <span class="label" style="margin-top:0">Over deze artiest</span>
    ${
      info && info.bio
        ? `<p class="bio">${esc(info.bio)}</p>`
        : `<p class="hint">${
            state.artistInfo ? 'Geen beschrijving gevonden in de bronnen voor deze artiest.' : 'Informatie wordt geladen…'
          }</p>`
    }
    ${info && info.bioSource ? `<p class="hint">Bron: ${esc(info.bioSource)}${info.topTrack ? ` · bekendste nummer: ${esc(info.topTrack.title)}` : ''}</p>` : ''}

    ${yt ? `<span class="label">Kijk</span>
      <div class="embed"><iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(yt.id)}" title="${esc(yt.title)} — ${esc(act.name)}" loading="lazy" allow="accelerometer; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>
      <p class="hint">YouTube · ${esc(yt.title)}${yt.channel ? ` — ${esc(yt.channel)}` : ''}</p>` : ''}

    ${sp ? `<span class="label">Luister</span>
      <div class="embed spotify"><iframe src="https://open.spotify.com/embed/track/${encodeURIComponent(sp.id)}?utm_source=generator&theme=0" title="${esc(sp.name)} — ${esc(act.name)}" loading="lazy" allow="encrypted-media; clipboard-write; fullscreen; picture-in-picture"></iframe></div>
      <p class="hint">Spotify · ${esc(sp.name)}${sp.subtitle ? ` — ${esc(sp.subtitle)}` : ''}</p>` : ''}

    <div class="link-row">
      <a class="btn ghost link-spotify" href="${spHref}" target="_blank" rel="noopener noreferrer">Spotify</a>
      <a class="btn ghost link-youtube" href="${ytHref}" target="_blank" rel="noopener noreferrer">YouTube</a>
      <a class="btn ghost link-wiki" href="${extraHref}" target="_blank" rel="noopener noreferrer">${info && info.bioUrl ? 'Wikipedia' : 'Meer info'}</a>
    </div>
    <p class="hint">De video en het nummer spelen hierboven in de app; de knoppen openen de artiest bij Spotify, YouTube of de bron.</p>
  </div>`
}

/* -------------------------------- auth/join ------------------------------ */

function authView() {
  return `<div class="auth">
    <div>
      <h1>Lowlands<br />Planner</h1>
      <p>Gedeelde planning voor Eric en Guusje: oefenen met 2026, de gezamenlijke dag voor 2027 en een waarschuwing zodra de organisatie iets wijzigt.</p>
    </div>
    <a class="btn" href="/auth/freebuff/signin?returnTo=/" style="width:100%">Inloggen met Freebuff</a>
    <p class="hint">Je logt in met je eigen Freebuff-account, zodat jullie elkaars keuzes zien maar niemand anders kan meedoen.</p>
  </div>`
}

function joinView() {
  const suggested = ['Eric', 'Guusje']
  const invite = new URLSearchParams(location.search).get('code') || ''
  return `<div class="auth">
    <div>
      <h1>Welkom</h1>
      <p>Nog één stap: voer de huiscode in en kies je naam. Daarna zie je de planning van jullie beiden.</p>
    </div>
    <div>
      <span class="label">Huiscode</span>
      <input class="field" id="join-code" value="${esc(invite)}" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off" placeholder="huiscode" />
      <span class="label">Jouw naam</span>
      <input class="field" id="join-name" placeholder="bijv. Eric" />
      <div class="badge-row">
        ${suggested.map((n) => `<button class="chip" data-act="pick-name" data-name="${n}">${n}</button>`).join('')}
      </div>
    </div>
    <button class="btn" data-act="join" style="width:100%">Deelnemen</button>
    <p class="hint" id="join-error"></p>
  </div>`
}

/* ------------------------------- helpers --------------------------------- */

function findAct(actId) {
  return (state.data.acts || []).find((a) => a.id === actId) || null
}

function kindLabel(kind) {
  const value = normalizeKind(kind)
  const row = ACT_KINDS.find(([v]) => v === value)
  return row ? row[1] : 'Soort onbekend'
}

function tipsForAct(actId) {
  return (state.data.tips || [])
    .filter((t) => t.act_id === actId)
    .sort((a, b) => b.id - a.id)
    .slice(0, 4)
}

function partnerTippedMe(actId) {
  const me = state.data.me.id
  return (state.data.tips || []).some((t) => t.act_id === actId && t.to_user === me)
}

function unreadTips() {
  const me = state.data.me.id
  return (state.data.tips || [])
    .filter((t) => t.to_user === me && t.from_user !== me && !t.read_at)
    .sort((a, b) => b.id - a.id)
}

function tipItem(t) {
  const mine = t.from_user === state.data.me.id
  return `<div class="tip-item ${!mine && !t.read_at ? 'unread' : ''}">
    <b>${esc(mine ? 'Jij' : userById(t.from_user))}</b> <span class="hint">${esc(shortDate(t.created_at))}</span>
    <p>${esc(t.message)}</p>
  </div>`
}

// Een tip sturen over deze act: kort bericht, meteen zichtbaar bij Guusje.
function tipView(act) {
  const partner = partnerName()
  const items = tipsForAct(act.id)
  const draft = state.tipDraft && state.tipDraft.actId === act.id ? state.tipDraft.text : ''
  return `<span class="label">Tip ${esc(partner)}</span>
    ${items.length ? `<div class="tip-box">${items.map(tipItem).join('')}</div>` : ''}
    <textarea class="field notitie" id="tip-input" maxlength="200" placeholder="Bijv. vorig jaar geweldig live — ga mee">${esc(draft)}</textarea>
    <button class="btn pink" style="margin-top:8px;width:100%" data-act="tip-send" data-id="${esc(act.id)}">Stuur tip naar ${esc(partner)}</button>`
}

function scheduled() {
  return (state.data.acts || []).filter((a) => a.day != null && !a.cancelled)
}

// Deelbare link met de huiscode erin, zodat de ander alleen nog zijn naam kiest.
function inviteLink() {
  const code = state.data.joinCode || ''
  return code ? `${location.origin}/?code=${encodeURIComponent(code)}` : location.origin + '/'
}

async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
    const area = document.createElement('textarea')
    area.value = text
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  } catch {
    return false
  }
}

// Wat er nu op het scherm staat, als geschiedenisstap. De scrollpositie gaat
// mee, zodat terugkeren naar een tab je niet naar boven gooit.
function uiEntry() {
  return {
    ll27: 1,
    tab: state.tab,
    act: state.sheetActId || null,
    scroll: Math.round(window.scrollY || 0),
    prev: state.prev || null,
  }
}

// Is er een vorige stap in de app? Dan tonen we de terugknop in de balk.
function canGoBack() {
  return Boolean(history.state && history.state.ll27 && history.state.prev)
}

function pushUi() {
  try {
    history.pushState(uiEntry(), '')
  } catch {}
}

function replaceUi() {
  try {
    history.replaceState(uiEntry(), '')
  } catch {}
}

function stageName(id) {
  const stage = (state.data.stages || []).find((s) => s.id === id)
  return stage ? stage.name : id || ''
}

// De camping, de tent en de ingang zijn geen podium maar wel plekken waar je
// kunt staan; ze komen uit dezelfde lijst als de Worker gebruikt.
function placeName(id) {
  const extra = EXTRA_PLACES.find((place) => place.id === id)
  return extra ? extra.label : stageName(id)
}

// In een loopstuk is de korte naam genoeg: "via de ingang · 2 metingen", niet
// de hele uitleg van de plek.
function viaPlace(id) {
  const name = placeName(id)
  return name.startsWith('de ingang') ? 'de ingang' : name.startsWith('de tent') ? 'de tent' : name
}

function ratingOf(userId, actId) {
  const row = (state.data.ratings || []).find((r) => r.user_id === userId && r.act_id === actId)
  return row ? Number(row.score) : 0
}

function myScore(actId) {
  return ratingOf(state.data.me.id, actId)
}

function partnerId() {
  const other = (state.data.users || []).find((u) => u.id !== state.data.me.id)
  return other ? other.id : null
}

function partnerName() {
  const id = partnerId()
  if (!id) return ''
  const user = state.data.users.find((u) => u.id === id)
  return user ? user.name : ''
}

function partnerScore(actId) {
  const id = partnerId()
  return id ? ratingOf(id, actId) : 0
}

// Een act verdwijnt uit het schema als jij hem op "Overslaan" hebt gezet, of als
// jullie samen de keuze "Overslaan" hebben gemaakt. Beoordelingen zijn persoonlijk,
// dus wat Guusje overslaat maar jij wilt zien blijft gewoon staan.
function isSkipped(actId) {
  return myScore(actId) === 1 || choiceOf(actId) === 'overslaan'
}

function choiceOf(actId) {
  const row = (state.data.choices || []).find((c) => c.act_id === actId)
  return row ? row.status : ''
}

function choiceLabel(status) {
  return (
    {
      samen: 'Samen',
      eric: 'Eric alleen',
      guusje: 'Guusje alleen',
      apart: 'Apart',
      overslaan: 'Overslaan',
    }[status] || ''
  )
}

function setChoiceLocal(actId, status) {
  state.data.choices = (state.data.choices || []).filter((c) => c.act_id !== actId)
  if (status) {
    state.data.choices.push({ act_id: actId, status, updated_by: state.data.me.id, updated_at: new Date().toISOString() })
  }
}

function noteOf(userId, actId) {
  const row = (state.data.notes || []).find((n) => n.user_id === userId && n.act_id === actId)
  return row ? row.note || '' : ''
}

function myNote(actId) {
  return noteOf(state.data.me.id, actId)
}

function kmText(meters) {
  return `${(Number(meters || 0) / 1000).toFixed(1).replace('.', ',')} km`
}

function walkWhen(iso) {
  const date = new Date(String(iso || ''))
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

// Wandelingen uit Strava (of een andere gps-app), per persoon. De GPX wordt in
// de browser uitgelezen: alleen tijd en afstand gaan naar de gedeelde database,
// het spoor blijft op het toestel.
function gpxImportView() {
  // Alleen voor het account dat de import heeft geclaimd; de server beslist dat
  // op account-id, niet op naam, en weigert het importeren van een ander.
  if (!state.data.canImportWalks) return ''
  const stages = (state.data.stages || []).slice().sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
  const options = (selected) =>
    stages
      .map((s) => `<option value="${esc(s.id)}"${s.id === selected ? ' selected' : ''}>${esc(s.name)}</option>`)
      .join('')
  const walks = state.data.walks || []
  // De dag van de wandeling is de festivaldag, niet de UTC-dag: een wandeling
  // om 00:30 plaatselijke tijd hoort bij de nieuwe dag.
  const todayMeters = walkedToday(walks)
  const totalMeters = walks.reduce((sum, w) => sum + Number(w.meters || 0), 0)
  const gpx = state.gpx

  const preview = !gpx
    ? ''
    : gpx.error
      ? `<p class="hint">${esc(gpx.error)}</p>`
      : `<div class="walk-clock done">
          <div class="walk-clock-line"><b>${esc(gpx.name)}</b> · ${clockText(gpx.seconds)} · ${kmText(gpx.meters)}</div>
          <div class="filter-row" style="gap:8px;flex-wrap:wrap">
            <select class="field" id="gpx-from"><option value="">Vanaf welk podium…</option>${options(null)}</select>
            <select class="field" id="gpx-to"><option value="">Naar welk podium…</option>${options(null)}</select>
            <button class="btn" data-act="walk-gpx-save">Bewaar wandeling</button>
            <button class="btn ghost" data-act="walk-gpx-cancel">Weggooien</button>
          </div>
        </div>`

  const history = walks.length
    ? `<ul class="list-plain route-list">${walks
        .slice(0, 5)
        .map(
          (w) =>
            `<li><span>${esc(stageName(w.from_stage))} → ${esc(stageName(w.to_stage))} · ${esc(walkWhen(w.started_at))}</span><b>${Math.max(1, Math.round(Number(w.seconds) / 60))} min · ${kmText(w.meters)}</b> ${
              w.pending
                ? `<span class="tag">wachtrij</span> <button class="chip" data-act="walk-queue-drop" data-key="${esc(w.id)}" aria-label="Uit de wachtrij halen">✕</button>`
                : state.walkConfirm === w.id
                  ? `<button class="chip danger" data-act="walk-remove" data-id="${esc(w.id)}">Weg ermee</button> <button class="chip" data-act="walk-remove-cancel">Nee</button>`
                  : `<button class="chip" data-act="walk-ask" data-id="${esc(w.id)}" aria-label="Wandeling verwijderen">✕</button>`
            }</li>`,
        )
        .join('')}</ul>`
    : ''

  return `
    <div class="walk-import">
      <p class="label" style="margin-top:14px">Strava-wandeling</p>
      <p class="hint" style="margin-top:0">Exporteer in Strava een wandeling als GPX (op strava.com: de drie puntjes bij de activiteit → Export GPX) en kies het bestand hier. De app leest de tijd en de afstand eruit; het spoor zelf blijft op je toestel. Deze import staat op jouw account.</p>
      <input class="field" type="file" id="walk-gpx" accept=".gpx,application/gpx+xml,text/xml" />
      ${preview}
      ${
        walks.length
          ? `<p class="hint">Gelopen: vandaag <b>${kmText(todayMeters)}</b> · totaal <b>${kmText(totalMeters)}</b> in ${walks.length} ${
              walks.length === 1 ? 'wandeling' : 'wandelingen'
            }.</p>${history}`
          : ''
      }
    </div>`
}

function partnerNote(actId) {
  const id = partnerId()
  return id ? noteOf(id, actId) : ''
}

function ratingUpdatedAt(userId, actId) {
  const row = (state.data.ratings || []).find((r) => r.user_id === userId && r.act_id === actId)
  return row ? row.updated_at : ''
}

// Gemiddelde wandelsnelheid op het terrein: 3 km/u, dus 50 meter per minuut.
const WALK_KMH = 3
const WALK_METERS_PER_MINUTE = (WALK_KMH * 1000) / 60

function walkMinutes(meters) {
  return Math.max(1, Math.round(meters / WALK_METERS_PER_MINUTE))
}

// Rijen van vóór de afstand-invoer hebben alleen minuten; die rekenen we om.
function routeMeters(route) {
  return route.meters == null ? Math.round(Number(route.minutes) * WALK_METERS_PER_MINUTE) : Number(route.meters)
}

function routeMinutes(from, to) {
  const id = [from, to].sort().join('|')
  const row = (state.data.routes || []).find((r) => r.id === id)
  return row ? Number(row.minutes) : null
}

// Waar komt een afstand vandaan: uit de plattegrond of zelf gemeten?
// Rijen zonder herkomst zijn ingevuld vóór die kolom bestond, dus zelf gemeten.
function routeSourceTag(route) {
  if (route.source === 'kaart') return '<span class="tag source-badge source-kaart">kaart</span>'
  if (route.source === 'klok') return '<span class="tag source-badge source-zelf">met de klok</span>'
  if (route.source === 'gpx') return '<span class="tag source-badge source-zelf">uit je gps</span>'
  if (route.source === 'mediaan')
    return `<span class="tag source-badge source-mediaan">mediaan van ${Number(route.measures) || 2}</span>`
  return '<span class="tag source-badge source-zelf">zelf gemeten</span>'
}

function routeSource(from, to) {
  const id = [from, to].sort().join('|')
  const row = (state.data.routes || []).find((r) => r.id === id)
  if (!row) return null
  if (row.source === 'kaart') return 'kaart'
  if (row.source === 'klok') return 'klok'
  if (row.source === 'mediaan') return 'mediaan'
  return row.source === 'gpx' ? 'gpx' : 'zelf'
}

// Alle metingen van één stuk, met tijdstip. Meerdere keren meten mag: de mediaan
// bepaalt de overstap, en met een nieuwe meting zet je een misklik recht.
function pairMeasures(id) {
  return (state.data.routeMeasures || []).filter((row) => row.pair === id)
}

function measureTime(iso) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'tijdstip onbekend'
  return date.toLocaleString('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

function measureSourceText(source) {
  if (source === 'klok') return 'met de klok'
  if (source === 'gpx') return 'uit je gps'
  return 'zelf ingevuld'
}

function measureWho(userId) {
  if (!userId) return ''
  const user = (state.data.users || []).find((row) => row.id === userId)
  return user && user.name ? ` · ${user.name}` : ''
}

// De geschiedenis bij een overstap: pas zichtbaar als er meer dan één meting is,
// met de mediaan erbij zodat je ziet wat er werkelijk telt.
function routeMeasuresHtml(route) {
  const list = pairMeasures(route.id)
  if (!list.length) return ''
  const summary =
    list.length === 1 ? '1 meting' : `${list.length} metingen · mediaan ${routeMeters(route)} m`
  return `
    <details class="route-measures"${list.length >= 2 ? ' open' : ''}>
      <summary>${summary}</summary>
      <ul class="list-plain measure-list">
        ${list
          .map(
            (row) =>
              `<li><span>${esc(measureTime(row.measured_at))}</span><b>${Number(row.meters)} m</b> <span class="hint">${esc(measureSourceText(row.source))}${esc(measureWho(row.user_id))}</span></li>`,
          )
          .join('')}
      </ul>
      <button class="btn ghost" data-act="route-again" data-from="${esc(route.from_stage)}" data-to="${esc(route.to_stage)}">Opnieuw meten</button>
    </details>`
}

// De loopklok: start bij het ene podium, aankomst bij het andere. De lopende
// meting staat in de opslag, zodat een herstart of een vergrendeld scherm hem
// niet kwijtmaakt.
function loadWalk() {
  try {
    return validWalk(JSON.parse(localStorage.getItem(WALK_CLOCK_KEY) || 'null'))
  } catch {
    return null
  }
}

function persistWalk() {
  try {
    if (state.walk) localStorage.setItem(WALK_CLOCK_KEY, JSON.stringify(state.walk))
    else localStorage.removeItem(WALK_CLOCK_KEY)
  } catch {
    // Zonder opslag loopt de klok gewoon door zolang de app open is.
  }
}

function loadGeoPoints() {
  try {
    const stored = JSON.parse(localStorage.getItem(GEO_POINTS_KEY) || '{}')
    return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {}
  } catch {
    return {}
  }
}

function geoPoint(stageId) {
  return (state.geoPoints && state.geoPoints[stageId]) || null
}

// Eén gps-meting vastleggen bij de plek waar je staat. Eén meting per keer: dat
// kost bijna geen accu, en de kloktijd blijft de meting. De meting verfijnt het
// punt van dat podium; dezelfde plek wordt dus bij elke check-in beter.
function captureFix(stageId, side) {
  if (!stageId) return
  const set = (entry) => {
    state.walkFix = { ...(state.walkFix || {}), [side]: entry }
    render({ keepScroll: true })
    walkClockTick()
  }
  const point = geoPoint(stageId)

  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    set({ status: 'unavailable', point })
    return
  }
  set({ status: 'pending', point })

  navigator.geolocation.getCurrentPosition(
    (position) => {
      const fix = readFix(position)
      if (!fix) {
        set({ status: 'unusable', point: geoPoint(stageId) })
        return
      }
      const merged = mergePointStore(state.geoPoints, stageId, fix)
      if (merged.store !== state.geoPoints) {
        state.geoPoints = merged.store
        try {
          localStorage.setItem(GEO_POINTS_KEY, JSON.stringify(merged.store))
        } catch {
          // Zonder opslag geldt het punt zolang de app open is.
        }
      }
      set({ status: 'ok', point: merged.point || geoPoint(stageId), applied: merged.applied, reason: merged.reason })
    },
    (error) => {
      set({ status: error && error.code === 1 ? 'denied' : 'failed', point: geoPoint(stageId) })
    },
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
  )
}

// Wat er over de check-in te zeggen valt: de nauwkeurigheid, en eerlijk wat er
// gebeurde als er geen bruikbare gps was.
function walkFixLine(side, stageId) {
  const entry = (state.walkFix || {})[side]
  if (!entry) return ''
  const place = esc(stageName(stageId))
  if (entry.status === 'pending') return `<p class="hint walk-fix">gps zoeken bij ${place}…</p>`
  if (entry.status === 'denied') {
    return `<p class="hint walk-fix">geen gps bij ${place}: je hebt locatie niet toegestaan. De tijd telt gewoon.</p>`
  }
  if (entry.status === 'unavailable') {
    return `<p class="hint walk-fix">dit toestel geeft geen gps. De tijd telt gewoon.</p>`
  }
  if (entry.status === 'unusable' || entry.status === 'failed') {
    return `<p class="hint walk-fix">gps bij ${place} was te onnauwkeurig om te bewaren. De tijd telt gewoon.</p>`
  }
  if (!entry.point) return ''
  const times = Number(entry.point.fixes) > 1 ? ` · ${Number(entry.point.fixes)}× gemeten` : ''
  const note = entry.applied === false && entry.reason === 'te-ver' ? ' · meting lag te ver weg, punt bleef staan' : ''
  return `<p class="hint walk-fix">check-in ${place} · ${esc(accuracyText(entry.point.accuracy))}${times}${note}</p>`
}

// De teller in beeld blijft tikken zonder de hele pagina opnieuw te bouwen.
function walkClockTick() {
  if (walkClockTimer || !state.walk || state.walk.stoppedAt != null) return
  walkClockTimer = setInterval(() => {
    const el = document.getElementById('walk-elapsed')
    if (!el || !state.walk || state.walk.stoppedAt != null) {
      clearInterval(walkClockTimer)
      walkClockTimer = null
      return
    }
    el.textContent = clockText(walkSeconds(state.walk))
  }, 1000)
}

function walkClockView() {
  const stages = (state.data.stages || []).slice().sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
  // De podia én de vaste plekken: van de tent naar de ingang is ook een meting.
  const options = (selected) =>
    [...stages, ...EXTRA_PLACES]
      .map(
        (place) =>
          `<option value="${esc(place.id)}"${place.id === selected ? ' selected' : ''}>${esc(
            place.name || place.label,
          )}</option>`,
      )
      .join('')
  const walk = state.walk
  // "Opnieuw meten" uit de lijst zet het stuk alvast in de keuzes.
  const again = state.walkPair || null

  if (!walk) {
    const known = stages.filter((s) => geoPoint(s.id))
    // Wat we al van de plekken weten, zodat je ziet dat een nieuwe check-in het
    // punt verfijnt in plaats van opnieuw te beginnen.
    const knownText = known.length
      ? `Check-ins op dit toestel: ${known
          .slice(0, 4)
          .map((s) => `${esc(s.name)} ${esc(accuracyText(geoPoint(s.id).accuracy))}`)
          .join(' · ')}${known.length > 4 ? ` · en ${known.length - 4} meer` : ''}. De gps legt de plek vast; de tijd die je klokt blijft de meting.`
      : 'Bij start en aankomst vraagt de app één gps-meting: dat kost bijna geen accu en legt de plek van het podium vast. De tijd die je klokt blijft de meting.'
    return `
      <div class="filter-row" style="gap:8px;flex-wrap:wrap">
        <select class="field" id="walk-from"><option value="">Waar vertrek je…</option>${options(again ? again.from : null)}</select>
        <button class="btn" data-act="walk-start">Start lopen</button>
      </div>
      <p class="hint" style="margin:6px 0 0">${
        again
          ? `Opnieuw meten van ${esc(placeName(again.from))} ↔ ${esc(placeName(again.to))}: start bij ${esc(
              placeName(again.from),
            )} en tik bij aankomst op ${esc(placeName(again.to))}. `
          : ''
      }${knownText}</p>`
  }

  const seconds = walkSeconds(walk)
  if (walk.stoppedAt == null) {
    return `
      <div class="walk-clock running">
        <div class="walk-clock-line"><b>${esc(placeName(walk.from))}</b> · onderweg <span class="walk-elapsed" id="walk-elapsed">${clockText(seconds)}</span></div>
        ${walkFixLine('from', walk.from)}
        <select class="field" id="walk-to"><option value="">Waar kom je aan…</option>${options(again ? again.to : null)}</select>
        <div class="filter-row" style="gap:8px;flex-wrap:wrap">
          <button class="btn" data-act="walk-stop">Aankomst — stop</button>
          <button class="btn ghost" data-act="walk-cancel">Afbreken</button>
        </div>
      </div>`
  }

  const minutes = measuredMinutes(seconds)
  const fromPoint = geoPoint(walk.from)
  const toPoint = geoPoint(walk.to)
  const crowFlies = fromPoint && toPoint ? straightLineMeters(fromPoint, toPoint) : null
  return `
    <div class="walk-clock done">
      <div class="walk-clock-line"><b>${esc(placeName(walk.from))} → ${esc(placeName(walk.to))}</b> · ${clockText(seconds)}</div>
      <p class="hint" style="margin:6px 0 0">${
        minutes == null
          ? 'Dat is te kort om als looptijd te bewaren. Meet opnieuw met de klok.'
          : `Dat is ${minutes} min lopen — bewaar het als eigen meting van deze overstap.`
      }</p>
      ${walkFixLine('from', walk.from)}
      ${walkFixLine('to', walk.to)}
      ${
        crowFlies == null
          ? ''
          : `<p class="hint walk-fix">Hemelsbreed ${crowFlies} m tussen de twee check-ins — dat is niet de gelopen route, dus de looptijd hierboven blijft de meting.</p>`
      }
      <div class="filter-row" style="gap:8px;flex-wrap:wrap;margin-top:6px">
        ${minutes == null ? '' : `<button class="btn" data-act="walk-save">Bewaar ${minutes} min</button>`}
        <button class="btn ghost" data-act="walk-cancel">Weggooien</button>
      </div>
    </div>`
}

function userById(id) {
  // De planner belt zelf bij nieuws over de kaartverkoop; die melding hoort bij
  // geen van beide accounts en is voor jullie allebei.
  if (id === 'planner') return 'de planner'
  const user = (state.data.users || []).find((u) => u.id === id)
  return user ? user.name : 'Guusje'
}

// Nieuws dat er sinds je vorige bezoek bij kwam. De server rekent het uit tegen
// het moment waarop je de app voor het laatst verliet; hier alleen tellen.
function newNewsCount() {
  return (state.data.news || []).filter((n) => n.isNew).length
}

function unreadNewsAlerts() {
  const me = state.data.me.id
  return (state.data.newsAlerts || []).filter(
    (a) => a.isNew && (a.user_id === 'planner' || a.user_id !== me),
  )
}

function byNewsDate(a, b) {
  const da = String(a.published_at || a.created_at || '')
  const db = String(b.published_at || b.created_at || '')
  if (da !== db) return da < db ? 1 : -1
  return String(a.created_at || '') < String(b.created_at || '') ? 1 : -1
}

function newsDate(value) {
  const text = String(value || '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return ''
  return new Date(text + 'T12:00:00Z').toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' })
}

function todayISO() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function findClashes(acts) {
  const out = []
  const byDay = {}
  for (const act of acts) (byDay[act.day] ||= []).push(act)
  for (const day of Object.values(byDay)) {
    const sorted = day.slice().sort((a, b) => a.start_min - b.start_min)
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        const a = sorted[i]
        const b = sorted[j]
        if (a.start_min == null || b.start_min == null) continue
        if (b.start_min >= (a.end_min ?? a.start_min + 45)) break
        out.push({ a, b })
      }
    }
  }
  return out
}

function isRecentlyChanged(actId) {
  return (state.data.changes || []).some((c) => c.act_id === actId && c.isNew)
}

function initials(name) {
  if (!name) return '?'
  return name.trim().slice(0, 2)
}

function fmt(min) {
  if (min == null) return '—'
  const m = Number(min)
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

function shortDate(iso) {
  try {
    return new Date(iso).toLocaleString('nl-NL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

// Van wanneer is de stand die je ziet? Altijd bovenaan, ook zonder bereik: dan
// weet je of je naar iets van een uur geleden kijkt.
function syncLabel() {
  // Bij de eerste keer laden is er nog geen stand; dan liegt "offline" ook.
  if (!state.lastSync) return state.syncing ? 'laden…' : state.offline ? 'offline · nog geen stand' : 'laden…'
  const at = new Date(state.lastSync)
  if (Number.isNaN(at.getTime())) return state.offline ? 'offline' : 'live'
  const p = (n) => String(n).padStart(2, '0')
  const time = `${p(at.getHours())}:${p(at.getMinutes())}`
  return state.offline ? `offline · stand van ${time}` : `stand van ${time}`
}

function timeAgo(date) {
  const diff = Math.round((Date.now() - date.getTime()) / 1000)
  if (diff < 45) return 'live'
  if (diff < 3600) return `${Math.round(diff / 60)} min`
  return `${Math.round(diff / 3600)} uur`
}

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

// Systeemmelding via de service worker, zodat het ook werkt als de app op de
// achtergrond staat of op het beginscherm is geïnstalleerd. Zonder toestemming
// blijft het bij de melding in de app zelf.
async function systemNotification(title, body, actId) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false
  const options = { body, icon: '/icon-192.png', badge: '/icon-192.png', tag: actId ? 'act-' + actId : undefined, data: { actId: actId || null } }
  try {
    const registration = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null
    if (registration && typeof registration.showNotification === 'function') {
      await registration.showNotification(title, options)
      return true
    }
    new Notification(title, options)
    return true
  } catch {
    return false
  }
}

// Een bestand aanbieden als download. De blob-URL gaat pas later vrij: Safari
// heeft hem op het moment van de klik nog nodig.
function downloadText(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

let toastTimer
function hideToast(delay) {
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    const el = document.getElementById('toast')
    el.classList.remove('show', 'undo')
  }, delay)
}

function toast(message) {
  const el = document.getElementById('toast')
  el.classList.remove('undo')
  el.textContent = message
  el.classList.add('show')
  hideToast(2200)
}

// Een verwijderd item blijft even terug te halen: de melding krijgt een knop
// in plaats van na twee seconden weg te zijn.
function toastUndo(message, id) {
  const el = document.getElementById('toast')
  el.innerHTML = `<span>${esc(message)}</span><button class="toast-action" data-act="packing-undo" data-id="${esc(
    id,
  )}">Ongedaan maken</button>`
  el.classList.add('show', 'undo')
  hideToast(10000)
}

function bindFocus() {
  const search = document.getElementById('search')
  if (search && state.query && document.activeElement !== search) {
    search.focus()
    search.setSelectionRange(search.value.length, search.value.length)
  }
}

/* -------------------------------- actions -------------------------------- */

document.addEventListener('click', async (event) => {
  const stop = event.target.closest('[data-stop]')
  // Een bronlink (onder een rij of in het detailpaneel) opent het artikel en
  // laat de rij met rust: de tik mag het paneel niet openen of sluiten.
  if (event.target.closest('a[href]')) return
  const target = event.target.closest('[data-act]')
  if (!target) return

  const act = target.dataset.act

  if (act === 'close-sheet' && stop && !target.classList.contains('close')) return
  if (['rate', 'join', 'preview', 'apply', 'seen', 'rename', 'pick-name'].includes(act)) event.preventDefault()

  // Een vakje in de paklijst: eerst proberen, en zonder bereik in de wachtrij.
  // Een item dat zelf nog in de wachtrij staat, hoeft niet naar de server: het
  // vinkje gaat achter de toevoeging aan.
  if (act === 'packing-toggle') {
    const id = target.dataset.id
    if (!id) return
    const forUser = target.dataset.for || null
    const current = packingList().find((item) => item.id === id)
    if (!current) return
    const before = forUser
      ? packingCheckFor(current, forUser)
      : current && current.scope === 'owner'
        ? packingCheckFor(current, current.owner_id)
        : Boolean(current && current.checked)
    const checked = !before
    if (packingQueuedAdd(id)) {
      state.queue = upsertOp(state.queue, packingCheckOp(id, checked, forUser))
      persistQueue()
      render()
      return
    }
    const res = await post('/api/packing/check', forUser ? { id, checked, for: forUser } : { id, checked })
    if (!res || res.error) {
      if (shouldRetry(res)) {
        enqueue(packingCheckOp(id, checked, forUser))
        toast('Offline bewaard — gaat mee zodra je weer bereik hebt')
        return
      }
      return toast(res && res.error ? res.error : 'Niet opgeslagen')
    }
    await fetchState(true)
    return
  }

  // Voor wie, wie het meeneemt en wat je nog moet kopen. Deze keuzes gelden
  // voor de gedeelde lijst en gaan zonder bereik mee in de wachtrij.
  if (act === 'packing-buy') {
    const item = packingList().find((entry) => entry.id === target.dataset.id)
    if (!item) return
    await savePackingMeta(item, {
      scope: item.scope,
      owner: item.owner_id,
      buy: item.buy ? 0 : 1,
    })
    return
  }

  if (act === 'packing-collapse') {
    const group = target.dataset.group
    if (!group) return
    if (state.packingCollapsed.has(group)) state.packingCollapsed.delete(group)
    else state.packingCollapsed.add(group)
    render({ keepScroll: true })
    return
  }

  if (act === 'packing-filter') {
    state.packingFilter = target.dataset.filter || 'alles'
    render({ keepScroll: true })
    return
  }

  if (act === 'packing-clear') {
    state.packingQuery = ''
    state.packingFilter = 'alles'
    render({ keepScroll: true })
    return
  }

  // De prullenbak: wat je weghaalde, met de groep erbij. Terugzetten is dezelfde
  // weg terug als Ongedaan maken na het verwijderen.
  if (act === 'packing-trash') {
    state.packingTrashOpen = !state.packingTrashOpen
    render({ keepScroll: true })
    return
  }

  if (act === 'packing-trash-restore') {
    const id = target.dataset.id
    const item = packingTrash(state.data && state.data.packingTrash, state.queue).find((row) => row.id === id)
    target.disabled = true
    // Nog niet verzonden: de verwijdering intrekken is genoeg. De server heeft
    // het item nooit weggehaald, dus dit werkt ook zonder bereik.
    const queued = state.queue.find(
      (op) => op.type === 'packing-remove' && String(op.payload.id) === String(id),
    )
    if (queued) {
      state.queue = dropOp(state.queue, queued.key)
      if (state.packingUndo && String(state.packingUndo.id) === String(id)) state.packingUndo = null
      persistQueue()
      render({ keepScroll: true })
      return toast(item ? `‘${item.label}’ teruggezet` : 'Teruggezet')
    }
    const res = await post('/api/packing/restore', { id })
    if (!res || res.error) {
      if (shouldRetry(res)) {
        // Zonder bereik gaat het terugzetten mee in de wachtrij, maar het item
        // staat nu al weer in de lijst met zijn groep, notitie en oude vinkje.
        state.queue = upsertOp(state.queue, packingRestoreOp(id, item))
        persistQueue()
        if (state.packingUndo && String(state.packingUndo.id) === String(id)) state.packingUndo = null
        render({ keepScroll: true })
        return toast(item ? `‘${item.label}’ teruggezet — gaat mee zodra je bereik hebt` : 'Teruggezet')
      }
      target.disabled = false
      return toast(res && res.error ? res.error : 'Terugzetten mislukt')
    }
    await fetchState(true)
    return toast(item ? `‘${item.label}’ teruggezet` : 'Teruggezet')
  }

  // Een notitie bij een item, en bij een eigen item ook de naam en de groep.
  // Wat je invult staat meteen in de lijst; zonder bereik gaat het mee in de
  // wachtrij.
  if (act === 'packing-edit-item') {
    const item = packingList().find((entry) => entry.id === target.dataset.id)
    if (!item) return
    state.packingItemEdit = {
      id: item.id,
      label: item.label,
      group: item.group_label,
      note: item.note || '',
      custom: Boolean(item.custom),
    }
    render()
    document.getElementById(item.custom ? 'packing-edit-label' : 'packing-edit-note')?.focus()
    return
  }

  if (act === 'packing-edit-cancel') {
    state.packingItemEdit = null
    render()
    return
  }

  if (act === 'packing-edit-save') {
    const edit = state.packingItemEdit
    if (!edit) return
    // Naam en groep horen bij de bronlijst; alleen een eigen item mag ze
    // aanpassen. De notitie kan bij elk item.
    const custom = Boolean(edit.custom)
    const label = custom ? String(edit.label || '').trim() : ''
    const group = custom ? edit.group : ''
    const note = packingNote(edit.note)
    if (custom) {
      if (!label) return toast('Vul een item in')
      if (!group) return toast('Kies een groep')
      const bestaand = packingDuplicate(packingList(), label, { exceptId: edit.id })
      if (bestaand) return toast(`‘${bestaand.label}’ staat er al bij in ${bestaand.group_label}`)
      // Een naam die in de prullenbak staat zou na het terugzetten alsnog een
      // dubbel paar geven. Zeg dat meteen, ook offline.
      const inTrash = packingDuplicate(
        packingTrash(state.data && state.data.packingTrash, state.queue),
        label,
        { exceptId: edit.id },
      )
      if (inTrash) return toast(`‘${inTrash.label}’ staat in de prullenbak — zet het daar eerst terug`)
    }
    const velden = custom ? { label, group, note } : { note }
    const op = packingEditOp(edit.id, velden)
    // Een item dat zelf nog in de wachtrij staat, houdt zijn nieuwe naam daar:
    // de toevoeging gaat toch al als eerste naar de server.
    if (packingQueuedAdd(edit.id)) {
      state.queue = upsertOp(state.queue, op)
      persistQueue()
      state.packingItemEdit = null
      render()
      return toast('Opgeslagen — gaat mee zodra je bereik hebt')
    }
    state.packingBusy = true
    render()
    const res = await post('/api/packing/edit', { id: edit.id, ...velden })
    state.packingBusy = false
    if (!res || res.error) {
      if (shouldRetry(res)) {
        state.queue = upsertOp(state.queue, op)
        persistQueue()
        state.packingItemEdit = null
        render()
        return toast('Offline bewaard — gaat mee zodra je weer bereik hebt')
      }
      render()
      return toast(res && res.error ? res.error : 'Opslaan mislukt')
    }
    state.packingItemEdit = null
    await fetchState(true)
    return toast('Opgeslagen')
  }

  // Eigen spullen toevoegen: het formulier staat in de tab, de lijst komt van
  // de server zodat de ander het meteen ziet.
  if (act === 'packing-add-open') {
    const list = (state.data && state.data.packing) || []
    const groups = [...new Set(list.map((item) => item.group_label))]
    const last = state.packingDraft.group
    state.packingAdd = true
    state.packingEdit = false
    state.packingDraft = {
      label: '',
      group: groups.includes(last) ? last : groups.at(-1) || '',
      for: state.packingDraft.for || 'shared',
    }
    render()
    document.getElementById('packing-new')?.focus()
    return
  }

  if (act === 'packing-add-cancel') {
    state.packingAdd = false
    state.packingDraft = { label: '', group: state.packingDraft.group, for: state.packingDraft.for || 'shared' }
    render()
    return
  }

  if (act === 'packing-add-save') {
    const label = state.packingDraft.label.trim()
    const list = (state.data && state.data.packing) || []
    const groups = [...new Set(list.map((item) => item.group_label))]
    const group = state.packingDraft.group || groups.at(-1)
    if (!label) return toast('Vul een item in')
    if (!group) return toast('Kies een groep')
    const forValue = state.packingDraft.for || 'shared'
    let scope = 'shared'
    let owner = null
    if (forValue === 'both') scope = 'both'
    else if (forValue.startsWith('owner:')) {
      scope = 'owner'
      owner = forValue.slice(6)
    }
    if (scope === 'owner' && !owner) return toast('Kies een persoon')
    // Staat het item er al (ook in de wachtrij), dan voegen we geen tweede
    // regel toe maar wijzen we het bestaande item aan.
    const existing = packingDuplicate(packingList(), label)
    if (existing) {
      packingRevealItem(existing)
      state.packingDraft = { label: '', group: existing.group_label || group, for: forValue }
      render()
      return toast(
        existing.pending
          ? `‘${existing.label}’ staat al in je wachtrij`
          : `‘${existing.label}’ staat er al bij in ${existing.group_label}`,
      )
    }
    // De id maken we hier, niet op de server: dan is een item dat je offline
    // toevoegde na het verzenden hetzelfde item, zonder dubbeling.
    const id = `custom-${
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
    }`
    state.packingBusy = true
    render()
    const res = await post('/api/packing/add', { id, label, group, scope, owner })
    state.packingBusy = false
    if (!res || res.error) {
      if (shouldRetry(res)) {
        state.packingAdd = false
        state.packingDraft = { label: '', group, for: forValue }
        enqueue(packingAddOp({ id, label, group, scope, owner }))
        toast('Offline bewaard — komt in de gedeelde lijst zodra je bereik hebt')
        return
      }
      render()
      return toast(res && res.error ? res.error : 'Toevoegen mislukt')
    }
    if (res.duplicate || res.restored) {
      // De server kent het item al: een verborgen item is teruggezet, een
      // zichtbaar item blijft staan. Laat zien waar het staat.
      state.packingDraft = { label: '', group: res.group || group, for: forValue }
      packingRevealItem({ group_label: res.group || group })
      await fetchState(true)
      render({ keepScroll: true })
      return toast(
        res.restored
          ? `‘${res.label || label}’ stond nog in de lijst en is teruggezet`
          : `‘${res.label || label}’ staat er al bij${res.group ? ` in ${res.group}` : ''}`,
      )
    }
    state.packingAdd = false
    state.packingDraft = { label: '', group, for: forValue }
    await fetchState(true)
    toast('Toegevoegd aan de paklijst')
    return
  }

  if (act === 'packing-edit') {
    state.packingEdit = !state.packingEdit
    state.packingAdd = false
    render()
    return
  }

  if (act === 'packing-remove') {
    const id = target.dataset.id
    const item = packingList().find((entry) => entry.id === id)
    const label = item ? item.label : 'Item'
    // Nog niet verzonden: de toevoeging blijft in de wachtrij staan en een
    // verwijderregel haalt het item uit de lijst. In de prullenbak staat het
    // meteen, en terugzetten is alleen die regel intrekken — ook zonder bereik.
    if (packingQueuedAdd(id)) {
      state.queue = upsertOp(state.queue, packingRemoveOp(id, packingTrashInfo(item)))
      persistQueue()
      state.packingUndo = { id, label, queued: true }
      render()
      toastUndo(`${label} verwijderd — staat in de prullenbak`, id)
      return
    }
    const res = await post('/api/packing/remove', { id })
    if (!res || res.error) {
      if (shouldRetry(res)) {
        // Zonder bereik gaat de verwijdering mee in de wachtrij, maar het item
        // staat nu al in de prullenbak met zijn naam en groep.
        enqueue(packingRemoveOp(id, packingTrashInfo(item)))
        state.packingUndo = { id, label, queued: true }
        toastUndo(`${label} verwijderd — staat in de prullenbak en gaat mee zodra je bereik hebt`, id)
        return
      }
      return toast(res && res.error ? res.error : 'Verwijderen mislukt')
    }
    await fetchState(true)
    state.packingUndo = { id, label }
    toastUndo(`${label} verwijderd`, id)
    return
  }

  if (act === 'packing-undo') {
    const undo = state.packingUndo
    const id = target.dataset.id || (undo && undo.id)
    if (!undo || !id) return toast('Niets om terug te zetten')
    target.disabled = true
    // Wat nog in de wachtrij stond, draai je daar terug; de server heeft het
    // item nooit gezien. Alleen een echt verzonden verwijdering gaat via de API.
    if (undo.queued) {
      const stillQueued = state.queue.some(
        (op) => op.type === 'packing-remove' && String(op.payload.id) === String(id),
      )
      if (stillQueued) {
        state.queue = dropOp(state.queue, `packing-remove:${id}`)
        persistQueue()
        state.packingUndo = null
        render()
        toast(`${undo.label} teruggezet`)
        return
      }
      // De wachtrij is net verzonden voordat je op Ongedaan maken tikte: dan
      // staat het item op de server verborgen en moet het daar terug.
    }
    const res = await post('/api/packing/restore', { id })
    if (!res || res.error) {
      if (!shouldRetry(res)) return toast(res && res.error ? res.error : 'Terugzetten mislukt')
      // Ook dit terugzetten kan wachten: het item komt meteen weer in de lijst
      // en de regel gaat mee zodra er bereik is.
      const trashed = ((state.data && state.data.packingTrash) || []).find(
        (row) => String(row.id) === String(id),
      )
      enqueue(packingRestoreOp(id, trashed || { label: undo.label }))
      state.packingUndo = null
      render({ keepScroll: true })
      return toast(`${undo.label} teruggezet — gaat mee zodra je bereik hebt`)
    }
    state.packingUndo = null
    await fetchState(true)
    toast(`${undo.label} teruggezet`)
    return
  }

  // Verbergen of terugzetten: geen beoordeling, maar een keuze over de lijst zelf.
  if (act === 'candidate-hide' || act === 'candidate-show') {
    const id = target.dataset.id
    const hide = act === 'candidate-hide'
    const known =
      (state.data.acts || []).find((a) => a.id === id) || (state.data.hiddenCandidates || []).find((a) => a.id === id)
    const res = await post('/api/candidate/hide', { actId: id, hidden: hide })
    if (res.error) return toast(res.error)
    if (hide) {
      target.closest('.candidate-row')?.remove()
      toast(`${known ? known.name : 'Kandidaat'} verborgen — terug te zetten onderaan de geruchtenlijst`)
    } else {
      toast(`${known ? known.name : 'Kandidaat'} staat weer in de lijst`)
    }
    await fetchState(true)
    return
  }

  if (act === 'tab') {
    const nextTab = target.dataset.tab
    const changed = nextTab !== state.tab || Boolean(state.sheetActId)
    if (changed) state.prev = state.tab
    state.tab = nextTab
    state.sheetActId = null
    state.noteDraft = null
    state.scrollToNow = state.tab === 'schema' && Boolean(nowInfo())
    if (changed) pushUi()
    render()
    window.scrollTo({ top: 0 })
    return
  }

  if (act === 'day') {
    state.day = Number(target.dataset.day)
    state.query = ''
    state.scrollToNow = state.tab === 'schema' && Boolean(nowInfo())
    render()
    return
  }

  if (act === 'clear-search') {
    state.query = ''
    render()
    return
  }

  if (act === 'wishlist-toggle') {
    state.wishlistOpen = !state.wishlistOpen
    render()
    window.scrollTo({ top: 0 })
    return
  }

  if (act === 'art-status') {
    state.artStatus = target.dataset.status === 'gerucht' ? 'gerucht' : 'bevestigd'
    state.artFilter = 'alles'
    state.artDay = 'alles'
    state.artStage = 'alles'
    state.kindFilter = 'alles'
    render()
    window.scrollTo({ top: 0 })
    return
  }

  if (act === 'art-filter') {
    state.artFilter = target.dataset.filter
    render()
    return
  }

  if (act === 'unrated-who') {
    state.unratedWho = target.dataset.who === 'partner' || target.dataset.who === 'beiden' ? target.dataset.who : 'mij'
    render()
    return
  }

  if (act === 'act-kind') {
    const actId = target.dataset.id
    const kind = target.dataset.kind
    const row = findAct(actId)
    if (row) row.kind = kind
    render()
    const res = await post('/api/act-kind', { actId, kind })
    if (!res || res.error) {
      toast(res && res.error ? res.error : 'Niet opgeslagen')
      await fetchState(true)
    }
    return
  }

  // Een genre kiezen voor een artiest waarvan de app het niet kent. Daarna
  // opnieuw ophalen, want de Worker rekent het smaakprofiel en de voorstellen
  // opnieuw uit.
  if (act === 'act-genre') {
    const actId = target.dataset.id
    const genre = target.dataset.genre || ''
    const row = findAct(actId)
    if (row) row.genre_chosen = genre || null
    render()
    const res = await post('/api/act-genre', { actId, genre })
    if (!res || res.error) toast(res && res.error ? res.error : 'Niet opgeslagen')
    await fetchState(true)
    return
  }

  if (act === 'schema-filter') {
    state.schemaFilter = target.dataset.filter
    render()
    return
  }

  if (act === 'print-schema') {
    state.printMenu = false
    printSchema(target.dataset.scope || 'filter')
    return
  }

  if (act === 'print-menu') {
    state.printMenu = !state.printMenu
    render()
    return
  }

  if (act === 'kind-filter') {
    state.kindFilter = target.dataset.kind || 'alles'
    render()
    return
  }

  if (act === 'toggle-skipped') {
    state.hideSkipped = !state.hideSkipped
    render()
    return
  }

  if (act === 'follow') {
    state.follow = !state.follow
    localStorage.setItem('ll27:follow', state.follow ? '1' : '0')
    if (state.follow) state.scrollToNow = true
    render()
    toast(state.follow ? 'Schema volgt de klok' : 'Volgen gepauzeerd')
    return
  }

  if (act === 'now') {
    state.follow = true
    localStorage.setItem('ll27:follow', '1')
    state.scrollToNow = true
    render()
    toast('Terug naar nu')
    return
  }

  if (act === 'choice') {
    const actId = target.dataset.id
    const status = target.dataset.status || ''
    setChoiceLocal(actId, status)
    render()
    const res = await post('/api/choice', { actId, status })
    if (!res || res.error) {
      if (shouldRetry(res)) {
        enqueue({ type: 'choice', key: `choice:${actId}`, url: '/api/choice', payload: { actId, status } })
        toast('Op dit toestel bewaard — gaat mee zodra je bereik hebt')
        return
      }
      toast(res && res.error ? res.error : 'Niet opgeslagen')
      await fetchState(true)
    }
    return
  }

  if (act === 'note-save') {
    const actId = target.dataset.id
    const input = document.getElementById('note-input')
    const text = state.noteDraft && state.noteDraft.actId === actId ? state.noteDraft.text : input ? input.value : ''
    const res = await post('/api/note', { actId, note: text })
    if (!res || res.error) {
      if (shouldRetry(res)) {
        enqueue({ type: 'note', key: `note:${actId}`, url: '/api/note', payload: { actId, note: text } })
        state.noteDraft = null
        await fetchState(true)
        toast('Notitie op dit toestel bewaard — gaat mee zodra je bereik hebt')
        return
      }
      return toast(res && res.error ? res.error : 'Notitie niet opgeslagen')
    }
    state.noteDraft = null
    await fetchState(true)
    toast(text.trim() ? 'Notitie bewaard' : 'Notitie gewist')
    return
  }

  if (act === 'queue-flush') {
    const sent = await flushQueue()
    if (sent) return toast('Alles verzonden')
    toast(state.queue.length ? 'Nog geen bereik — de invoer blijft bewaard' : 'Niets meer te verzenden')
    return
  }

  // Opnieuw meten: hetzelfde stuk nog eens klokken. De vorige metingen blijven
  // staan; de mediaan bepaalt wat er telt.
  if (act === 'route-again') {
    const from = target.dataset.from
    const to = target.dataset.to
    if (!from || !to) return toast('Dit stuk heeft nog geen twee kanten')
    state.walkPair = { from, to }
    render({ keepScroll: true })
    const card = document.getElementById('loopklok')
    if (card && card.scrollIntoView) card.scrollIntoView({ behavior: 'smooth', block: 'start' })
    toast(`Opnieuw meten: start bij ${placeName(from)} en tik bij aankomst op ${placeName(to)}`)
    return
  }

  if (act === 'walk-start') {
    const from = (document.getElementById('walk-from') || {}).value || ''
    if (!from) return toast('Kies eerst het podium waar je weggaat')
    state.walk = startWalk(from, Date.now())
    if (!state.walk) return toast('Klok starten mislukt')
    state.walkFix = {}
    persistWalk()
    walkClockTick()
    // De fix komt op de achtergrond binnen; de klok wacht daar niet op.
    captureFix(from, 'from')
    toast('Klok loopt — tik op Aankomst bij het volgende podium')
    return
  }

  if (act === 'walk-stop') {
    const to = (document.getElementById('walk-to') || {}).value || ''
    if (!to) return toast('Kies het podium waar je aankomt')
    const stopped = stopWalk(state.walk, to, Date.now())
    if (!stopped) return toast('Kies een ander podium dan waar je wegging')
    state.walk = stopped
    persistWalk()
    captureFix(to, 'to')
    return
  }

  if (act === 'walk-save') {
    const walk = state.walk
    const minutes = walk && walk.to ? measuredMinutes(walkSeconds(walk)) : null
    if (!walk || !walk.to || minutes == null) return toast('Geen geldige meting om te bewaren')
    // Het tijdstip van de meting is het startmoment van de klok; zonder bereik
    // kan het opslaan later gebeuren, maar de meting blijft die van toen.
    const measuredAt = walk.startedAt ? new Date(walk.startedAt).toISOString() : undefined
    const payload = { from: walk.from, to: walk.to, minutes, source: 'klok', measuredAt }
    const res = withoutNetwork() ? { error: 'Geen verbinding' } : await post('/api/route', payload)
    if (res && res.error) {
      // Zonder bereik gaat de meting de wachtrij in; de klok is dan klaar.
      if (!shouldRetry(res)) return toast(res.error)
      state.walk = null
      state.walkFix = {}
      persistWalk()
      enqueue(routeOp(payload))
      return toast('Geen bereik — de looptijd staat in de wachtrij en telt al mee')
    }
    state.walk = null
    state.walkPair = null
    persistWalk()
    await fetchState(true)
    toast(`Looptijd bewaard · ${placeName(walk.from)} ↔ ${placeName(walk.to)} ${minutes} min`)
    return
  }

  if (act === 'walk-gpx-save') {
    const gpx = state.gpx
    if (!gpx || gpx.seconds == null) return toast('Kies eerst een GPX-bestand')
    const from = (document.getElementById('gpx-from') || {}).value || ''
    const to = (document.getElementById('gpx-to') || {}).value || ''
    if (!from || !to || from === to) return toast('Kies het podium van vertrek en van aankomst')
    const payload = { from, to, seconds: gpx.seconds, meters: gpx.meters, startedAt: gpx.startedAt }
    state.gpx = null
    const res = withoutNetwork() ? { error: 'Geen verbinding' } : await post('/api/walks', payload)
    if (res && res.error) {
      // Offline importeren mag niet stil mislukken: de wandeling gaat dezelfde
      // wachtrij in als een beoordeling en telt lokaal al mee.
      if (!shouldRetry(res)) {
        render({ keepScroll: true })
        return toast(res.error)
      }
      enqueue(walkOp(payload))
      return toast('Geen bereik — de wandeling staat in de wachtrij en telt al mee')
    }
    await fetchState(true)
    // Hetzelfde bestand nog eens? Dan is er niets toegevoegd en niets overschreven.
    if (res.duplicate) return toast('Deze wandeling stond er al bij — niets dubbel geteld')
    toast(`Wandeling bewaard · ${res.minutes} min · ${kmText(gpx.meters)}`)
    return
  }

  if (act === 'walk-ask') {
    state.walkConfirm = Number(target.dataset.id) || null
    render({ keepScroll: true })
    return
  }

  if (act === 'walk-remove-cancel') {
    state.walkConfirm = null
    render({ keepScroll: true })
    return
  }

  if (act === 'walk-queue-drop') {
    const key = String(target.dataset.key || '')
    if (!key) return
    state.queue = dropOp(state.queue, key)
    persistQueue()
    applyQueueToState()
    render({ keepScroll: true })
    return toast('Uit de wachtrij gehaald')
  }

  if (act === 'walk-remove') {
    const id = Number(target.dataset.id)
    if (!id) return
    state.walkConfirm = null
    const res = withoutNetwork() ? { error: 'Geen verbinding' } : await post('/api/walks/remove', { id })
    if (res && res.error) {
      if (!shouldRetry(res)) return toast(res.error)
      enqueue(walkRemoveOp(id))
      return toast('Geen bereik — de wandeling gaat weg zodra er verbinding is')
    }
    await fetchState(true)
    toast(
      res.route === 'kaart'
        ? 'Wandeling weg — de overstap komt weer van de kaart'
        : res.route === 'gpx'
          ? 'Wandeling weg — een andere meting geldt nu'
          : 'Wandeling weg',
    )
    return
  }

  if (act === 'walk-gpx-cancel') {
    state.gpx = null
    render({ keepScroll: true })
    return
  }

  if (act === 'walk-cancel') {
    state.walk = null
    state.walkFix = {}
    persistWalk()
    render({ keepScroll: true })
    return
  }

  if (act === 'route-check') {
    const res = await fetch('/api/routes/check', { headers: { accept: 'application/json' } })
    if (!res.ok) return toast('Controle mislukt')
    const data = await res.json()
    state.routeCheck = data.rows || []
    render({ keepScroll: true })
    return
  }

  if (act === 'route-position') {
    const stage = target.dataset.stage
    const res = await post('/api/routes/position', { stage })
    if (!res || res.error) return toast(res && res.error ? res.error : 'Positie herijken mislukt')
    state.positionResult = res
    state.routeCheck = null
    state.scaleResult = null
    await fetchState(true)
    toast(res.changed === false ? `${stageName(stage)} stond al goed` : `Positie van ${stageName(stage)} herijkt`)
    return
  }

  if (act === 'route-calibrate') {
    const res = await post('/api/routes/calibrate', {})
    if (!res || res.error) return toast(res && res.error ? res.error : 'Herijken mislukt')
    state.scaleResult = res
    state.positionResult = null
    state.routeCheck = null
    await fetchState(true)
    toast(
      res.changed === false
        ? 'Kaart was al herijkt met deze metingen'
        : `Kaart herijkt ×${Number(res.scale).toFixed(3)}`,
    )
    return
  }

  if (act === 'tent-save' || act === 'tent-find') {
    const mode = act === 'tent-save' ? 'save' : 'find'
    state.tentBusy = mode
    render({ keepScroll: true })
    requestFix((fix, problem) => {
      if (!fix) {
        state.tentBusy = problem || 'failed'
        if (mode === 'find') state.tentFind = { kind: 'no-fix' }
        render({ keepScroll: true })
        return
      }
      if (mode === 'find') {
        const previous = state.tentFind && state.tentFind.meters
        state.tentFind = tentState({ tent: state.data.tent, fix, previousMeters: previous })
        state.tentBusy = null
        render({ keepScroll: true })
        return
      }
      saveTent(fix)
    })
    return
  }

  if (act === 'tent-remove') {
    state.tentFind = null
    const res = withoutNetwork() ? { error: 'Geen verbinding' } : await post('/api/tent', { remove: true })
    if (res && res.error) {
      if (!shouldRetry(res)) return toast(res.error)
      state.data.tent = null
      enqueue(tentOp({ remove: true }))
      return toast('Geen bereik — wissen gaat mee zodra er verbinding is')
    }
    state.data.tent = null
    await fetchState(true)
    render({ keepScroll: true })
    return toast('Tent gewist')
  }

  if (act === 'here-save') {
    const raw = (document.getElementById('here-choice') || {}).value || ''
    const here = raw === 'camping' ? 'camping' : String(raw)
    const res = withoutNetwork() ? { error: 'Geen verbinding' } : await post('/api/here', { here })
    if (res && res.error) {
      if (!shouldRetry(res)) return toast(res.error)
      if (state.data && state.data.me) state.data.me.here = here || null
      enqueue(hereOp(here))
      return toast('Geen bereik — je plek gaat mee zodra er verbinding is')
    }
    await fetchState(true)
    render({ keepScroll: true })
    toast(here === 'camping' ? 'Onthouden: je staat op de camping' : here ? `Onthouden: je staat bij ${placeName(here)}` : 'Plek gewist')
    return
  }

  if (act === 'spot-kind') {
    state.spotKind = target.dataset.kind || 'wc'
    render({ keepScroll: true })
    return
  }

  if (act === 'spot-place') {
    state.spotMode = !state.spotMode
    render({ keepScroll: true })
    const kind = spotKind(state.spotKind)
    if (state.spotMode) toast(`Tik op de kaart waar de ${kind ? kind.label : 'plek'} staat`)
    return
  }

  if (act === 'spot-cancel') {
    state.spotMode = false
    render({ keepScroll: true })
    return
  }

  // Een tik op de kaart telt alleen in de plaatsmodus; anders opent de link naar
  // de volledige afbeelding gewoon.
  if (act === 'map-tap') {
    if (!state.spotMode) return
    event.preventDefault()
    const map = state.data.map || {}
    const rect = target.getBoundingClientRect()
    if (!map.width || !rect.width || !rect.height) return toast('De kaart is nog niet geladen')
    const x = ((event.clientX - rect.left) / rect.width) * map.width
    const y = ((event.clientY - rect.top) / rect.height) * map.height
    if (!insideMap(x, y)) return toast('Die tik valt buiten de kaart')
    await saveSpot({ x, y })
    return
  }

  if (act === 'spot-ask') {
    state.spotConfirm = target.dataset.id || null
    render({ keepScroll: true })
    return
  }

  if (act === 'spot-remove-cancel') {
    state.spotConfirm = null
    render({ keepScroll: true })
    return
  }

  if (act === 'spot-remove') {
    const id = target.dataset.id || ''
    if (!id) return
    state.spotConfirm = null
    const res = withoutNetwork() ? { error: 'Geen verbinding' } : await post('/api/spots/remove', { id })
    if (res && res.error) {
      if (!shouldRetry(res)) {
        render({ keepScroll: true })
        return toast(res.error)
      }
      enqueue(spotRemoveOp(id))
      return toast('Geen bereik — de plek gaat weg zodra er verbinding is')
    }
    await fetchState(true)
    render({ keepScroll: true })
    return toast('Plek weggehaald')
  }

  if (act === 'route-save') {
    const from = (document.getElementById('route-from') || {}).value || ''
    const to = (document.getElementById('route-to') || {}).value || ''
    const meters = Number((document.getElementById('route-meters') || {}).value || 0)
    if (!from || !to || from === to) return toast('Kies twee verschillende podia')
    if (!meters) return toast('Vul de afstand in meter in')
    if (meters < 10 || meters > 3000) return toast('Afstand moet tussen 10 en 3000 meter zijn')
    const res = await post('/api/route', { from, to, meters })
    if (!res || res.error) return toast(res && res.error ? res.error : 'Niet opgeslagen')
    state.routeCheck = null
    state.scaleResult = null
    state.positionResult = null
    await fetchState(true)
    toast(`Afstand bewaard · ${walkMinutes(meters)} min lopen`)
    return
  }

  if (act === 'camping-save') {
    const inputs = [...document.querySelectorAll('input[data-camping]')]
    const changes = []
    for (const input of inputs) {
      const stageId = input.dataset.camping
      const raw = String(input.value || '').trim()
      if (!raw) continue
      const meters = Number(raw)
      if (!Number.isFinite(meters) || meters < 10 || meters > 3000) {
        return toast(`${stageName(stageId)}: afstand moet tussen 10 en 3000 meter zijn`)
      }
      const current = campingRoute(stageId)
      if (current && routeMeters(current) === meters) continue
      changes.push({ from: 'camping', to: stageId, meters })
    }
    if (!changes.length) return toast('Niets nieuws ingevuld')

    let saved = 0
    let queued = 0
    for (const payload of changes) {
      const res = withoutNetwork() ? { error: 'Geen verbinding' } : await post('/api/route', payload)
      if (res && !res.error) {
        saved += 1
        continue
      }
      if (!shouldRetry(res)) return toast(`${stageName(payload.to)}: ${(res && res.error) || 'niet opgeslagen'}`)
      enqueue(routeOp(payload))
      queued += 1
    }
    state.routeCheck = null
    state.scaleResult = null
    state.positionResult = null
    if (saved) await fetchState(true)
    if (queued) return toast(`${saved} bewaard, ${queued} in de wachtrij tot er bereik is`)
    return toast(saved === 1 ? 'Afstand bewaard' : `${saved} afstanden bewaard`)
  }

  if (act === 'tip-send') {
    const actId = target.dataset.id
    const input = document.getElementById('tip-input')
    const text = state.tipDraft && state.tipDraft.actId === actId ? state.tipDraft.text : input ? input.value : ''
    if (!text.trim()) return toast('Schrijf eerst een tip')
    const res = await post('/api/tip', { actId, message: text })
    if (!res || res.error) return toast(res && res.error ? res.error : 'Tip niet verstuurd')
    state.tipDraft = null
    await fetchState(true)
    toast(`Tip naar ${partnerName()} verstuurd`)
    return
  }

  if (act === 'tips-seen') {
    await post('/api/tip/read', {})
    await fetchState(true)
    toast('Gezien')
    return
  }

  if (act === 'share-app' || act === 'copy-invite') {
    const link = inviteLink()
    if (act === 'share-app' && navigator.share) {
      try {
        await navigator.share({
          title: 'Lowlands-planner',
          text: `Huiscode ${state.data.joinCode || ''}`,
          url: link,
        })
        return
      } catch (err) {
        if (err && err.name === 'AbortError') return
      }
    }
    const copied = await copyText(link)
    return toast(copied ? 'Link gekopieerd' : 'Delen lukte niet')
  }

  if (act === 'notify') {
    if (!('Notification' in window)) return toast('Deze browser kan geen meldingen tonen')
    const permission = await Notification.requestPermission()
    toast(permission === 'granted' ? 'Meldingen staan aan' : 'Meldingen niet toegestaan')
    render()
    return
  }

  if (act === 'news-filter') {
    state.newsFilter = target.dataset.filter
    render()
    return
  }

  if (act === 'news-form') {
    state.newsForm = !state.newsForm
    render()
    return
  }

  if (act === 'news-kind') {
    state.newsKind = target.dataset.kind
    for (const chip of document.querySelectorAll('[data-act="news-kind"]')) {
      chip.classList.toggle('active', chip.dataset.kind === state.newsKind)
    }
    return
  }

  if (act === 'news-add') {
    const draft = state.newsDraft
    if (!draft.title.trim()) return toast('Vul een titel in')
    state.busy = true
    const res = await post('/api/news', {
      title: draft.title,
      summary: draft.summary,
      kind: state.newsKind,
      publishedAt: draft.date,
      sourceUrl: draft.source,
      important: draft.alert,
    })
    state.busy = false
    if (!res || res.error) return toast(res && res.error ? res.error : 'Opslaan mislukt')
    state.newsForm = false
    state.newsDraft = { title: '', summary: '', date: todayISO(), source: '', alert: false }
    await fetchState(true)
    toast(draft.alert ? 'Opgeslagen en Guusje gewaarschuwd' : 'Nieuwsbericht opgeslagen')
    return
  }

  if (act === 'news-flag') {
    const id = target.dataset.id
    const important = target.dataset.important !== '1'
    const res = await post('/api/news/important', { id, important })
    if (!res || res.error) return toast(res && res.error ? res.error : 'Niet opgeslagen')
    await fetchState(true)
    toast(important ? 'Waarschuwing verstuurd' : 'Waarschuwing ingetrokken')
    return
  }

  if (act === 'weather-refresh') {
    weather.at = null
    weather.nextTry = 0
    await loadWeather(true)
    if (weather.error) toast(`Weer niet opgehaald (${weather.error})`)
    return
  }

  if (act === 'trains-refresh') {
    trains.nextTry = 0
    await loadTrains(true)
    if (trains.error) toast(`Treintijden niet opgehaald (${trains.error})`)
    return
  }

  if (act === 'ticket-ics') {
    const official = officialSale()
    // De bron gaat mee de afspraak in, zodat je later nog weet waar de datum
    // vandaan kwam.
    const ics = official
      ? saleIcs({
          date: official.date,
          time: official.time,
          url: (official.source && official.source.link) || '',
          source: official.source && official.source.label ? `Bron: ${official.source.label}.` : '',
        })
      : ''
    if (!ics) return toast('Geen bevestigde datum om in de agenda te zetten')
    downloadText(icsFilename(official.date), ics, 'text/calendar;charset=utf-8')
    return toast(
      official.time ? 'In je agenda gezet — alarm 1 uur en 10 minuten vooraf' : 'De verkoopdag staat in je agenda',
    )
  }

  if (act === 'news-refresh') {
    // Eerst echt kijken of de nieuwsbron iets nieuws over Lowlands heeft, en dan
    // de gedeelde staat verversen (wat de ander toevoegde zie je dan ook).
    const res = await post('/api/news/refresh', {})
    await fetchState(true)
    if (!res) return toast('Vernieuwen mislukt')
    // Een bron die antwoordt met een blokkade- of foutpagina is geen "niets
    // nieuws": dat staat erbij, ook als een andere bron wel iets opleverde.
    const messages = []
    if (res.added) messages.push(`${res.added} nieuw bericht${res.added === 1 ? '' : 'en'} opgehaald`)
    for (const source of res.sources || []) if (source.error) messages.push(source.error)
    if (!messages.length && res.error) messages.push(res.error)
    if (!messages.length && state.offline) messages.push('Geen verbinding — je ziet het laatst opgehaalde nieuws')
    if (!messages.length) {
      messages.push(`Geen nieuw Lowlands-nieuws bij de bron${res.checked ? ` (${res.checked} berichten bekeken)` : ''}`)
    }
    toast(messages.join(' — '))
    return
  }

  if (act === 'wish-add') {
    const name = String(state.wishDraft || '').trim()
    if (!name) return toast('Vul een artiest in')
    const genreEl = document.getElementById('wish-genre')
    const genre = (genreEl && genreEl.value) || state.wishGenre || ''
    // De id komt van hier, zodat een wens die offline blijft staan dezelfde id
    // houdt als hij later verzonden wordt.
    const wish = { id: `wish-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, name, genre }
    state.wishDraft = ''
    state.wishGenre = ''
    const res = await post('/api/wish', wish)
    if (!res || res.error) {
      if (shouldRetry(res)) {
        enqueue(wishAddOp(wish))
        toast('Offline bewaard — gaat mee zodra je weer bereik hebt')
        return
      }
      state.wishDraft = name
      state.wishGenre = genre
      render()
      return toast(res && res.error ? res.error : 'Niet opgeslagen')
    }
    if (res.duplicate) toast('Die stond al op je wenslijst')
    await fetchState(true)
    return
  }

  if (act === 'wish-remove') {
    const id = target.dataset.id
    if (!id) return
    const res = await post('/api/wish/remove', { id })
    if (!res || res.error) {
      if (shouldRetry(res)) {
        enqueue(wishRemoveOp(id))
        toast('Offline weggehaald — gaat mee zodra je weer bereik hebt')
        return
      }
      return toast(res && res.error ? res.error : 'Niet weggehaald')
    }
    await fetchState(true)
    return
  }

  // De balk bovenaan brengt je naar de wenslijst op de artiestentab, ook als je
  // op een andere tab stond.
  if (act === 'wishes') {
    state.wishlistOpen = true
    if (state.tab !== 'artiesten') {
      state.prev = state.tab
      state.tab = 'artiesten'
      pushUi()
    }
    state.sheetActId = null
    render()
    window.scrollTo({ top: 0 })
    return
  }

  if (act === 'news-seen') {
    const ids = (state.data.newsAlerts || []).filter((a) => a.isNew).map((a) => Number(a.id))
    if (!ids.length) return
    await post('/api/news/seen', { upTo: Math.max(...ids) })
    await fetchState(true)
    toast('Gezien')
    return
  }

  if (act === 'open') {
    const actId = target.dataset.id
    state.sheetActId = actId
    state.prev = state.tab
    pushUi()
    state.noteDraft = null
    state.tipDraft = null
    for (const tip of state.data.tips || []) {
      if (tip.act_id === actId && tip.to_user === state.data.me.id && !tip.read_at) tip.read_at = new Date().toISOString()
    }
    render()
    post('/api/tip/read', { actId })
    return
  }

  if (act === 'back') {
    if (history.state && history.state.ll27 && history.state.prev) {
      history.back()
      return
    }
    state.sheetActId = null
    state.tab = 'dashboard'
    state.prev = null
    render()
    window.scrollTo({ top: 0 })
    return
  }

  if (act === 'close-sheet') {
    // Het paneel is een eigen geschiedenisstap: terug sluit hem, en de
    // terugknop blijft daarna bij de juiste tab uitkomen.
    if (history.state && history.state.ll27 && history.state.act) {
      history.back()
      return
    }
    state.sheetActId = null
    render()
    return
  }

  if (act === 'rate') {
    const actId = target.dataset.id
    const score = Number(target.dataset.score)
    await saveRating(actId, score)
    return
  }

  if (act === 'pick-name') {
    const input = document.getElementById('join-name')
    if (input) input.value = target.dataset.name
    return
  }

  if (act === 'join') {
    const code = (document.getElementById('join-code') || {}).value || ''
    const name = (document.getElementById('join-name') || {}).value || ''
    await doJoin(code, name)
    return
  }

  if (act === 'seen') {
    const ids = (state.data.changes || []).filter((c) => c.isNew).map((c) => Number(c.id))
    if (!ids.length) return
    await post('/api/changes/seen', { upTo: Math.max(...ids) })
    toast('Wijzigingen gemarkeerd als gelezen')
    await fetchState(true)
    return
  }

  if (act === 'rename') {
    const name = prompt('Je naam', state.data.me.name)
    if (!name) return
    await post('/api/profile', { name })
    await fetchState(true)
    toast('Naam bijgewerkt')
    return
  }

  if (act === 'import-mode') {
    state.importMode = target.dataset.mode
    state.preview = null
    render()
    return
  }

  if (act === 'import-edition') {
    state.importEdition = target.dataset.edition
    render()
    return
  }

  if (act === 'switch-edition') {
    const edition = target.dataset.edition
    const option = editionOption(edition)
    const now = state.data.festival.edition
    const question =
      now && now !== edition
        ? `Doorgaan naar ${option ? option.name : edition}? De ${now}-planning blijft bewaard en je kunt altijd terug.`
        : null
    if (question && !confirm(question)) return
    state.busy = true
    const res = await post('/api/edition', { edition })
    state.busy = false
    if (!res || res.error) return toast(res && res.error ? res.error : 'Wisselen mislukt')
    state.importEdition = edition
    state.preview = null
    state.day = 1
    await fetchState()
    toast(`Nu in ${option ? option.name : edition}`)
    return
  }

  if (act === 'dismiss-switch') {
    const res = await post('/api/edition', { dismissSwitch: true })
    if (!res || res.error) return toast('Niet opgeslagen — probeer opnieuw')
    await fetchState(true)
    toast('Vraag komt terug zodra er meer namen zijn')
    return
  }

  if (act === 'preview') {
    const text = (document.getElementById('program-input') || {}).value || ''
    if (!text.trim()) return toast('Plak eerst de programmering')
    state.busy = true
    const res = await post('/api/program/preview', {
      text,
      edition: state.importEdition || undefined,
      mode: state.importMode,
    })
    state.busy = false
    if (!res || res.error) return toast(res && res.error ? res.error : 'Controle mislukt')
    state.preview = res
    render()
    return
  }

  if (act === 'apply') {
    const text = (document.getElementById('program-input') || {}).value || ''
    if (!text.trim()) return toast('Plak eerst de programmering')
    const res = await post('/api/program/apply', {
      text,
      edition: state.importEdition || undefined,
      mode: state.importMode,
    })
    if (!res || res.error) return toast(res && res.error ? res.error : 'Toepassen mislukt')
    state.preview = null
    toast(`Bijgewerkt: ${res.counts.added} nieuw, ${res.counts.changed} gewijzigd, ${res.counts.removed} weg`)
    await fetchState(true)
    state.tab = 'instellingen'
    render()
    return
  }
})

// Een gekozen GPX-bestand meteen uitlezen: tijd en afstand, geen spoor.
document.addEventListener('change', async (event) => {
  // Een genre kiezen bij een bestaande wens (of bijstellen). Dezelfde route als
  // toevoegen, met de id van de wens: de server werkt die bij.
  if (event.target.dataset && event.target.dataset.act === 'wish-genre') {
    const { id, name } = event.target.dataset
    const genre = event.target.value || ''
    if (!id) return
    const res = await post('/api/wish', { id, name: name || '', genre })
    if (!res || res.error) {
      if (shouldRetry(res)) {
        enqueue(wishAddOp({ id, name: name || '', genre }))
        toast('Offline bewaard — gaat mee zodra je weer bereik hebt')
        return
      }
      toast(res && res.error ? res.error : 'Niet opgeslagen')
      await fetchState(true)
      return
    }
    await fetchState(true)
    return
  }
  if (event.target.id === 'wish-genre') {
    state.wishGenre = event.target.value || ''
    return
  }
  if (event.target.id !== 'walk-gpx') return
  const file = event.target.files && event.target.files[0]
  if (!file) return
  let parsed = null
  try {
    parsed = parseGpx(await file.text())
  } catch {
    parsed = null
  }
  state.gpx =
    parsed && parsed.seconds != null
      ? { name: file.name, ...parsed }
      : {
          name: file.name,
          error: parsed
            ? 'Dit bestand heeft geen tijdsstempels, dus er is geen looptijd uit te halen.'
            : 'Geen gps-punten in dit bestand. Van een activiteit zonder gps maakt Strava geen bruikbare GPX.',
        }
  render({ keepScroll: true })
})

const NEWS_DRAFT_FIELDS = { 'news-title': 'title', 'news-summary': 'summary', 'news-date': 'date', 'news-source': 'source' }
// De velden van het formulier waarmee je een eigen paklijstitem aanpast; het
// `input`-event dekt ook de keuzelijst, dus één regel voor alle drie.
const PACKING_EDIT_FIELDS = { 'packing-edit-label': 'label', 'packing-edit-group': 'group', 'packing-edit-note': 'note' }

document.addEventListener('input', (event) => {
  if (event.target.id === 'route-meters') {
    const hint = document.getElementById('route-walk')
    const meters = Number(event.target.value)
    if (hint) {
      hint.textContent = meters > 0
        ? `${meters} meter ≈ ${walkMinutes(meters)} min lopen bij ${WALK_KMH} km/u`
        : `Vul de afstand in meter in; de app rekent met ${WALK_KMH} km/u, dus ongeveer 50 meter per minuut.`
    }
    return
  }
  const field = NEWS_DRAFT_FIELDS[event.target.id]
  if (field) {
    state.newsDraft[field] = event.target.value
    return
  }
  if (event.target.id === 'wish-name') {
    state.wishDraft = event.target.value
    return
  }
  if (event.target.id === 'packing-new') {
    state.packingDraft.label = event.target.value
    return
  }
  if (event.target.id === 'packing-search') {
    state.packingQuery = event.target.value
    render({ keepScroll: true })
    return
  }
  const editField = PACKING_EDIT_FIELDS[event.target.id]
  if (editField && state.packingItemEdit) {
    state.packingItemEdit[editField] = event.target.value
    return
  }
  // De naam van een plek blijft in de state staan, zodat hij niet verdwijnt
  // zodra je op "Plaats op de kaart" tikt (dat tekent de kaart opnieuw).
  if (event.target.id === 'spot-name') {
    state.spotName = event.target.value
    return
  }
  if (event.target.id === 'note-input' && state.sheetActId) {
    state.noteDraft = { actId: state.sheetActId, text: event.target.value }
    return
  }
  if (event.target.id === 'tip-input' && state.sheetActId) {
    state.tipDraft = { actId: state.sheetActId, text: event.target.value }
    return
  }
  if (event.target.id === 'search') {
    state.query = event.target.value
    const main = document.querySelector('main')
    const scroll = window.scrollY
    render()
    window.scrollTo({ top: scroll })
  }
})

document.addEventListener('change', async (event) => {
  if (event.target.id === 'news-alert') state.newsDraft.alert = Boolean(event.target.checked)
  if (event.target.id === 'packing-group') {
    state.packingDraft.group = event.target.value
    return
  }
  if (event.target.id === 'packing-for') {
    state.packingDraft.for = event.target.value
    return
  }
  if (event.target.dataset.act === 'packing-scope') {
    const item = packingList().find((entry) => entry.id === event.target.dataset.id)
    if (!item) return
    const value = event.target.value
    let scope = 'shared'
    let owner = null
    if (value === 'both') scope = 'both'
    else if (value.startsWith('owner:')) {
      scope = 'owner'
      owner = value.slice(6)
    }
    if (scope === 'owner' && !owner) return
    await savePackingMeta(item, { scope, owner })
    return
  }
  if (event.target.dataset.act === 'packing-owner') {
    const item = packingList().find((entry) => entry.id === event.target.dataset.id)
    if (!item) return
    await savePackingMeta(item, { scope: item.scope, owner: event.target.value || null })
    return
  }
  if (event.target.id === 'kind-filter') {
    state.kindFilter = event.target.value
    render()
  }
  if (event.target.id === 'art-day') {
    state.artDay = event.target.value
    render({ keepScroll: true })
  }
  if (event.target.id === 'art-stage') {
    state.artStage = event.target.value
    render({ keepScroll: true })
  }
  if (event.target.id === 'spot-ref') {
    state.spotRef = event.target.value
    render({ keepScroll: true })
  }
})

/* --------------------------- offline-wachtrij ----------------------------- */

function loadQueue() {
  try {
    const raw = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]')
    if (!Array.isArray(raw)) return []
    return raw.filter((op) => op && op.type && op.url && op.key && op.payload)
  } catch {
    return []
  }
}

function persistQueue() {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(state.queue))
  } catch {}
}

function enqueue(op) {
  state.queue = upsertOp(state.queue, op)
  persistQueue()
  applyQueueToState()
  render()
}

// Wat nog niet verzonden is, moet je wel zien: leg de lokale invoer over de
// serverstand heen tot de wachtrij leeg is.
function applyQueueToState() {
  const me = state.data && state.data.me
  if (!me) return
  for (const op of state.queue) {
    const actId = op.payload.actId
    if (op.type === 'rating') {
      const rows = state.data.ratings || (state.data.ratings = [])
      const mine = (r) => r.user_id === me.id && r.act_id === actId
      if (Number(op.payload.score) === 0) state.data.ratings = rows.filter((r) => !mine(r))
      else {
        const row = rows.find(mine)
        if (row) row.score = Number(op.payload.score)
        else rows.push({ user_id: me.id, act_id: actId, score: Number(op.payload.score), note: null, updated_at: op.at })
      }
    }
    if (op.type === 'choice') {
      const rows = state.data.choices || (state.data.choices = [])
      const mine = (r) => r.user_id === me.id && r.act_id === actId
      if (!op.payload.status) state.data.choices = rows.filter((r) => !mine(r))
      else {
        const row = rows.find(mine)
        if (row) row.status = op.payload.status
        else rows.push({ user_id: me.id, act_id: actId, status: op.payload.status })
      }
    }
    if (op.type === 'note') {
      const rows = state.data.notes || (state.data.notes = [])
      const mine = (r) => r.user_id === me.id && r.act_id === actId
      const text = String(op.payload.note || '')
      if (!text.trim()) state.data.notes = rows.filter((r) => !mine(r))
      else {
        const row = rows.find(mine)
        if (row) row.note = text
        else rows.push({ user_id: me.id, act_id: actId, note: text })
      }
    }
  }

  // Wandelingen en klokmetingen uit de wachtrij tellen meteen mee: zonder
  // bereik zie je zo je totalen en je overstappen, ook al is er nog niets
  // verzonden. De rijen met `pending` zijn precies die van de wachtrij.
  const pending = pendingWalks(state.queue)
  if (pending.length || (state.data.walks || []).some((w) => w.pending)) {
    state.data.walks = (state.data.walks || []).filter((w) => !w.pending).concat(pending)
  }
  for (const op of state.queue) {
    if (op.type === 'tent') {
      state.data.tent = op.payload && op.payload.remove ? null : { ...op.payload, pending: true }
    }
    if (op.type === 'here' && state.data.me) {
      state.data.me.here = op.payload.here || null
    }
    if (op.type === 'walk-remove') {
      state.data.walks = (state.data.walks || []).filter((w) => String(w.id) !== String(op.payload.id))
    }
    // Een plek die offline op de kaart is gezet staat er meteen, met een
    // "wachtrij"-label; een offline verwijderde plek is meteen weg.
    if (op.type === 'spot') {
      const spots = state.data.spots || (state.data.spots = [])
      if (!spots.some((s) => s.id === op.payload.id)) {
        spots.push({ ...op.payload, created_at: op.at, pending: true })
      }
    }
    if (op.type === 'spot-remove') {
      state.data.spots = (state.data.spots || []).filter((s) => String(s.id) !== String(op.payload.id))
    }
    // Een wens die zonder bereik is gezet staat er meteen, met een
    // wachtrij-label; een offline weggehaalde wens is meteen weg.
    if (op.type === 'wish') {
      const wishes = state.data.wishes || (state.data.wishes = [])
      const row = wishes.find((wish) => String(wish.id) === String(op.payload.id))
      if (row) {
        row.name = op.payload.name
        row.genre = op.payload.genre || null
      } else {
        wishes.push({
          id: op.payload.id,
          user_id: me.id,
          name: op.payload.name,
          genre: op.payload.genre || null,
          created_at: op.at,
          pending: true,
        })
      }
    }
    if (op.type === 'wish-remove') {
      state.data.wishes = (state.data.wishes || []).filter((wish) => String(wish.id) !== String(op.payload.id))
    }
    if (op.type === 'route') {
      const id = [op.payload.from, op.payload.to].sort().join('|')
      const minutes = Math.max(1, Math.round(Number(op.payload.minutes) || 0))
      const rows = state.data.routes || (state.data.routes = [])
      const row = rows.find((r) => r.id === id)
      if (row) {
        row.minutes = minutes
        row.meters = minutes * 50
        row.source = 'klok'
      } else {
        rows.push({
          id,
          from_stage: op.payload.from,
          to_stage: op.payload.to,
          minutes,
          meters: minutes * 50,
          source: 'klok',
        })
      }
    }
  }
}

// Een paklijst-regel die de server heeft aangenomen ook lokaal bijwerken. Lukt
// de verversing daarna niet (bereik net weg), dan blijft het item toch staan of
// weg, in plaats van te wisselen zodra de wachtrij leeg is.
function rememberPackingSend(op) {
  const rows = state.data && state.data.packing
  if (!rows) return
  if (op.type === 'packing-add') {
    if (rows.some((row) => String(row.id) === String(op.payload.id))) return
    rows.push({
      id: op.payload.id,
      edition: '2027',
      group_label: op.payload.group,
      label: op.payload.label,
      sort: Number.MAX_SAFE_INTEGER,
      checked: 0,
      checked_by: null,
      checked_at: null,
      custom: 1,
      scope: op.payload.scope || 'shared',
      owner_id: op.payload.owner || null,
      buy: 0,
      checks: [],
    })
    return
  }
  if (op.type === 'packing-remove') {
    state.data.packing = rows.filter((row) => String(row.id) !== String(op.payload.id))
    return
  }
  if (op.type === 'packing-restore') {
    state.data.packingTrash = (state.data.packingTrash || []).filter(
      (row) => String(row.id) !== String(op.payload.id),
    )
    if (rows.some((row) => String(row.id) === String(op.payload.id))) return
    const info = op.item || {}
    rows.push({
      id: op.payload.id,
      edition: '2027',
      group_label: info.group_label || '',
      label: info.label || 'Item',
      note: info.note || null,
      sort: info.sort === undefined || info.sort === null ? Number.MAX_SAFE_INTEGER : Number(info.sort),
      checked: info.checked ? 1 : 0,
      checked_by: info.checked_by || null,
      checked_at: info.checked_at || null,
      custom: info.custom ? 1 : 0,
      scope: info.scope || 'shared',
      owner_id: info.owner_id || null,
      buy: info.buy ? 1 : 0,
      checks: [],
    })
    return
  }
  const row = rows.find((entry) => String(entry.id) === String(op.payload.id))
  if (!row) return
  if (op.type === 'packing-meta') {
    applyPackingMeta(row, op.payload, state.data.users || [])
    return
  }
  if (op.type === 'packing') {
    applyPackingCheck(row, op.payload, state.data.me, state.data.users || [])
  }
}

// Wegschrijven zodra het kan, oudste eerst. Stopt bij de eerste storing: dan
// blijft de rest in de wachtrij staan voor de volgende poging.
async function flushQueue() {
  if (state.flushing || !state.queue.length) return false
  if (!state.data || !state.data.me) return false
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false
  state.flushing = true
  let sent = 0
  try {
    for (const op of [...state.queue]) {
      const res = await post(op.url, op.payload)
      if (res && res.error && shouldRetry(res)) break
      if (res && !res.error) rememberPackingSend(op)
      state.queue = dropOp(state.queue, op.key)
      persistQueue()
      sent += 1
    }
  } finally {
    state.flushing = false
  }
  if (sent) {
    await fetchState(true)
    render({ keepScroll: true })
  }
  return Boolean(sent)
}

function queueChip() {
  const { count } = queueSummary(state.queue)
  if (!count) return ''
  return `<button class="queue-badge" data-act="queue-flush" aria-label="${count} nog niet verzonden" title="Nog niet verzonden — tik om te proberen">${count}<span>⏳</span></button>`
}

async function saveRating(actId, score) {
  const userId = state.data.me.id
  const existing = (state.data.ratings || []).find((r) => r.user_id === userId && r.act_id === actId)
  if (score === 0) {
    state.data.ratings = (state.data.ratings || []).filter((r) => !(r.user_id === userId && r.act_id === actId))
  } else if (existing) {
    existing.score = score
  } else {
    state.data.ratings.push({ user_id: userId, act_id: actId, score, note: null, updated_at: new Date().toISOString() })
  }
  render()

  const res = await post('/api/rating', { actId, score })
  if (!res || res.error) {
    if (shouldRetry(res)) {
      enqueue({ type: 'rating', key: `rating:${actId}`, url: '/api/rating', payload: { actId, score } })
      toast('Op dit toestel bewaard — gaat mee zodra je bereik hebt')
      return
    }
    toast(res && res.error ? res.error : 'Niet opgeslagen')
    await fetchState(true)
    return
  }
  localStorage.setItem('ll27:state', JSON.stringify(state.data))
  if (score >= 4) toast('Opgeslagen')
}

async function doJoin(code, name) {
  const res = await post('/api/join', { code, name })
  if (!res || res.error) {
    const el = document.getElementById('join-error')
    if (el) el.textContent = res && res.error ? res.error : 'Deelnemen mislukt'
    return
  }
  await fetchState()
  toast('Welkom bij de planner')
}

function withoutNetwork() {
  return typeof navigator !== 'undefined' && navigator.onLine === false
}

async function post(url, payload) {
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload || {}),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) return { error: data.error || 'Server error (' + res.status + ')' }
    return data
  } catch {
    return { error: 'Geen verbinding' }
  }
}
