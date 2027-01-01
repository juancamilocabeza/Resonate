import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const root = new URL('../', import.meta.url)
const [tokens, themes, components, html, manifest] = await Promise.all([
  readFile(new URL('src/styles/m3-tokens.css', root), 'utf8'),
  readFile(new URL('styles/theme.css', root), 'utf8'),
  readFile(new URL('src/styles/m3-components.css', root), 'utf8'),
  readFile(new URL('index.html', root), 'utf8'),
  readFile(new URL('manifest.json', root), 'utf8')
])

for (const name of [
  'surface',
  'surface-dim',
  'surface-bright',
  'surface-container-lowest',
  'surface-container-low',
  'surface-container',
  'surface-container-high',
  'surface-container-highest',
  'on-surface',
  'on-surface-variant',
  'primary',
  'on-primary',
  'primary-container',
  'on-primary-container',
  'secondary-container',
  'on-secondary-container',
  'outline',
  'outline-variant'
]) {
  assert.match(themes, new RegExp(`--md-sys-color-${name}:\\s*#[\\da-fA-F]{6};`), `${name} role should be mapped`)
}

for (const size of [
  'display-large', 'display-medium', 'display-small',
  'headline-large', 'headline-medium', 'headline-small',
  'title-large', 'title-medium', 'title-small',
  'body-large', 'body-medium', 'body-small',
  'label-large', 'label-medium', 'label-small'
]) {
  assert.match(tokens, new RegExp(`--md-sys-typescale-${size}:\\s*[\\d.]+rem;`))
}

assert.match(tokens, /--md-sys-shape-corner-extra-large:\s*28px;/)
assert.match(tokens, /--md-touch-target-min:\s*48px;/)
assert.match(tokens, /--md-sys-motion-spatial-default:/)
assert.match(tokens, /--md-sys-motion-effects:/)
assert.match(components, /#app :is\(button, \[role="button"\]\)\s*\{[^}]*min-width: var\(--md-touch-target-min\)/)
assert.match(components, /\.search-input-wrapper:focus-within\s*\{[^}]*border-width: 2px;/)
assert.match(components, /\.search-input-wrapper\s*\{[^}]*padding-inline:\s*0;/)
assert.match(components, /#app \.search-input:focus\s*\{[^}]*box-shadow: none;[^}]*outline: none !important;/)
assert.match(components, /body\.search-active \.search-section/)
assert.match(components, /\.main-player-section \.controls button:not\(\.play-btn\):not\(\.play-btn-favorite\)[\s\S]*?min-width: var\(--md-comp-icon-button-size\)/)
assert.match(components, /\.progress-bar\[role="slider"\]::after[\s\S]*?inset: -21px 0;/)
assert.match(components, /@media \(prefers-reduced-motion: reduce\)/)
assert.match(html, /id="search-input"/)
assert.match(html, /<audio id="audio"/)

const parsedManifest = JSON.parse(manifest)
assert.equal(parsedManifest.display, 'standalone')
assert.equal(parsedManifest.theme_color, '#121316')
assert.equal(parsedManifest.background_color, '#121316')

function colorChannels (value) {
  const hex = value.slice(1)
  return hex.match(/.{2}/g).map(channel => parseInt(channel, 16) / 255)
}

function luminance (value) {
  const [red, green, blue] = colorChannels(value).map(channel =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  )
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

function contrast (first, second) {
  const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a)
  return (lighter + 0.05) / (darker + 0.05)
}

for (const [themeName, selector] of [
  ['night', /:root,\s*\[data-theme="night"\][^{]*\{([^}]+)\}/],
  ['day', /\[data-theme="day"\][^{]*\{([^}]+)\}/],
  ['eco', /\[data-theme="eco"\][^{]*\{([^}]+)\}/]
]) {
  const block = themes.match(selector)
  assert.ok(block, `${themeName} token block should exist`)
  const get = name => {
    const match = block[1].match(new RegExp(`--md-sys-color-${name}:\\s*(#[\\da-fA-F]{6});`))
    assert.ok(match, `${themeName} should define ${name}`)
    return match[1]
  }
  assert.ok(contrast(get('on-surface'), get('surface')) >= 4.5, `${themeName} surface text contrast`)
  assert.ok(contrast(get('on-surface-variant'), get('surface')) >= 4.5, `${themeName} secondary text contrast`)
  assert.ok(contrast(get('on-primary'), get('primary')) >= 4.5, `${themeName} primary text contrast`)
  assert.ok(contrast(get('on-primary-container'), get('primary-container')) >= 4.5, `${themeName} primary container contrast`)
  assert.ok(contrast(get('on-secondary-container'), get('secondary-container')) >= 4.5, `${themeName} secondary container contrast`)
  for (const surface of [
    'surface',
    'surface-dim',
    'surface-bright',
    'surface-container-lowest',
    'surface-container-low',
    'surface-container',
    'surface-container-high',
    'surface-container-highest'
  ]) {
    assert.ok(contrast(get('outline-variant'), get(surface)) >= 3, `${themeName} outline contrast on ${surface}`)
  }
}

assert.match(themes, /--md-sys-color-surface: #000000;/)
assert.match(themes, /--md-sys-color-surface-container-lowest: #000000;/)
assert.match(themes, /--md-sys-color-primary: #00ff88;/)

console.log('Material Design 3 token and contrast tests passed')
