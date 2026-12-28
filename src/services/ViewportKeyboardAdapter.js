(() => {
  const subscribers = new Set()
  let frameId = 0

  function readMetrics() {
    const viewport = window.visualViewport
    const layoutHeight = Math.max(
      window.innerHeight || 0,
      document.documentElement.clientHeight || 0
    )
    const height = Math.max(0, viewport ? viewport.height : layoutHeight)
    const offsetTop = Math.max(0, viewport ? viewport.offsetTop : 0)
    const keyboardInset = Math.max(0, layoutHeight - height - offsetTop)

    return { height, layoutHeight, offsetTop, keyboardInset }
  }

  function update() {
    frameId = 0
    const metrics = readMetrics()
    const root = document.documentElement
    root.style.setProperty('--vvh', `${Math.round(metrics.height)}px`)
    root.style.setProperty('--vv-top', `${Math.round(metrics.offsetTop)}px`)
    root.style.setProperty('--keyboard-inset', `${Math.round(metrics.keyboardInset)}px`)
    root.style.setProperty('--vv-bottom-inset', `${Math.round(metrics.keyboardInset)}px`)

    subscribers.forEach(subscriber => subscriber(metrics))
    window.dispatchEvent(new CustomEvent('resonate:viewport-keyboard', { detail: metrics }))
  }

  function scheduleUpdate() {
    if (frameId) return
    frameId = window.requestAnimationFrame(update)
  }

  function subscribe(subscriber) {
    if (typeof subscriber !== 'function') {
      throw new TypeError('Viewport keyboard subscriber must be a function')
    }
    subscribers.add(subscriber)
    return () => subscribers.delete(subscriber)
  }

  window.getViewportKeyboardMetrics = readMetrics
  window.subscribeViewportKeyboard = subscribe
  window.requestViewportKeyboardUpdate = scheduleUpdate

  window.addEventListener('resize', scheduleUpdate, { passive: true })
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', scheduleUpdate, { passive: true })
    window.visualViewport.addEventListener('scroll', scheduleUpdate, { passive: true })
  }
  scheduleUpdate()
})()
