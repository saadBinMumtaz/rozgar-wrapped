import { L, PAGE_W, type TimesModel } from '../components/times/layout'

const GOOGLE_FONTS_CSS_URL =
  'https://fonts.googleapis.com/css2?family=UnifrakturMaguntia&family=Old+Standard+TT:wght@400;700&family=Reenie+Beanie&display=swap'

const EXPORT_WIDTH = 2480

let cachedEmbeddedFontCss: string | null = null

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

async function getEmbeddedFontCss(): Promise<{
  css: string
  usedFallback: boolean
}> {
  if (cachedEmbeddedFontCss !== null) {
    return { css: cachedEmbeddedFontCss, usedFallback: false }
  }

  try {
    const res = await fetch(GOOGLE_FONTS_CSS_URL)
    if (!res.ok) throw new Error('Font stylesheet fetch failed')
    let css = await res.text()

    const urlRegex = /url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g
    const matches = Array.from(css.matchAll(urlRegex))
    const uniqueUrls = Array.from(new Set(matches.map((m) => m[1])))

    const replacements = await Promise.all(
      uniqueUrls.map(async (fontUrl) => {
        const fontRes = await fetch(fontUrl)
        if (!fontRes.ok) throw new Error(`Font fetch failed: ${fontUrl}`)
        const buf = await fontRes.arrayBuffer()
        const b64 = arrayBufferToBase64(buf)
        const mime = fontUrl.endsWith('.woff2')
          ? 'font/woff2'
          : fontUrl.endsWith('.woff')
            ? 'font/woff'
            : 'font/ttf'
        return [fontUrl, `data:${mime};base64,${b64}`] as const
      }),
    )

    for (const [remoteUrl, dataUri] of replacements) {
      css = css.split(remoteUrl).join(dataUri)
    }

    cachedEmbeddedFontCss = css
    return { css, usedFallback: false }
  } catch {
    return { css: '', usedFallback: true }
  }
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function buildFinalAnnotationsMarkup(
  model: TimesModel,
  qrDataUrl?: string,
): string {
  const parts: string[] = []

  // Headline double underline
  parts.push(
    `<path d="M140 345Q600 362 1060 338" fill="none" stroke="#0a0a0a" stroke-width="5" stroke-linecap="round"/>`,
  )

  // Market Report ink line
  if (model.monthly) {
    const mq = Math.max(1, ...model.monthly.map((d) => d[1]))
    const lineD = model.monthly
      .map(
        (pair, n) =>
          `${n ? 'L' : 'M'}${100 + n * 91} ${L.chartBase - (pair[1] / mq) * L.chartH}`,
      )
      .join('')
    parts.push(
      `<path d="${lineD}" fill="none" stroke="#0a0a0a" stroke-width="4.5" stroke-linecap="round"/>`,
    )
  }

  // WANTED handwritten ad in dashed box
  parts.push(
    `<text x="${L.adBox.x + 42}" y="${L.adBox.y + 68}" font-size="56" font-family="'Reenie Beanie', cursive" font-weight="700" fill="#0a0a0a">WANTED: an employer</text>`,
    `<text x="${L.adBox.x + 42}" y="${L.adBox.y + 134}" font-size="56" font-family="'Reenie Beanie', cursive" font-weight="700" fill="#0a0a0a">ready to take a chance.</text>`,
    `<text x="${L.adBox.x + 150}" y="${L.adBox.y + 200}" font-size="56" font-family="'Reenie Beanie', cursive" font-weight="700" fill="#0a0a0a">Apply to ${escapeXml(model.firstName)}.</text>`,
  )

  // Red AVAILABLE FOR HIRE stamp
  parts.push(
    `<g transform="translate(600 1000) rotate(-14)">` +
      `<g fill="none" stroke="#c4161c">` +
      `<rect x="-430" y="-95" width="860" height="190" stroke-width="16"/>` +
      `<rect x="-405" y="-70" width="810" height="140" stroke-width="4"/>` +
      `</g>` +
      `<text y="27" text-anchor="middle" font-size="76" font-weight="700" fill="#c4161c">AVAILABLE FOR HIRE</text>` +
      `</g>`,
  )

  // Optional corner QR code on the downloaded sheet
  if (qrDataUrl) {
    const qx = 970
    const qy = L.pageBottom - 205
    parts.push(
      `<g>` +
        `<rect x="${qx - 10}" y="${qy - 10}" width="166" height="186" fill="#ffffff" stroke="#151515" stroke-width="2"/>` +
        `<image href="${qrDataUrl}" x="${qx}" y="${qy}" width="146" height="146"/>` +
        `<text x="${qx + 73}" y="${qy + 166}" text-anchor="middle" font-size="13" font-weight="700" fill="#151515">SCAN EDITION</text>` +
        `</g>`,
    )
  }

  return parts.join('')
}

function generateQrDataUrl(text: string): string {
  type QRCtor = new (
    el: HTMLElement,
    opts: { text: string; width: number; height: number },
  ) => unknown
  const QRCode = (window as unknown as { QRCode?: QRCtor }).QRCode
  if (!QRCode) return ''
  try {
    const host = document.createElement('div')
    host.style.position = 'fixed'
    host.style.left = '-10000px'
    document.body.appendChild(host)
    new QRCode(host, { text, width: 160, height: 160 })
    const canvas = host.querySelector('canvas')
    const img = host.querySelector('img')
    const dataUrl = canvas
      ? canvas.toDataURL('image/png')
      : img?.src || ''
    document.body.removeChild(host)
    return dataUrl
  } catch {
    return ''
  }
}

export async function exportFrontPagePng(
  svgElement: SVGSVGElement | null,
  model: TimesModel,
  qrTargetUrl?: string,
): Promise<{ usedFallbackFonts: boolean }> {
  const pageGroup = svgElement?.querySelector('#times-page')
  if (!pageGroup) {
    throw new Error('Front page is not ready to export.')
  }

  const { css: embeddedCss, usedFallback } = await getEmbeddedFontCss()
  const serializedPage = new XMLSerializer().serializeToString(pageGroup)
  const qrDataUrl = qrTargetUrl ? generateQrDataUrl(qrTargetUrl) : ''
  const annotations = buildFinalAnnotationsMarkup(model, qrDataUrl)

  const targetW = EXPORT_WIDTH
  const targetH = Math.round((EXPORT_WIDTH * model.pageHeight) / PAGE_W)

  const standaloneSvg =
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ` +
    `width="${targetW}" height="${targetH}" viewBox="0 ${model.pageTop} ${PAGE_W} ${model.pageHeight}">` +
    `<style>${embeddedCss}\ntext{font-family:'Old Standard TT',Georgia,serif;fill:#151515;}</style>` +
    serializedPage +
    `<g>${annotations}</g>` +
    `</svg>`

  const blob = new Blob([standaloneSvg], {
    type: 'image/svg+xml;charset=utf-8',
  })
  const blobUrl = URL.createObjectURL(blob)

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Could not rasterize front page.'))
      el.src = blobUrl
    })

    const canvas = document.createElement('canvas')
    canvas.width = targetW
    canvas.height = targetH
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Canvas is unavailable.')
    }
    ctx.fillStyle = '#e6e4df'
    ctx.fillRect(0, 0, targetW, targetH)
    ctx.drawImage(img, 0, 0, targetW, targetH)

    const pngDataUrl = canvas.toDataURL('image/png')
    const link = document.createElement('a')
    link.download = `rozgar-times-${model.slug}.png`
    link.href = pngDataUrl
    link.click()

    return { usedFallbackFonts: usedFallback }
  } finally {
    URL.revokeObjectURL(blobUrl)
  }
}
