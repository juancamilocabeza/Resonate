import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

const source = await readFile(new URL('../src/services/ViewportKeyboardAdapter.js', import.meta.url), 'utf8')
const queuedFrames = []
const windowListeners = {}
const viewportListeners = {}
const cssProperties = {}
const subscribers = []
const windowMock = {
  innerHeight: 800,
  requestAnimationFrame(callback) {
    queuedFrames.push(callback)
    return queuedFrames.length
  },
  addEventListener(name, callback) {
    windowListeners[name] = callback
  },
  dispatchEvent() {},
  visualViewport: {
    height: 400,
    offsetTop: 50,
    addEventListener(name, callback) {
      viewportListeners[name] = callback
    }
  }
}
const context = {
  window: windowMock,
  document: {
    documentElement: {
      clientHeight: 800,
      style: {
        setProperty(name, value) {
          cssProperties[name] = value
        }
      }
    }
  },
  CustomEvent: class CustomEvent {
    constructor(type, options) {
      this.type = type
      this.detail = options.detail
    }
  }
}

vm.runInNewContext(source, context)
queuedFrames.shift()()

assert.equal(cssProperties['--vvh'], '400px')
assert.equal(cssProperties['--vv-top'], '50px')
assert.equal(cssProperties['--keyboard-inset'], '350px')
assert.equal(cssProperties['--vv-bottom-inset'], '350px')

windowMock.subscribeViewportKeyboard(metrics => subscribers.push(metrics))
viewportListeners.resize()
viewportListeners.scroll()
assert.equal(queuedFrames.length, 1, 'viewport events should be coalesced into one animation frame')
queuedFrames.shift()()
assert.equal(subscribers.length, 1)
assert.equal(subscribers[0].keyboardInset, 350)

console.log('Viewport keyboard adapter tests passed')
