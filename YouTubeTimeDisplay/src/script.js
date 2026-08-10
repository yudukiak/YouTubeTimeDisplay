const extensionApi = globalThis.browser ?? globalThis.chrome

const APP_ID = 'ydk-time-display'
const MENU_ID = 'ydk-time-display-context-menu'
const STORAGE_KEY = 'youtube-time-display-position'

const CLASS_NAME = {
  DISPLAY: 'ydk-time-display',
  HOST: 'ydk-time-display-host',

  TOP_LEFT: 'ydk-time-display--top-left',
  TOP_CENTER: 'ydk-time-display--top-center',
  TOP_RIGHT: 'ydk-time-display--top-right',

  LEFT_CENTER: 'ydk-time-display--left-center',
  RIGHT_CENTER: 'ydk-time-display--right-center',

  BOTTOM_LEFT: 'ydk-time-display--bottom-left',
  BOTTOM_CENTER: 'ydk-time-display--bottom-center',
  BOTTOM_RIGHT: 'ydk-time-display--bottom-right',

  OUTSIDE: 'ydk-time-display--outside',

  MENU: 'ydk-time-menu',
  MENU_TITLE: 'ydk-time-menu__title',
  MENU_GRID: 'ydk-time-menu__grid',
  MENU_CELL: 'ydk-time-menu__cell',
  MENU_CELL_EMPTY: 'ydk-time-menu__cell--empty',
  MENU_RADIO: 'ydk-time-menu__radio',
  MENU_POSITION: 'ydk-time-menu__position',
  MENU_MARKER: 'ydk-time-menu__marker',

  MENU_OUTSIDE_ROW: 'ydk-time-menu__outside-row',
  MENU_OUTSIDE_CELL: 'ydk-time-menu__outside-cell',
}

const POSITION = {
  TOP_LEFT: 'top-left',
  TOP_CENTER: 'top-center',
  TOP_RIGHT: 'top-right',

  LEFT_CENTER: 'left-center',
  RIGHT_CENTER: 'right-center',

  BOTTOM_LEFT: 'bottom-left',
  BOTTOM_CENTER: 'bottom-center',
  BOTTOM_RIGHT: 'bottom-right',

  OUTSIDE: 'outside',
}

const POSITION_CLASS = {
  [POSITION.TOP_LEFT]: CLASS_NAME.TOP_LEFT,
  [POSITION.TOP_CENTER]: CLASS_NAME.TOP_CENTER,
  [POSITION.TOP_RIGHT]: CLASS_NAME.TOP_RIGHT,

  [POSITION.LEFT_CENTER]: CLASS_NAME.LEFT_CENTER,
  [POSITION.RIGHT_CENTER]: CLASS_NAME.RIGHT_CENTER,

  [POSITION.BOTTOM_LEFT]: CLASS_NAME.BOTTOM_LEFT,
  [POSITION.BOTTOM_CENTER]: CLASS_NAME.BOTTOM_CENTER,
  [POSITION.BOTTOM_RIGHT]: CLASS_NAME.BOTTOM_RIGHT,

  [POSITION.OUTSIDE]: CLASS_NAME.OUTSIDE,
}

const POSITION_MESSAGE_KEY = {
  [POSITION.TOP_LEFT]: 'posTopLeft',
  [POSITION.TOP_CENTER]: 'posTopCenter',
  [POSITION.TOP_RIGHT]: 'posTopRight',

  [POSITION.LEFT_CENTER]: 'posLeftCenter',
  [POSITION.RIGHT_CENTER]: 'posRightCenter',

  [POSITION.BOTTOM_LEFT]: 'posBottomLeft',
  [POSITION.BOTTOM_CENTER]: 'posBottomCenter',
  [POSITION.BOTTOM_RIGHT]: 'posBottomRight',

  [POSITION.OUTSIDE]: 'posOutside',
}

