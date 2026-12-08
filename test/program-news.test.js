import test from 'node:test'
import assert from 'node:assert/strict'
import { isLowlandsSource, isProgramNews } from '../public/program-news.js'

const official = (title, summary = '') => ({
  title,
  summary,
  kind: 'nieuws',
  source_label: 'lowlands.nl, 20 augustus 2027',
  source_url: 'https://lowlands.nl/updates/voorbeeld/',
})

test('alleen lowlands.nl zelf is de officiële bron', () => {
  assert.equal(isLowlandsSource(official('Bericht')), true)
  assert.equal(isLowlandsSource({ source_label: 'Festileaks, 20 augustus 2027' }), false)
  assert.equal(isLowlandsSource({ source_url: 'https://www.lowlands.nl/updates/x/' }), true)
  assert.equal(isLowlandsSource({ source_url: 'https://festileaks.com/x' }), false)
  assert.equal(isLowlandsSource(null), false)
})

test('afzeggingen, verzettingen en nieuwe namen van lowlands.nl horen erbij', () => {
  assert.equal(isProgramNews(official('Twee acts zeggen af voor Lowlands 2027')), true)
  assert.equal(isProgramNews(official('Tijdschema zaterdag aangepast')), true)
  assert.equal(isProgramNews(official('Bericht', 'De aanvangstijd van het optreden is verplaatst.')), true)
  assert.equal(isProgramNews(official('Nieuwe namen voor de Bravo')), true)
  assert.equal(isProgramNews(official('Programma-onderdeel gaat niet door')), true)
})

test('kaartverkoop, aftermovie en algemeen nieuws van lowlands.nl horen er niet bij', () => {
  assert.equal(isProgramNews(official('Kaartverkoop Lowlands 2027 begint zaterdag', 'Tickets via Ticketmaster.')), false)
  assert.equal(isProgramNews(official('De aftermovie van 2027', 'Een terugblik op het weekend.')), false)
  assert.equal(isProgramNews(official('Kamperen op Lowlands', 'Alles over de camping.')), false)
  assert.equal(isProgramNews(official('Stagevacature LL27')), false)
  assert.equal(isProgramNews({}), false)
  assert.equal(isProgramNews(null), false)
})

test('een officieel bericht dat een act uit de line-up noemt telt mee', () => {
  const names = ['Nothing But Thieves', 'Amyl and the Sniffers']
  assert.equal(isProgramNews(official('Nothing But Thieves: nieuwe single'), names), true)
  assert.equal(isProgramNews(official('Bericht', 'Amyl and the Sniffers in het nieuws.'), names), true)
  assert.equal(isProgramNews(official('Bericht', 'Geen artiest hier.'), names), false)
  // Korte namen zouden te veel ruis geven.
  assert.equal(isProgramNews(official('Bericht'), ['Antoon']), false)
})

test('nieuws van een andere bron over een ander festival blijft buiten het programmablok', () => {
  const coachella = {
    title: 'Coachella 2027: Dua Lipa, Tame Impala en SZA als headliners',
    summary: '',
    source_label: 'Billboard, 11 november 2026',
    source_url: 'https://www.billboard.com/music/coachella-2027/',
  }
  assert.equal(isProgramNews(coachella, ['Dua Lipa', 'Tame Impala']), false)
  const pinkpop = {
    title: 'Pinkpop 2027 maakt de line-up bekend',
    summary: '',
    source_label: 'Festileaks, 26 oktober 2026',
    source_url: 'https://festileaks.com/pinkpop-2027/',
  }
  assert.equal(isProgramNews(pinkpop), false)
})
