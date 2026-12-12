const STORAGE_KEY = 'rozgar_times_photo'
const OWNER_KEY = 'rozgar_times_photo_slug'

export const HALFTONE_WIDTH = 1000
export const HALFTONE_HEIGHT = 430

export function getStoredPhoto(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

/** Remember which entry the stored photo belongs to (this device's own edition). */
export function setPhotoOwner(slug: string): void {
  try {
    window.localStorage.setItem(OWNER_KEY, slug)
  } catch {
    // Ignore
  }
}

/** The halftone photo, but only for the entry that was created with it. */
export function getPhotoFor(slug: string): string {
  try {
    if (window.localStorage.getItem(OWNER_KEY) !== slug) return ''
  } catch {
    return ''
  }
  return getStoredPhoto()
}

export function storePhoto(dataUrl: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, dataUrl)
  } catch {
    // Storage full or unavailable: the photo simply is not remembered.
  }
}

export function clearStoredPhoto(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Ignore
  }
}

/**
 * Converts an image file into a black-dot halftone on newsprint paper,
 * entirely in the browser. The result never leaves the device.
 */
export function halftoneFromFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read the photo.'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Could not open that image.'))
      img.onload = () => {
        try {
          const W = HALFTONE_WIDTH
          const H = HALFTONE_HEIGHT
          const canvas = document.createElement('canvas')
          canvas.width = W
          canvas.height = H
          const g = canvas.getContext('2d')
          if (!g) {
            reject(new Error('Canvas is not available.'))
            return
          }
          const k = Math.max(W / img.width, H / img.height)
          g.drawImage(
            img,
            (W - img.width * k) / 2,
            (H - img.height * k) / 2,
            img.width * k,
            img.height * k,
          )
          const px = g.getImageData(0, 0, W, H).data
          g.fillStyle = '#e6e4df'
          g.fillRect(0, 0, W, H)
          g.fillStyle = '#111'
          for (let y = 3; y < H; y += 6) {
            for (let x = 3; x < W; x += 6) {
              const n = (y * W + x) * 4
              const l = (px[n] * 0.3 + px[n + 1] * 0.59 + px[n + 2] * 0.11) / 255
              g.beginPath()
              g.arc(x, y, 4 * Math.sqrt(1 - l), 0, 7)
              g.fill()
            }
          }
          resolve(canvas.toDataURL('image/jpeg', 0.85))
        } catch {
          reject(new Error('Could not process that photo.'))
        }
      }
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })
}
