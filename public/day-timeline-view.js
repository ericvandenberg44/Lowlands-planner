// De dagtijdlijn als html: de gekozen optredens op tijd, met de loopstukken
// ertussen. Wat er tussen twee optredens staat komt uit dayplan.js (de regels);
// hier staat alleen de vorm. De app en de voorbeeldpagina gebruiken allebei deze
// module, zodat de preview laat zien wat de app echt tekent.
import { dayTimeline } from './dayplan.js'

// Escapen hoort bij het tekenen, niet bij de afnemer: de app en de voorbeeldpagina
// hoeven geen eigen esc mee te geven.
function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

// In een loopstuk is de korte naam genoeg: "via de ingang · 2 metingen", niet de
// hele uitleg van de plek.
function shortPlace(name) {
  return name.startsWith('de ingang') ? 'de ingang' : name.startsWith('de tent') ? 'de tent' : name
}

const METEN_BUTTON = '<button class="btn ghost" data-act="tab" data-tab="plattegrond">meten</button>'

export function dayTimelineHtml({ acts, routes, rowOf, placeName, metenButton }) {
  const list = Array.isArray(acts) ? acts : []
  if (!list.length) {
    return '<div class="empty">Nog geen keuzes op deze dag. Tik op een artiest en kies met wie je gaat.</div>'
  }
  const steps = dayTimeline({ acts: list, routes: routes || [] })
  const untimed = list.filter((act) => act.start_min == null)
  // Eén keuze is enkelvoud: "1 keuze heeft nog geen tijd en staat er niet in".
  const note = untimed.length
    ? `<div class="plan-leg unknown">${
        untimed.length === 1
          ? '1 keuze heeft nog geen tijd en staat daarom niet in de tijdlijn'
          : `${untimed.length} keuzes hebben nog geen tijd en staan daarom niet in de tijdlijn`
      }: ${untimed.map((act) => esc(act.name)).join(', ')}</div>`
    : ''
  const options = { placeName, metenButton: metenButton == null ? METEN_BUTTON : metenButton }
  return `<div class="timeline">${steps
    .map((step) => (step.kind === 'act' ? rowOf(step.act) : planLegHtml(step, options)))
    .join('')}</div>${note}`
}

// Het loopstuk tussen twee optredens. Zonder bekende afstand staat er geen tijd
// maar de afstand die nog mist, met de weg om hem te meten — geen geschat
// kwartier, want dan zou de hele tijdlijn op een aanname rusten.
function planLegHtml(step, { placeName, metenButton }) {
  if (step.kind === 'same') return '<div class="plan-leg same">zelfde podium · geen overstap nodig</div>'
  if (step.kind === 'overlap') return '<div class="plan-leg bad">deze twee overlappen — kies er één</div>'
  if (step.kind === 'unknown-end') return '<div class="plan-leg unknown">eindtijd ontbreekt, dus geen overstap te berekenen</div>'
  if (step.kind === 'unknown-stage') {
    // Alleen de kanten die we kennen: geen pijl naar een lege plek.
    const known = [step.from, step.to].filter(Boolean).map((place) => esc(placeName(place)))
    return `<div class="plan-leg unknown">podium onbekend${
      known.length ? ` (${known.join(' → ')})` : ''
    } · dus geen looptijd</div>`
  }
  if (step.kind === 'unknown') {
    return `<div class="plan-leg unknown">${esc(placeName(step.from))} → ${esc(
      placeName(step.to),
    )} · afstand onbekend — ${metenButton}</div>`
  }
  const path = step.path
  const via =
    path && path.via && path.via.length
      ? ` via ${esc(path.via.map((place) => shortPlace(placeName(place))).join(' en '))} · ${path.measures} metingen`
      : ''
  const walk = `${step.travel} min lopen${via} (${routeHopLabels(path)})`
  const tag = planLegTag(path)
  if (step.kind === 'late')
    return `<div class="plan-leg bad">${tag}${step.gap} min overstap, ${walk} — ${-step.slack} min te laat</div>`
  if (step.kind === 'tight')
    return `<div class="plan-leg tight">${tag}${step.gap} min overstap, ${walk} — ${step.slack} min speling</div>`
  return `<div class="plan-leg ok">${tag}${step.gap} min overstap, ${walk} — ${step.slack} min speling</div>`
}

// Hoe de metingen achter een route heten: één meting is "met de klok", een som
// via een tussenplek noemt alle herkomsten die erin zitten.
function routeHopLabels(path) {
  const names = (path && path.hops ? path.hops : []).map((hop) =>
    hop.source === 'klok'
      ? 'met de klok'
      : hop.source === 'gpx'
        ? 'uit je gps'
        : hop.source === 'kaart'
          ? 'van de kaart'
          : hop.source === 'mediaan'
            ? `mediaan van ${hop.measures || 2} metingen`
            : 'zelf ingevuld',
  )
  return [...new Set(names)].join(' + ')
}

// Het etiket dat zegt waar de tijd vandaan komt: één eigen meting (gemeten), een
// som via een tussenplek (via), of alleen de kaartafstand (kaart).
function planLegTag(path) {
  if (!path) return ''
  if (path.kind === 'via') return '<span class="tag plan-tag via">via</span>'
  if ((path.hops || []).some((hop) => hop.source === 'kaart')) return '<span class="tag plan-tag kaart">kaart</span>'
  return '<span class="tag plan-tag gemeten">gemeten</span>'
}
