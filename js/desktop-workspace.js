import { QueueList } from './QueueList.js'

const queuePanel = document.getElementById('desktop-queue-panel')
const queueToggle = document.querySelector('[data-workspace-action="queue"]')
const queueListElement = document.getElementById('desktop-queue-list')
const queueCount = document.getElementById('desktop-queue-count')
const queueSummary = document.getElementById('desktop-queue-summary')
const searchInput = document.getElementById('search-input')
const workspaceStatus = document.getElementById('desktop-workspace-status')
const desktopMedia = window.matchMedia('(min-width: 840px)')

if (queuePanel && queueToggle && queueListElement) {
  const queueList = new QueueList(queueListElement, queueSummary)
  window.desktopQueueList = queueList

  const updateQueue = () => {
    queueList.render()
    const count = Array.isArray(window.state?.playbackQueue)
      ? window.state.playbackQueue.length
      : 0
    queueCount.textContent = String(count)
    queueToggle.setAttribute('aria-label', `Show play queue, ${count} tracks`)
    queueSummary.textContent = `${count} ${count === 1 ? 'track' : 'tracks'} in queue`
  }

  const closePanelsOnResize = event => {
    if (event.matches) return
    closeContextMenu()
    setQueueOpen(false)
  }
  if (typeof desktopMedia.addEventListener === 'function') {
    desktopMedia.addEventListener('change', closePanelsOnResize)
  } else {
    desktopMedia.addListener(closePanelsOnResize)
  }

  const collectionObserver = new MutationObserver(() => {
    if (
      document.body.classList.contains('favorites-embedded-open') ||
      document.body.classList.contains('resontes-open')
    ) setQueueOpen(false)
  })
  collectionObserver.observe(document.body, {
    attributes: true,
    attributeFilter: ['class']
  })

  const setQueueOpen = (open, restoreFocus = false) => {
    queuePanel.hidden = !open
    document.body.classList.toggle('queue-panel-open', open)
    queueToggle.setAttribute('aria-expanded', String(open))
    if (open) updateQueue()
    else if (restoreFocus) queueToggle.focus()
  }

  document.querySelectorAll('[data-workspace-action]').forEach(button => {
    button.addEventListener('click', () => {
      if (desktopMedia.matches) {
        const action = button.dataset.workspaceAction
        if (action === 'search') {
          searchInput?.focus({ preventScroll: true })
        } else if (action === 'queue') {
          if (
            queuePanel.hidden &&
            (document.body.classList.contains('favorites-embedded-open') ||
              document.body.classList.contains('resontes-open'))
          ) {
            workspaceStatus.textContent = 'Close the open collection before showing the queue.'
            return
          }
          setQueueOpen(queuePanel.hidden)
        } else if (action === 'resontes') {
          document.getElementById('header-resontes-btn')?.click()
        } else if (action === 'playlists') {
          document.getElementById('playlists-toggle')?.click()
        }
      }
    })
  })

  queueListElement.addEventListener('click', event => {
    if (event.target.closest('button')) return
    const item = event.target.closest('[data-queue-index]')
    if (!item) return
    const index = Number(item.dataset.queueIndex)
    queueList.reorder(index, 0)
    if (typeof window.playNext === 'function') {
      Promise.resolve(window.playNext()).catch(() => {
        queueSummary.textContent = 'Could not play that track. Try again.'
      })
    }
  })

  window.addEventListener('resonate:queue-updated', updateQueue)
  updateQueue()

  const menu = document.createElement('div')
  menu.className = 'desktop-context-menu'
  menu.id = 'desktop-context-menu'
  menu.setAttribute('role', 'menu')
  menu.setAttribute('aria-label', 'Track actions')
  menu.hidden = true
  document.body.appendChild(menu)

  let contextTarget = null

  const closeContextMenu = (restoreFocus = false) => {
    if (menu.hidden) return
    menu.hidden = true
    menu.replaceChildren()
    if (restoreFocus) contextTarget?.focus?.()
    contextTarget = null
  }

  const addMenuAction = (label, action) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.setAttribute('role', 'menuitem')
    button.textContent = label
    button.addEventListener('click', () => {
      closeContextMenu()
      action()
    })
    menu.appendChild(button)
  }

  const showContextMenu = (event, target, actions) => {
    event.preventDefault()
    closeContextMenu()
    contextTarget = target
    actions.forEach(([label, action]) => addMenuAction(label, action))
    menu.hidden = false
    const left = Math.min(event.clientX, window.innerWidth - menu.offsetWidth - 8)
    const top = Math.min(event.clientY, window.innerHeight - menu.offsetHeight - 8)
    menu.style.left = `${Math.max(8, left)}px`
    menu.style.top = `${Math.max(8, top)}px`
    menu.querySelector('button')?.focus()
  }

  const dispatchQueueUpdate = () => {
    window.dispatchEvent(new CustomEvent('resonate:queue-updated', {
      detail: { count: window.state?.playbackQueue?.length || 0 }
    }))
  }

  const queueTrack = (track, atFront) => {
    if (!track || !Array.isArray(window.state?.playbackQueue)) return false
    let normalized
    try {
      normalized = window.TrackNormalizer?.normalizeTrack
        ? window.TrackNormalizer.normalizeTrack(track, {
            trackIndex: window.state.playbackQueue.length
          })
        : track
    } catch (error) {
      window.logger?.warn?.('Could not normalize a search result for the playback queue', error)
      return false
    }
    if (!normalized || (!normalized.url && !normalized.identifier)) return false
    if (atFront) window.state.playbackQueue.unshift(normalized)
    else window.state.playbackQueue.push(normalized)
    dispatchQueueUpdate()
    return true
  }

  const searchFor = value => {
    if (!searchInput || !value) return
    searchInput.value = value
    searchInput.dispatchEvent(new Event('input', { bubbles: true }))
    searchInput.focus({ preventScroll: true })
  }

  window.addEventListener('resonate:queue-add-request', event => {
    const request = event.detail
    if (!request || request.context !== 'search') return
    if (queueTrack(request.track, false)) {
      workspaceStatus.textContent = `${request.title || 'Track'} added to the queue.`
    } else {
      workspaceStatus.textContent = 'This result cannot be added to the queue.'
    }
  })

  document.addEventListener('contextmenu', event => {
    if (!desktopMedia.matches) return

    const queuedItem = event.target.closest('#desktop-queue-list [data-queue-index]')
    if (queuedItem) {
      const index = Number(queuedItem.dataset.queueIndex)
      const queue = window.state?.playbackQueue || []
      const track = queue[index]
      const title = track?.title || track?.name || 'track'
      showContextMenu(event, queuedItem, [
        ['Play now', () => {
          queueList.reorder(index, 0)
          if (typeof window.playNext === 'function') {
            Promise.resolve(window.playNext()).catch(() => {
              queueSummary.textContent = `Could not play ${title}. Try again.`
            })
          }
        }],
        ['Play next', () => queueList.reorder(index, 0)],
        ['Remove from queue', () => queueList.remove(index)]
      ])
      return
    }

    const card = event.target.closest('.content-card')
    const trackData = card?.resonateTrackData
    if (!card || !trackData || card.dataset.context !== 'search') return

    const { item, title, creator } = trackData
    const actions = [
      ['Play now', () => card.querySelector('.card-media')?.click()],
      ['Play next', () => {
        if (queueTrack(item, true)) workspaceStatus.textContent = `${title} added to play next.`
        else workspaceStatus.textContent = 'This result cannot be added to the queue.'
      }],
      ['Add to queue', () => {
        if (queueTrack(item, false)) workspaceStatus.textContent = `${title} added to the queue.`
        else workspaceStatus.textContent = 'This result cannot be added to the queue.'
      }]
    ]
    if (creator && creator !== 'Unknown') {
      actions.push([`Find ${creator}`, () => searchFor(creator)])
    }
    if (title) actions.push([`Find ${title}`, () => searchFor(title)])
    showContextMenu(event, card, actions)
  })

  document.addEventListener('pointerdown', event => {
    if (!menu.hidden && !menu.contains(event.target)) closeContextMenu()
  })

  document.addEventListener('keydown', event => {
    if (menu.hidden) return
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopImmediatePropagation()
      closeContextMenu(true)
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const buttons = Array.from(menu.querySelectorAll('button'))
    const index = buttons.indexOf(document.activeElement)
    const step = event.key === 'ArrowDown' ? 1 : -1
    buttons[(index + step + buttons.length) % buttons.length]?.focus()
    event.preventDefault()
  }, true)

  document.addEventListener('keydown', event => {
    if (!desktopMedia.matches || event.defaultPrevented) return
    const target = event.target
    const tag = String(target?.tagName || '').toUpperCase()
    if (
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) ||
      target?.isContentEditable ||
      target?.closest?.('[contenteditable="true"]')
    ) return

    const audio = window.elements?.audio
    const targetIsSlider = Boolean(target?.closest?.('[role="slider"]'))
    const key = event.key
    const lowerKey = key.toLowerCase()
    if (key === 'Escape') {
      if (queuePanel.hidden) return
      event.preventDefault()
      setQueueOpen(false, true)
      return
    }
    if (key === ' ' && !target?.closest?.('button, a, [role="button"], [role="slider"], .content-card')) {
      event.preventDefault()
      document.getElementById('play-btn')?.click()
    } else if (event.shiftKey && key === 'ArrowRight') {
      event.preventDefault()
      window.playNext?.()
    } else if (event.shiftKey && key === 'ArrowLeft') {
      event.preventDefault()
      window.playPrevious?.()
    } else if (!targetIsSlider && !event.shiftKey && key === 'ArrowRight' && audio?.duration) {
      event.preventDefault()
      audio.currentTime = Math.min(audio.duration, audio.currentTime + 5)
    } else if (!targetIsSlider && !event.shiftKey && key === 'ArrowLeft' && audio?.duration) {
      event.preventDefault()
      audio.currentTime = Math.max(0, audio.currentTime - 5)
    } else if (key === 'ArrowUp' && audio) {
      event.preventDefault()
      audio.volume = Math.min(1, audio.volume + 0.05)
    } else if (key === 'ArrowDown' && audio) {
      event.preventDefault()
      audio.volume = Math.max(0, audio.volume - 0.05)
    } else if (!event.ctrlKey && !event.metaKey && lowerKey === 'm' && audio) {
      audio.muted = !audio.muted
      event.preventDefault()
    }
  })

  const playButton = document.getElementById('play-btn')
  if (playButton) {
    playButton.title = 'Play or pause (Space)'
    playButton.setAttribute('aria-keyshortcuts', 'Space')
  }
  const prevButton = document.getElementById('prev-btn')
  if (prevButton) {
    prevButton.title = 'Previous track (Shift+←)'
    prevButton.setAttribute('aria-keyshortcuts', 'Shift+ArrowLeft')
  }
  const nextButton = document.getElementById('next-btn')
  if (nextButton) {
    nextButton.title = 'Next track (Shift+→)'
    nextButton.setAttribute('aria-keyshortcuts', 'Shift+ArrowRight')
  }
  const progress = document.getElementById('progress-bar')
  if (progress) {
    progress.title = 'Seek (←/→, 5 seconds)'
    progress.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight')
  }
  const volumeControl = document.getElementById('desktop-volume')
  if (volumeControl) {
    volumeControl.title = 'Volume (↑/↓, M to mute)'
    volumeControl.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown M')
  }
  const dockAudio = window.elements?.audio
  const toSliderValue = volume => Math.round((Math.log10(1 + 99 * volume) / 2) * 100)
  const fromSliderValue = value => (10 ** ((Number(value) / 100) * 2) - 1) / 99
  if (volumeControl && dockAudio) {
    volumeControl.value = String(toSliderValue(dockAudio.volume))
    volumeControl.addEventListener('input', () => {
      dockAudio.volume = fromSliderValue(volumeControl.value)
    })
    dockAudio.addEventListener('volumechange', () => {
      volumeControl.value = String(toSliderValue(dockAudio.volume))
    })
  }

  const pipButton = document.getElementById('desktop-pip-button')
  if (pipButton && window.documentPictureInPicture) {
    pipButton.hidden = false
    pipButton.addEventListener('click', async () => {
      try {
        const pipWindow = await window.documentPictureInPicture.requestWindow({
          width: 320,
          height: 150
        })
        const pipDocument = pipWindow.document
        const theme = getComputedStyle(document.documentElement)
        const style = pipDocument.createElement('style')
        style.textContent = `
          :root { font: 15px/1.4 system-ui, sans-serif; }
          body { margin: 0; padding: 18px; background: ${theme.getPropertyValue('--theme-bg')}; color: ${theme.getPropertyValue('--theme-text-primary')}; }
          h1 { margin: 0; overflow: hidden; font-size: 16px; text-overflow: ellipsis; white-space: nowrap; }
          p { margin: 4px 0 14px; color: ${theme.getPropertyValue('--theme-text-secondary')}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
          nav { display: flex; justify-content: center; gap: 12px; }
          button { min-width: 44px; min-height: 44px; border: 0; border-radius: 50%; background: ${theme.getPropertyValue('--theme-surface')}; color: inherit; font: inherit; }
          button:focus-visible { outline: 3px solid ${theme.getPropertyValue('--theme-accent')}; outline-offset: 2px; }
        `
        const title = pipDocument.createElement('h1')
        const artist = pipDocument.createElement('p')
        const controls = pipDocument.createElement('nav')
        controls.setAttribute('aria-label', 'Playback controls')
        const observeText = (element, node) => {
          const observer = new MutationObserver(() => {
            node.textContent = element?.textContent?.trim() || 'Nothing playing'
          })
          if (element) observer.observe(element, { childList: true, subtree: true, characterData: true })
          return observer
        }
        const titleObserver = observeText(document.getElementById('title'), title)
        const artistObserver = observeText(document.getElementById('creator'), artist)
        const updateLabels = () => {
          playControl.setAttribute('aria-label', document.getElementById('play-btn')?.getAttribute('aria-label') || 'Play or pause')
        }
        const makeControl = (label, originalId) => {
          const button = pipDocument.createElement('button')
          button.type = 'button'
          button.textContent = label
          button.setAttribute('aria-label', label)
          button.addEventListener('click', () => document.getElementById(originalId)?.click())
          return button
        }
        const previousControl = makeControl('‹', 'prev-btn')
        const playControl = makeControl('▶', 'play-btn')
        const nextControl = makeControl('›', 'next-btn')
        controls.append(previousControl, playControl, nextControl)
        pipDocument.head.appendChild(style)
        pipDocument.body.append(title, artist, controls)
        title.textContent = document.getElementById('title')?.textContent?.trim() || 'Nothing playing'
        artist.textContent = document.getElementById('creator')?.textContent?.trim() || 'Resonate'
        updateLabels()
        const sourceAudio = window.elements?.audio
        sourceAudio?.addEventListener('play', updateLabels)
        sourceAudio?.addEventListener('pause', updateLabels)
        pipWindow.addEventListener('pagehide', () => {
          titleObserver.disconnect()
          artistObserver.disconnect()
          sourceAudio?.removeEventListener('play', updateLabels)
          sourceAudio?.removeEventListener('pause', updateLabels)
        }, { once: true })
      } catch (error) {
        workspaceStatus.textContent = 'The floating player could not be opened.'
        pipButton.setAttribute('aria-label', 'Floating player unavailable')
        window.logger?.warn?.('Document Picture-in-Picture could not open', error)
      }
    })
  }

  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !desktopMedia.matches) return
    if (event.defaultPrevented || queuePanel.hidden || !menu.hidden) return
    setQueueOpen(false, true)
  })
}