const GRID_POSITIONS = [
  POSITION.TOP_LEFT,
  POSITION.TOP_CENTER,
  POSITION.TOP_RIGHT,

  POSITION.LEFT_CENTER,
  null,
  POSITION.RIGHT_CENTER,

  POSITION.BOTTOM_LEFT,
  POSITION.BOTTOM_CENTER,
  POSITION.BOTTOM_RIGHT,
]

let currentPosition = getStoredPosition()
let updateTimer = null
let playerReadyTimer = null
let updateScheduled = false

if (isWatchPage()) {
  waitForPlayerReady()
}

// YouTube 内ページ遷移対応
window.addEventListener('yt-navigate-finish', () => {
  closeContextMenu()
  clearUpdateTimer()

  if (playerReadyTimer !== null) {
    clearInterval(playerReadyTimer)
    playerReadyTimer = null
  }

  document.getElementById(APP_ID)?.remove()

  if (isWatchPage()) {
    waitForPlayerReady()
  }
})

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    closeContextMenu()
  }
})

window.addEventListener('scroll', closeContextMenu, true)
window.addEventListener('resize', closeContextMenu)

// DOM 再構築時に表示を付け直す
const observer = new MutationObserver(() => {
  if (updateScheduled) return

  updateScheduled = true

  requestAnimationFrame(() => {
    updateScheduled = false

    if (!isWatchPage()) return

    const displayEl = document.getElementById(APP_ID)

    if (!displayEl) {
      waitForPlayerReady()
      return
    }

    // outside 指定なのに slot 外にいる場合は再配置
    if (currentPosition === POSITION.OUTSIDE) {
      const playerContainer = displayEl.closest('#movie_player')
      if (playerContainer || !displayEl.closest('#ydk-title-slot')) {
        applyPosition(displayEl, playerContainer || document.getElementById('movie_player'))
      }
    }
  })
})

observer.observe(document.documentElement, {
  childList: true,
  subtree: true,
})

function getPositionLabel(position) {
  const messageKey = POSITION_MESSAGE_KEY[position]
  return messageKey ? extensionApi.i18n.getMessage(messageKey) : ''
}

function getStoredPosition() {
  const storedPosition = localStorage.getItem(STORAGE_KEY)

  if (POSITION_CLASS[storedPosition]) {
    return storedPosition
  }

  return POSITION.TOP_RIGHT
}

function isWatchPage() {
  return /^\/(watch|live)/.test(location.pathname)
}

function waitForPlayerReady() {
  if (playerReadyTimer !== null) return

  playerReadyTimer = setInterval(() => {
    if (!isWatchPage()) {
      clearInterval(playerReadyTimer)
      playerReadyTimer = null
      return
    }

    const player = document.getElementById('player')

    if (player && !document.getElementById(APP_ID)) {
      clearInterval(playerReadyTimer)
      playerReadyTimer = null
      setupTimeDisplay()
    }
  }, 500)
}

function getActiveVideo() {
  return (
    Array.from(document.querySelectorAll('.video-stream')).find(
      (video) => video.videoWidth > 0
    ) || null
  )
}

function format(seconds, totalSeconds) {
  const s = Math.floor(seconds % 60)
    .toString()
    .padStart(2, '0')

  const m = Math.floor((seconds / 60) % 60)
    .toString()
    .padStart(2, '0')

  const h = Math.floor(seconds / 3600)
    .toString()
    .padStart(2, '0')

  if (totalSeconds < 60) return s

  if (totalSeconds < 3600) {
    return `${m}:${s}`
  }

  return `${h}:${m}:${s}`
}

function getFormattedTimeText(video) {
  const current = video.currentTime || 0
  const total = video.duration || 0
  const isLive = !!document.querySelector('.ytp-live')

  const currentFormatted = format(current, total)
  const totalFormatted = isLive
    ? `🔴${extensionApi.i18n.getMessage('liveLabel')}`
    : format(total, total)

  return `${currentFormatted} / ${totalFormatted}`
}

