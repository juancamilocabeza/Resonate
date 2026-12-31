import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

const source = await readFile(new URL('../js/ui.js', import.meta.url), 'utf8')
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8')
const themeCss = await readFile(new URL('../styles/theme.css', import.meta.url), 'utf8')
const computeInsetsSource = source.match(/function computeOverlayInsets\([\s\S]*?\n}\n/)
const applyInsetsSource = source.match(/function applyOverlayInsetVars\([\s\S]*?\n}\n/)
const setSearchInsetsSource = source.match(/function setSearchPanelInsets\([\s\S]*?\n}\n/)
const setSearchActiveSource = source.match(/function setSearchActiveState\(isActive\) \{[\s\S]*?\n\}/)
const editableTargetSource = source.match(/function isEditableTarget\(target\) \{[\s\S]*?\n\}/)
const desktopShortcutsSource = source.match(/function initializeDesktopShortcutsOnce\(\) \{[\s\S]*?\n\}/)
assert.ok(computeInsetsSource, 'computeOverlayInsets should exist in ui.js')
assert.ok(applyInsetsSource, 'applyOverlayInsetVars should exist in ui.js')
assert.ok(setSearchInsetsSource, 'setSearchPanelInsets should exist in ui.js')
assert.ok(setSearchActiveSource, 'setSearchActiveState should exist in ui.js')
assert.ok(editableTargetSource, 'isEditableTarget should exist in ui.js')
assert.ok(desktopShortcutsSource, 'initializeDesktopShortcutsOnce should exist in ui.js')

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

assert.match(html, /viewport-fit=cover, interactive-widget=resizes-content/)
assert.match(html, /id="search-input"[\s\S]*?role="combobox"[\s\S]*?aria-controls="search-suggestions-listbox"/)
assert.match(html, /<div class="search-input-wrapper">[\s\S]*?id="search-input"[\s\S]*?<button id="search-clear" class="search-clear-btn"/)
assert.match(html, /<div class="search-input-wrapper">[\s\S]*?id="resontes-filter"[\s\S]*?<button id="resontes-clear" class="search-clear-btn"/)
assert.match(html, /id="search-suggestions-listbox"[^>]*role="listbox"/)
assert.match(themeCss, /\.search-results\.active\s*\{[^}]*background-color:\s*var\(--theme-surface\)/)
assert.match(themeCss, /body\.search-active \.search-results-list\s*\{[^}]*overflow-y:\s*auto/)
assert.match(themeCss, /body\.search-active \.main-player-section\s*\{[^}]*transform:\s*translateY\(calc\(100% \+ 24px\)\)[^}]*opacity:\s*0/s)
assert.match(themeCss, /body\.search-active \.search-results-list\s*\{[^}]*padding-bottom:\s*calc\(16px \+ env\(safe-area-inset-bottom\)\)/)
assert.match(themeCss, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.main-player-section\s*\{[^}]*transition:\s*none/)
assert.doesNotMatch(themeCss, /body\.search-active \.main-player-section\s*\{[^}]*display:\s*none/s)
assert.match(source, /searchSection\.addEventListener\('focusin',\s*\(\) => activateSearchOverlay\(\)\)/)
assert.match(source, /searchSection\.addEventListener\('pointerdown',\s*\(\) => activateSearchOverlay\(\)\)/)
assert.match(
  source,
  /input\.value = '';\s*isCleaning = false;\s*updateSearchClearButton\(\);[\s\S]*?showHistoryPanel/,
  'clearing the search field must release its internal cleanup guard'
)
assert.match(
  source,
  /if \(currentQuery === ''\) \{\s*isCleaning = true;\s*showHistoryPanel\(\);\s*isCleaning = false;\s*return;/,
  'empty search input state must not leave the controller cleaning'
)
assert.match(
  source,
  /input\.addEventListener\('paste',[\s\S]*?cancelSearchForQueryChange\(currentQuery\);[\s\S]*?scheduleSearchWithDebounce\(currentQuery, input\)/,
  'pasted search text must cancel stale work and schedule the latest query'
)
assert.doesNotMatch(
  source,
  /input\.addEventListener\(['"]search['"]/,
  'native search events must not blur the input during incremental edits'
)
assert.match(source, /input\.addEventListener\('keydown',\s*\(e\) => \{[\s\S]*?if \(e\.key === 'Enter'\)/)

const player = {
  attributes: {},
  calls: [],
  setAttribute(name, value) {
    this.calls.push(`aria-hidden:${value}`)
    this.attributes[name] = value
  },
  contains(element) { return element === focusedPlayButton },
  inert: false
}
const focusedPlayButton = {
  blur() {
    activeStateContext.document.activeElement = null
    player.calls.push('blur')
  }
}
const activeClasses = new Set()
const activeStateContext = {
  elements: { mainPlayerSection: player },
  document: {
    activeElement: focusedPlayButton,
    body: {
      classList: {
        toggle(name, enabled) {
          if (enabled) activeClasses.add(name)
          else activeClasses.delete(name)
        }
      }
    }
  }
}
vm.createContext(activeStateContext)
vm.runInContext(`${setSearchActiveSource[0]}\nthis.setSearchActiveState = setSearchActiveState`, activeStateContext)
activeStateContext.setSearchActiveState(true)
assert.ok(activeClasses.has('search-active'))
assert.equal(player.attributes['aria-hidden'], 'true')
assert.equal(player.inert, true)
assert.equal(activeStateContext.document.activeElement, null)
assert.deepEqual(player.calls, ['blur', 'aria-hidden:true'])
activeStateContext.setSearchActiveState(false)
assert.ok(!activeClasses.has('search-active'))
assert.equal(player.attributes['aria-hidden'], 'false')
assert.equal(player.inert, false)
assert.doesNotMatch(setSearchActiveSource[0], /audio|playTrack|loadTrack|currentTime|pushState/)

const shortcutListeners = {}
const shortcutDocument = { activeElement: null }
const shortcutContext = {
  window: { __resonateDesktopShortcutsBound: false },
  document: {
    ...shortcutDocument,
    addEventListener(name, listener) {
      shortcutListeners[name] = listener
    }
  },
  isDesktopExperience: () => true,
  state: { searchActive: true },
  elements: { resontesList: null },
  hideSearchResults() {
    throw new Error('Global shortcuts must not close search from an editable target')
  }
}
vm.createContext(shortcutContext)
vm.runInContext(
  `${editableTargetSource[0]}\n${desktopShortcutsSource[0]}\ninitializeDesktopShortcutsOnce()`,
  shortcutContext
)
for (const target of [
  { tagName: 'INPUT' },
  { tagName: 'TEXTAREA' },
  { tagName: 'SELECT' },
  {
    tagName: 'SPAN',
    closest: selector => selector === '[contenteditable="true"]' ? {} : null
  }
]) {
  let prevented = false
  shortcutListeners.keydown({
    key: 'Escape',
    target,
    preventDefault() { prevented = true }
  })
  assert.equal(prevented, false, 'global shortcuts should ignore editable targets')
}
shortcutContext.document.activeElement = { tagName: 'INPUT' }
let activeInputPrevented = false
shortcutListeners.keydown({
  key: 'Escape',
  target: { tagName: 'BODY' },
  preventDefault() { activeInputPrevented = true }
})
assert.equal(activeInputPrevented, false, 'global shortcuts should ignore an editable activeElement')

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
