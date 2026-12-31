import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

const source = await readFile(new URL('../js/ui.js', import.meta.url), 'utf8')
const initializationSource = await readFile(new URL('../js/initialization.js', import.meta.url), 'utf8')
const html = await readFile(new URL('../index.html', import.meta.url), 'utf8')
const themeCss = await readFile(new URL('../styles/theme.css', import.meta.url), 'utf8')
const playerViewCss = await readFile(new URL('../css/player-view.css', import.meta.url), 'utf8')
const desktopCss = await readFile(new URL('../css/desktop-workspace.css', import.meta.url), 'utf8')
const desktopSource = await readFile(new URL('../js/desktop-workspace.js', import.meta.url), 'utf8')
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
assert.equal((html.match(/id="search-input"/g) || []).length, 1, 'desktop workspace must preserve the existing search input node')
assert.match(html, /<div class="search-input-wrapper">[\s\S]*?id="search-input"[\s\S]*?<button id="search-clear" class="search-clear-btn"/)
assert.match(html, /<div class="search-input-wrapper">[\s\S]*?id="resontes-filter"[\s\S]*?<button id="resontes-clear" class="search-clear-btn"/)
assert.match(html, /id="search-suggestions-listbox"[^>]*role="listbox"/)
assert.match(themeCss, /\.search-results\.active\s*\{[^}]*background-color:\s*var\(--theme-surface\)/)
assert.match(themeCss, /body\.search-active \.search-results-list\s*\{[^}]*overflow-y:\s*auto/)
assert.match(themeCss, /body\.search-active \.search-results-list\s*\{[^}]*padding-bottom:\s*calc\(16px \+ env\(safe-area-inset-bottom\)\)/)
assert.doesNotMatch(playerViewCss, /\.app \.main-player-section\s*\{\s*display:\s*none !important;/)
assert.match(playerViewCss, /body\.search-active \.main-player-section\s*\{[^}]*position:\s*fixed;/)
assert.match(themeCss, /body\.search-active \.search-section,[\s\S]*?bottom:\s*calc\(var\(--persistent-player-height,\s*160px\)\s*\+\s*var\(--vv-bottom-inset,\s*0px\)\s*\+\s*8px\)/)
assert.match(source, /searchSection\.addEventListener\('focusin',\s*\(\) => activateSearchOverlay\(\)\)/)
assert.match(source, /searchSection\.addEventListener\('pointerdown',\s*\(\) => activateSearchOverlay\(\)\)/)
assert.match(
  initializationSource,
  /const clickedInsideSearch =[\s\S]*?searchSection\.contains\(target\)/,
  'clicks retargeted to the search section while it becomes a mobile overlay must not close search'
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
assert.equal(player.attributes['aria-hidden'], undefined)
assert.equal(player.inert, false)
assert.equal(activeStateContext.document.activeElement, focusedPlayButton)
assert.deepEqual(player.calls, [])
activeStateContext.setSearchActiveState(false)
assert.ok(!activeClasses.has('search-active'))
assert.equal(player.attributes['aria-hidden'], undefined)
assert.equal(player.inert, false)
assert.doesNotMatch(setSearchActiveSource[0], /audio|playTrack|loadTrack|currentTime|pushState/)
assert.match(html, /id="desktop-queue-panel"[^>]*hidden/)
assert.match(html, /id="card-ctx-queue"[^>]*hidden/)
assert.match(html, /<nav class="desktop-rail"/)
assert.match(desktopCss, /@media \(min-width: 840px\)/)
assert.match(desktopCss, /@media \(min-width: 840px\) and \(pointer: fine\)/)
assert.match(desktopCss, /\.search-results-list \.content-card \.card-media\s*\{\s*display:\s*contents/)
assert.match(desktopCss, /body\.queue-panel-open \.content-layout\s*\{[^}]*grid-template-columns/)
assert.match(desktopCss, /:focus-visible\s*\{[^}]*outline:\s*3px solid var\(--theme-accent\)/)
assert.match(desktopSource, /addEventListener\('contextmenu'/)
assert.match(desktopSource, /addEventListener\('pointerdown'/)
assert.match(desktopSource, /window\.documentPictureInPicture/)
assert.match(source, /resonate:queue-add-request/)
assert.match(desktopSource, /target\?\.isContentEditable/)
assert.doesNotMatch(desktopSource, /\.innerHTML\s*=/, 'desktop interactions must not reconstruct search markup')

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
  return {
    surface: token('--theme-surface'),
    text: token('--theme-text-primary'),
    outline: token('--md-sys-color-outline-variant')
  }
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
  const { surface, text, outline } = readThemeTokens(themeName)
  const values = [luminance(surface), luminance(text)].sort((a, b) => b - a)
  const contrastRatio = (values[0] + 0.05) / (values[1] + 0.05)
  assert.ok(contrastRatio >= 4.5, `${themeName} search text contrast is ${contrastRatio.toFixed(2)}:1`)
  const outlineValues = [luminance(surface), luminance(outline)].sort((a, b) => b - a)
  const outlineContrast = (outlineValues[0] + 0.05) / (outlineValues[1] + 0.05)
  assert.ok(outlineContrast >= 3, `${themeName} desktop borders contrast is ${outlineContrast.toFixed(2)}:1`)
}

console.log('Search panel layout tests passed')
console.log('Search overlay accessibility and contrast tests passed')