function createTimeDisplayElement(initialText, playerContainer) {
  const displayEl = document.createElement('div')

  displayEl.id = APP_ID
  displayEl.classList.add(CLASS_NAME.DISPLAY)
  displayEl.textContent = initialText

  displayEl.addEventListener('contextmenu', (event) => {
    event.preventDefault()
    event.stopPropagation()

    openContextMenu(event.clientX, event.clientY, displayEl, playerContainer)
  })

  return displayEl
}

function setupTimeDisplay() {
  const activeVideo = getActiveVideo()

  if (!activeVideo) {
    setTimeout(setupTimeDisplay, 200)
    return
  }

  if (document.getElementById(APP_ID)) {
    return
  }

  const playerContainer = activeVideo.closest('#movie_player')

  if (!playerContainer) {
    setTimeout(setupTimeDisplay, 200)
    return
  }

  if (getComputedStyle(playerContainer).position === 'static') {
    playerContainer.classList.add(CLASS_NAME.HOST)
  }

  const timeDisplay = createTimeDisplayElement(
    getFormattedTimeText(activeVideo),
    playerContainer
  )

  playerContainer.appendChild(timeDisplay)
  applyPosition(timeDisplay, playerContainer)
  startTimer(activeVideo, timeDisplay)
}

function applyPosition(displayEl, playerContainer) {
  if (!displayEl) return

  Object.values(POSITION_CLASS).forEach((className) => {
    displayEl.classList.remove(className)
  })

  if (currentPosition === POSITION.OUTSIDE) {
    // title-slot.js の ensureTitleSlot を利用（同 content script 世界）
    const titleSlot =
      typeof ensureTitleSlot === 'function'
        ? ensureTitleSlot()
        : document.getElementById('ydk-title-slot')

    if (!titleSlot) {
      if (playerContainer) {
        playerContainer.appendChild(displayEl)
      }

      displayEl.classList.add(CLASS_NAME.TOP_RIGHT)
      return
    }

    titleSlot.appendChild(displayEl)
    displayEl.classList.add(CLASS_NAME.OUTSIDE)
    return
  }

  if (!POSITION_CLASS[currentPosition]) {
    currentPosition = POSITION.TOP_RIGHT
    localStorage.setItem(STORAGE_KEY, currentPosition)
  }

  if (playerContainer) {
    playerContainer.appendChild(displayEl)
  }

  displayEl.classList.add(POSITION_CLASS[currentPosition])
}

function setPosition(position, displayEl, playerContainer) {
  if (!POSITION_CLASS[position]) return

  currentPosition = position
  localStorage.setItem(STORAGE_KEY, currentPosition)

  applyPosition(displayEl, playerContainer)
  closeContextMenu()
}

function startTimer(video, displayEl) {
  clearUpdateTimer()

  updateTimer = setInterval(() => {
    if (!displayEl.isConnected || !video.isConnected) {
      clearUpdateTimer()
      return
    }

    displayEl.textContent = getFormattedTimeText(video)
  }, 500)
}

function clearUpdateTimer() {
  if (updateTimer === null) return

  clearInterval(updateTimer)
  updateTimer = null
}

function openContextMenu(x, y, displayEl, playerContainer) {
  closeContextMenu()

  const menu = document.createElement('div')
  menu.id = MENU_ID
  menu.classList.add(CLASS_NAME.MENU)
  setMenuPosition(menu, x, y)

  const title = document.createElement('div')
  title.classList.add(CLASS_NAME.MENU_TITLE)
  title.textContent = extensionApi.i18n.getMessage('menuTitle')
  menu.appendChild(title)

  menu.appendChild(createPositionGrid(displayEl, playerContainer))
  menu.appendChild(createOutsideOption(displayEl, playerContainer))

  menu.addEventListener('contextmenu', (event) => {
    event.preventDefault()
    event.stopPropagation()
  })

  document.body.appendChild(menu)

  requestAnimationFrame(() => {
    adjustMenuPosition(menu, x, y)
  })

  document.addEventListener('pointerdown', handleOutsidePointerDown, true)
}

