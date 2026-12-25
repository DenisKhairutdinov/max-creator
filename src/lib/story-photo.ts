import { modelTop, storyLayout } from './story-layout'

export function initStoryPhoto(story: HTMLElement, onLayoutChange: () => void) {
  const frame = story.querySelector<HTMLElement>('.story-photo')
  const canvas = frame?.querySelector('canvas')
  const context = canvas?.getContext('2d')
  const input = story.querySelector<HTMLInputElement>('.story-photo-input')
  const upload = story.querySelector<HTMLButtonElement>('.story-photo-upload')
  const status = story.querySelector<HTMLElement>('.story-photo-status')
  if (!canvas || !context || !frame || !input || !upload || !status) return

  const frameWidth = canvas.width
  let frameHeight = canvas.height
  let regularFrameHeight = frameHeight
  let fadeEnabled = !story.hasAttribute('data-partner-template')
  let saturated = false
  const filters = { brightness: false, contrast: false }
  let photo: {
    bitmap: ImageBitmap
    width: number
    height: number
    x: number
    y: number
  } | null = null

  function updateModelPosition() {
    story.dataset.photoFade = String(fadeEnabled)
    story.style.setProperty(
      '--story-model-top',
      `calc(${((modelTop(frameHeight, fadeEnabled) - storyLayout.padding) / (storyLayout.height - 2 * storyLayout.padding)) * 100}% - var(--story-content-shift, 0cqw))`,
    )
    onLayoutChange()
  }
  let request = 0
  const photoDatabase = new Promise<IDBDatabase>((resolve, reject) => {
    const opening = indexedDB.open('max-status-maker', 1)
    opening.onupgradeneeded = () => {
      opening.result.createObjectStore('photos')
    }
    opening.onsuccess = () => resolve(opening.result)
    opening.onerror = () => reject(opening.error)
    opening.onblocked = () => reject(new Error('Photo storage is blocked'))
  })
  let pendingSave = Promise.resolve()
  let drag: {
    pointerId: number
    clientX: number
    clientY: number
    x: number
    y: number
  } | null = null

  function positionPhoto(x: number, y: number) {
    if (!photo || !context) return

    photo.x = Math.min(0, Math.max(frameWidth - photo.width, x))
    photo.y = Math.min(0, Math.max(frameHeight - photo.height, y))
    context.clearRect(0, 0, frameWidth, frameHeight)
    context.save()
    context.beginPath()
    context.rect(0, 0, frameWidth, frameHeight)
    context.clip()
    context.filter =
      [
        saturated && 'saturate(1.35)',
        filters.brightness && 'brightness(1.15)',
        filters.contrast && 'contrast(1.2)',
      ]
        .filter(Boolean)
        .join(' ') || 'none'
    context.drawImage(photo.bitmap, photo.x, photo.y, photo.width, photo.height)
    context.filter = 'none'
    if (fadeEnabled) {
      const fade = context.createLinearGradient(
        0,
        frameHeight * 0.75,
        0,
        frameHeight,
      )
      for (let step = 0; step <= 16; step++) {
        const progress = step / 16
        const opacity = 1 - progress ** 2 * (3 - 2 * progress)
        fade.addColorStop(progress, `rgba(0, 0, 0, ${opacity})`)
      }
      context.globalCompositeOperation = 'destination-in'
      context.fillStyle = fade
      context.fillRect(0, 0, frameWidth, frameHeight)
    }
    context.restore()
  }

  story.addEventListener('templatechange', () => {
    fadeEnabled = !story.hasAttribute('data-partner-template')
    updateFrameForTemplate()
    updateModelPosition()
    if (photo) positionPhoto(photo.x, photo.y)
  })

  function updateFrameForTemplate() {
    if (!canvas || !frame) return
    const height = story.hasAttribute('data-partner-template')
      ? Number(story.dataset.gazpromPhotoHeight) || regularFrameHeight
      : regularFrameHeight
    if (frameHeight === height) return
    frameHeight = height
    canvas.height = height
    frame.style.aspectRatio = `${frameWidth} / ${height}`
    if (photo) {
      const scale = Math.max(
        frameWidth / photo.bitmap.width,
        height / photo.bitmap.height,
      )
      photo.width = photo.bitmap.width * scale
      photo.height = photo.bitmap.height * scale
      positionPhoto((frameWidth - photo.width) / 2, (height - photo.height) / 2)
    }
  }

  const saturationButton = document.querySelector<HTMLButtonElement>(
    '.settings-photo-saturation',
  )
  saturationButton?.addEventListener('click', () => {
    saturated = !saturated
    saturationButton.setAttribute('aria-pressed', String(saturated))
    if (photo) positionPhoto(photo.x, photo.y)
  })

  document
    .querySelectorAll<HTMLButtonElement>('[data-photo-filter]')
    .forEach((button) => {
      button.addEventListener('click', () => {
        const filter = button.dataset.photoFilter as keyof typeof filters
        if (!(filter in filters)) return
        filters[filter] = !filters[filter]
        button.setAttribute('aria-pressed', String(filters[filter]))
        if (photo) positionPhoto(photo.x, photo.y)
      })
    })

  const ratioButtons = document.querySelectorAll<HTMLButtonElement>(
    '[data-photo-height]',
  )
  ratioButtons.forEach((button) =>
    button.addEventListener('click', () => {
      const height = Number(button.dataset.photoHeight)
      if (!height || height === frameHeight) return
      regularFrameHeight = height
      frameHeight = height
      canvas.height = height
      frame.style.aspectRatio = `${frameWidth} / ${height}`
      updateModelPosition()
      ratioButtons.forEach((item) =>
        item.setAttribute('aria-pressed', String(item === button)),
      )
      if (photo) {
        const scale = Math.max(
          frameWidth / photo.bitmap.width,
          height / photo.bitmap.height,
        )
        photo.width = photo.bitmap.width * scale
        photo.height = photo.bitmap.height * scale
        positionPhoto(
          (frameWidth - photo.width) / 2,
          (height - photo.height) / 2,
        )
      }
    }),
  )

  async function loadPhoto(file: Blob, persist: boolean) {
    if (!frame || !upload || !status) return
    const currentRequest = ++request
    status.textContent = 'Загрузка фото…'
    try {
      const bitmap = await createImageBitmap(file)
      if (currentRequest !== request) {
        bitmap.close()
        return
      }

      const scale = Math.max(
        frameWidth / bitmap.width,
        frameHeight / bitmap.height,
      )
      const width = bitmap.width * scale
      const height = bitmap.height * scale
      photo?.bitmap.close()
      photo = { bitmap, width, height, x: 0, y: 0 }
      drag = null
      frame.removeAttribute('data-dragging')
      positionPhoto((frameWidth - width) / 2, (frameHeight - height) / 2)

      frame.toggleAttribute('data-loaded', true)
      frame.tabIndex = 0
      upload.setAttribute('aria-label', 'Заменить фото')
      if (document.activeElement === upload) frame.focus()
      status.textContent = ''
      if (persist) {
        pendingSave = pendingSave
          .catch(() => {})
          .then(async () => {
            const database = await photoDatabase
            if (currentRequest !== request) return
            await new Promise<void>((resolve, reject) => {
              const transaction = database.transaction('photos', 'readwrite')
              transaction.objectStore('photos').put(file, 'current')
              transaction.oncomplete = () => resolve()
              transaction.onerror = () => reject(transaction.error)
              transaction.onabort = () => reject(transaction.error)
            })
          })
        try {
          await pendingSave
        } catch {
          if (currentRequest === request)
            status.textContent =
              'Фото загружено, но не удалось сохранить его в браузере.'
        }
      }
    } catch {
      if (currentRequest === request)
        status.textContent = 'Не удалось открыть фото.'
    }
  }

  upload.addEventListener('click', () => input.click())
  input.addEventListener('change', () => {
    const file = input.files?.[0]
    input.value = ''
    if (file) void loadPhoto(file, true)
  })

  void photoDatabase
    .then(
      (database) =>
        new Promise<Blob | undefined>((resolve, reject) => {
          const transaction = database.transaction('photos', 'readonly')
          const reading = transaction.objectStore('photos').get('current')
          reading.onsuccess = () => resolve(reading.result)
          reading.onerror = () => reject(reading.error)
          transaction.onabort = () => reject(transaction.error)
        }),
    )
    .then((file) => {
      if (file instanceof Blob && request === 0) void loadPhoto(file, false)
    })
    .catch(() => {})

  frame.addEventListener('pointerdown', (event) => {
    if (!photo || drag || event.button !== 0 || !event.isPrimary) return
    if (event.target instanceof Node && upload.contains(event.target)) return

    drag = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      x: photo.x,
      y: photo.y,
    }
    frame.setPointerCapture(event.pointerId)
    frame.setAttribute('data-dragging', '')
  })

  frame.addEventListener('pointermove', (event) => {
    if (drag?.pointerId !== event.pointerId) return

    const scale = frameWidth / frame.getBoundingClientRect().width
    positionPhoto(
      drag.x + (event.clientX - drag.clientX) * scale,
      drag.y + (event.clientY - drag.clientY) * scale,
    )
  })

  frame.addEventListener('lostpointercapture', (event) => {
    if (drag?.pointerId !== event.pointerId) return
    drag = null
    frame.removeAttribute('data-dragging')
  })

  frame.addEventListener('keydown', (event) => {
    if (!photo || event.target !== frame) return

    const step = 24
    switch (event.key) {
      case 'ArrowLeft':
        positionPhoto(photo.x - step, photo.y)
        break
      case 'ArrowRight':
        positionPhoto(photo.x + step, photo.y)
        break
      case 'ArrowUp':
        positionPhoto(photo.x, photo.y - step)
        break
      case 'ArrowDown':
        positionPhoto(photo.x, photo.y + step)
        break
      default:
        return
    }
    event.preventDefault()
  })
}
