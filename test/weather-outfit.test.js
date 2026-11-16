import test from 'node:test'
import assert from 'node:assert/strict'
import { outfitPlan, outfitSvg, outfitCaption, weatherOutfitHtml } from '../public/weather-outfit.js'

test('de kleding volgt de cijfers van die dag', () => {
  const warm = outfitPlan({ max: 27, min: 15, rainChance: 10, uv: 6.4 })
  assert.deepEqual(
    [warm.tee, warm.shorts, warm.dress, warm.sunglasses, warm.cap],
    [true, true, true, true, true],
    'warm en zonnig: t-shirt, korte broek, jurkje, zonnebril en petje',
  )
  assert.deepEqual([warm.raincoat, warm.boots, warm.mud, warm.hoodie], [false, false, false, false])
  assert.deepEqual(warm.him, ['t-shirt', 'korte broek', 'sportschoenen', 'zonnebril', 'petje'])
  assert.deepEqual(warm.her, ['jurkje', 'sportschoenen', 'zonnebril'])

  const wet = outfitPlan({ max: 23, rainChance: 78, uv: 3.1 })
  assert.deepEqual([wet.raincoat, wet.boots, wet.mud, wet.longTrousers], [true, true, true, false])
  assert.equal(wet.sunglasses, false, 'met de capuchon op geen zonnebril')
  assert.ok(wet.him.includes('regentjas met capuchon'))
  assert.ok(wet.him.includes('waterdichte schoenen'))
  assert.ok(wet.him.includes('korte broek'), 'de temperatuur bepaalt de broek, ook in de regen')
  assert.ok(wet.her.includes('jurkje'))

  const wetCool = outfitPlan({ max: 17, rainChance: 70, uv: 2 })
  assert.deepEqual([wetCool.raincoat, wetCool.longTrousers], [true, true], 'koud en nat: lange broek')

  const showers = outfitPlan({ max: 21, rainChance: 35, uv: 2.4 })
  assert.equal(showers.raincoat, true, 'vanaf 30% kans een regenjas')
  assert.equal(showers.boots, false, 'waterdichte schoenen pas vanaf 60%')
  assert.equal(showers.mud, true, 'nat gras geeft modder')

  const dryCool = outfitPlan({ max: 17, rainChance: 10, uv: 2 })
  assert.deepEqual([dryCool.hoodie, dryCool.longTrousers, dryCool.trainers], [true, true, true])
  assert.equal(dryCool.cap, false)
  assert.equal(dryCool.sunglasses, false)
})

test('zonder cijfers verzint de tekening geen kleding', () => {
  const empty = outfitPlan({})
  assert.deepEqual(empty.him, ['sportschoenen'], 'alleen wat altijd geldt: schoenen')
  assert.deepEqual(empty.her, ['sportschoenen'])
  assert.equal(empty.raincoat || empty.hoodie || empty.tee || empty.dress || empty.mud, false)
})

test('de tekening toont twee personen in de kleding van die dag', () => {
  const wet = outfitPlan({ max: 23, rainChance: 78, uv: 3.1 })
  const svg = outfitSvg(wet)
  assert.equal((svg.match(/class="figure"/g) || []).length, 2, 'een man en een jonge vrouw')
  assert.match(svg, /aria-label="Eric en Guusje/)
  assert.match(svg, /#5a4227/, 'modder op schoenen en broek')
  assert.equal((svg.match(/class="boot"/g) || []).length, 4, 'waterdichte laarzen: twee per persoon')
  assert.doesNotMatch(svg, /class="trainer"/)
  assert.match(svg, /#1b1b24/, 'elke vorm heeft een zwarte inktlijn, zoals in een strip')
  assert.match(svg, /fill="#ffffff",|fill="#ffffff" /, 'grote witte ogen')

  const warm = outfitPlan({ max: 27, rainChance: 10, uv: 6.4 })
  const warmSvg = outfitSvg(warm)
  assert.equal((warmSvg.match(/class="trainer"/g) || []).length, 4, 'sportschoenen')
  assert.doesNotMatch(warmSvg, /#5a4227/, 'droog: geen modder')
  assert.match(warmSvg, /#151a22/, 'zonnebril')
  assert.doesNotMatch(warmSvg, /fill="#ffffff" stroke/, 'achter een zonnebril geen ogen')
  assert.match(warmSvg, /#ef7ba3/, 'het jurkje van Guusje')
  assert.match(warmSvg, /#3a2a21/, 'het haar van Eric')

  const caption = outfitCaption(wet)
  assert.match(caption, /^Eric: regentjas met capuchon/)
  assert.match(caption, /Guusje: regenjas met capuchon/)
  assert.match(caption, /modder van het natte gras/)

  const html = weatherOutfitHtml({ max: 23, rainChance: 78, uv: 3.1, wind: 22 })
  assert.match(html, /<figure class="weather-outfit">/)
  assert.match(html, /capuchon op en je paraplu thuis laten/, 'harde wind komt erbij')
})
