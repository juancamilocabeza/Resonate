import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

const source = await readFile(new URL('../js/ui.js', import.meta.url), 'utf8')
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8')
const themeCss = await readFile(new URL('../styles/theme.css', import.meta.url), 'utf8')
const computeInsetsSource = source.match(/function computeOverlayInsets\([\s\S]*?\n}\n/)
const applyInsetsSource = source.match(/function applyOverlayInsetVars\([\s\S]*?\n}\n/)
const setSearchInsetsSource = source.match(/function setSearchPanelInsets\([\s\S]*?\n}\n/)
const setBodyUiStateSource = source.match(/function setBodyUiState\([\s\S]*?\n}\n/)
const setSearchActiveSource = source.match(/function setSearchActive\([\s\S]*?\n}\n/)
assert.ok(computeInsetsSource, 'computeOverlayInsets should exist in ui.js')
assert.ok(applyInsetsSource, 'applyOverlayInsetVars should exist in ui.js')
assert.ok(setSearchInsetsSource, 'setSearchPanelInsets should exist in ui.js')
assert.ok(setBodyUiStateSource, 'setBodyUiState should exist in ui.js')
assert.ok(setSearchActiveSource, 'setSearchActive should exist in ui.js')

const input = {
  getBoundingClientRect: () => ({ bottom: 200 })
}
const viewport = {
  vpTop: 0,
  vpHeight: 800,
  layoutHeight: 800,
  bottomInset: 0
}

const context = {
  elements: {
    searchResults: { classList: { contains: () => true } },
    searchInput: input
  },
  document: {
    documentElement: {
      style: {
        setProperty(name, value) { this[name] = value }
      }
    },
    querySelector: () => null
  },
  getViewportMetrics: () => viewport
}
vm.createContext(context)
vm.runInContext(
  `${computeInsetsSource[0]}\n${applyInsetsSource[0]}\n${setSearchInsetsSource[0]}\nthis.setSearchPanelInsets = setSearchPanelInsets`,
  context
)

context.setSearchPanelInsets()
assert.equal(context.document.documentElement.style['--search-panel-top'], '210px')
assert.equal(context.document.documentElement.style['--search-panel-bottom'], '10px')

const withoutFooter = context.computeOverlayInsets({
  inputEl: input,
  metrics: viewport,
  gapPx: 10
})
assert.ok(800 - withoutFooter.topPx - withoutFooter.bottomPx > 500)

const footer = {
  classList: { contains: name => name === 'footer' },
  offsetHeight: 40,
  getBoundingClientRect: () => ({ top: 740, height: 40 })
}
const withFooter = context.computeOverlayInsets({
  inputEl: input,
  anchorEl: footer,
  metrics: viewport,
  gapPx: 10
})
assert.equal(withFooter.bottomPx, 70)

const playerAttributes = new Map()
const bodyClasses = new Set()
const searchStateContext = {
  document: {
    body: {
      classList: {
        toggle(name, enabled) {
          if (enabled) bodyClasses.add(name)
          else bodyClasses.delete(name)
        }
      }
    }
  },
  elements: {
    mainPlayerSection: {
      setAttribute(name, value) { playerAttributes.set(name, value) },
      removeAttribute(name) { playerAttributes.delete(name) }
    }
  }
}
vm.createContext(searchStateContext)
vm.runInContext(
  `${setBodyUiStateSource[0]}\n${setSearchActiveSource[0]}\nthis.setSearchActive = setSearchActive`,
  searchStateContext
)

searchStateContext.setSearchActive(true)
assert.equal(bodyClasses.has('search-active'), true)
assert.equal(playerAttributes.get('aria-hidden'), 'true')
assert.equal(playerAttributes.has('inert'), true)
searchStateContext.setSearchActive(false)
assert.equal(bodyClasses.has('search-active'), false)
assert.equal(playerAttributes.get('aria-hidden'), 'false')
assert.equal(playerAttributes.has('inert'), false)

assert.match(html, /viewport-fit=cover, interactive-widget=resizes-content/)
assert.match(html, /id="search-input"[\s\S]*?role="combobox"[\s\S]*?aria-controls="search-suggestions-listbox"/)
assert.match(html, /id="search-suggestions-listbox"[^>]*role="listbox"/)
assert.match(themeCss, /\.search-results\.active\s*\{[^}]*background-color:\s*var\(--theme-surface\)/)
assert.match(themeCss, /body\.search-active \.search-results-list\s*\{[^}]*overflow-y:\s*auto/)
assert.match(themeCss, /body\.search-active \.main-player-section\s*\{[^}]*transform:\s*translateY\(calc\(100% \+ 24px\)\)[^}]*opacity:\s*0[^}]*pointer-events:\s*none/s)
assert.match(themeCss, /transform 220ms cubic-bezier\(0\.4, 0, 0\.2, 1\),\s*opacity 180ms ease/)
assert.match(themeCss, /body\.search-active \.search-results-list\s*\{[^}]*padding-bottom:\s*calc\(16px \+ env\(safe-area-inset-bottom\)\)/s)
assert.match(themeCss, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.main-player-section[\s\S]*?transition:\s*none/)

function readThemeTokens(themeName) {
  const selector = themeName === 'night'
    ? /:root,\s*\[data-theme="night"\][^{]*\{([^}]+)\}/
    : new RegExp(`\\[data-theme="${themeName}"\\][^{]*\\{([^}]+)\\}`)
  const block = themeCss.match(selector)
  assert.ok(block, `Expected ${themeName} theme tokens`)
  const token = name => {
    const match = block[1].match(new RegExp(`${name}:\\s*(#[\\da-fA-F]{3,6});`))
    assert.ok(match, `Expected ${name} in ${themeName} theme`)
    return match[1]
  }
  return { surface: token('--theme-surface'), text: token('--theme-text-primary') }
}

function luminance(hexColor) {
  const value = hexColor.slice(1)
  const rgb = value.length === 3
    ? value.split('').map(channel => parseInt(channel + channel, 16))
    : value.match(/.{2}/g).map(channel => parseInt(channel, 16))
  const channels = rgb.map(channel => {
    const normalized = channel / 255
    return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
}

for (const themeName of ['night', 'day', 'eco']) {
  const { surface, text } = readThemeTokens(themeName)
  const values = [luminance(surface), luminance(text)].sort((a, b) => b - a)
  const contrastRatio = (values[0] + 0.05) / (values[1] + 0.05)
  assert.ok(contrastRatio >= 4.5, `${themeName} search text contrast is ${contrastRatio.toFixed(2)}:1`)
}

console.log('Search panel layout tests passed')
console.log('Search overlay accessibility and contrast tests passed')