function createPositionGrid(displayEl, playerContainer) {
  const grid = document.createElement('div')
  grid.classList.add(CLASS_NAME.MENU_GRID)

  GRID_POSITIONS.forEach((position, index) => {
    if (!position) {
      const emptyCell = document.createElement('div')
      emptyCell.classList.add(CLASS_NAME.MENU_CELL, CLASS_NAME.MENU_CELL_EMPTY)
      grid.appendChild(emptyCell)
      return
    }

    grid.appendChild(
      createPositionOption(position, index, displayEl, playerContainer)
    )
  })

  return grid
}

function createPositionOption(position, index, displayEl, playerContainer) {
  const cell = document.createElement('div')
  cell.classList.add(CLASS_NAME.MENU_CELL)

  const id = `ydk-time-position-${index}-${position}`
  const radio = createPositionRadio(id, position, displayEl, playerContainer)
  const label = createPositionLabel(id, position)

  cell.appendChild(radio)
  cell.appendChild(label)

  return cell
}

function createOutsideOption(displayEl, playerContainer) {
  const row = document.createElement('div')
  row.classList.add(CLASS_NAME.MENU_OUTSIDE_ROW)

  const cell = document.createElement('div')
  cell.classList.add(CLASS_NAME.MENU_OUTSIDE_CELL)

  const id = 'ydk-time-position-outside'
  const radio = createPositionRadio(
    id,
    POSITION.OUTSIDE,
    displayEl,
    playerContainer
  )
  const label = createPositionLabel(id, POSITION.OUTSIDE)

  cell.appendChild(radio)
  cell.appendChild(label)
  row.appendChild(cell)

  return row
}

function createPositionRadio(id, position, displayEl, playerContainer) {
  const radio = document.createElement('input')

  radio.type = 'radio'
  radio.name = 'ydk-time-position'
  radio.id = id
  radio.value = position
  radio.classList.add(CLASS_NAME.MENU_RADIO)
  radio.checked = currentPosition === position

  radio.addEventListener('change', () => {
    if (!radio.checked) return

    setPosition(position, displayEl, playerContainer)
  })

  return radio
}

function createPositionLabel(id, position) {
  const label = document.createElement('label')

  label.htmlFor = id
  label.title = getPositionLabel(position)
  label.dataset.position = position
  label.classList.add(CLASS_NAME.MENU_POSITION)

  const marker = document.createElement('span')
  marker.classList.add(CLASS_NAME.MENU_MARKER)
  label.appendChild(marker)

  return label
}

function setMenuPosition(menu, x, y) {
  menu.style.setProperty('--menu-x', `${x}px`)
  menu.style.setProperty('--menu-y', `${y}px`)
}

function adjustMenuPosition(menu, x, y) {
  const margin = 8
  const rect = menu.getBoundingClientRect()

  let left = x
  let top = y

  if (left + rect.width + margin > window.innerWidth) {
    left = window.innerWidth - rect.width - margin
  }

  if (top + rect.height + margin > window.innerHeight) {
    top = window.innerHeight - rect.height - margin
  }

  left = Math.max(margin, left)
  top = Math.max(margin, top)

  setMenuPosition(menu, left, top)
}

function handleOutsidePointerDown(event) {
  const menu = document.getElementById(MENU_ID)

  if (!menu) {
    removeOutsidePointerListener()
    return
  }

  if (menu.contains(event.target)) {
    return
  }

  closeContextMenu()
}

function removeOutsidePointerListener() {
  document.removeEventListener(
    'pointerdown',
    handleOutsidePointerDown,
    true
  )
}

function closeContextMenu() {
  document.getElementById(MENU_ID)?.remove()
  removeOutsidePointerListener()
}
