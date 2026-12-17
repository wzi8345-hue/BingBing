#!/usr/bin/env node
/**
 * 将专属图标裁切并渲染为标准 macOS 透明圆角矩形（824/1024 安全区）全尺寸 PNG 集，
 * 并通过 macOS iconutil 打包为 resources/build/icon.icns + 开发/正式态 PNG。
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createCanvas, loadImage } from '@napi-rs/canvas'

const repoRoot = resolve(import.meta.dirname, '../..')
const variant = (process.argv[2] || 'a').toLowerCase()

const VARIANTS = {
  a: {
    name: 'Quad-Core Orbital Nexus (四核轨道中枢)',
    src: join(repoRoot, 'local-mod/assets/icons/concept-a-raw.jpg'),
    crop: { x: 169, y: 169, w: 686, h: 686 },
    cornerRatio: 0.2237,
    rimColor: 'rgba(226, 232, 240, 0.16)'
  },
  b: {
    name: 'Aegis Command Lattice (四象晶核)',
    src: join(repoRoot, 'local-mod/assets/icons/concept-b-raw.jpg'),
    crop: { x: 201, y: 201, w: 620, h: 620 },
    cornerRatio: 0.2237,
    rimColor: 'rgba(226, 232, 240, 0.16)'
  }
}

const cfg = VARIANTS[variant]
if (!cfg) {
  console.error(`Unknown icon variant "${variant}". Use "a" or "b".`)
  process.exit(1)
}

/** Trace a smooth macOS continuous-style squircle path inside [x, y, w, h]. */
function traceSquircle(ctx, x, y, w, h, radius) {
  const r = Math.min(radius, w / 2, h / 2)
  const k = r * 0.55228475
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.bezierCurveTo(x + w - r + k, y, x + w, y + r - k, x + w, y + r)
  ctx.lineTo(x + w, y + h - r)
  ctx.bezierCurveTo(x + w, y + h - r + k, x + w - r + k, y + h, x + w - r, y + h)
  ctx.lineTo(x + r, y + h)
  ctx.bezierCurveTo(x + r - k, y + h, x, y + h - r + k, x, y + h - r)
  ctx.lineTo(x, y + r)
  ctx.bezierCurveTo(x, y + r - k, x + r - k, y, x + r, y)
  ctx.closePath()
}

function resolveCrop(srcImage) {
  if (cfg.crop) {
    return cfg.crop
  }
  if (cfg.cropRatio) {
    return {
      x: Math.round(srcImage.width * cfg.cropRatio.x),
      y: Math.round(srcImage.height * cfg.cropRatio.y),
      w: Math.round(srcImage.width * cfg.cropRatio.w),
      h: Math.round(srcImage.height * cfg.cropRatio.h)
    }
  }
  return { x: 0, y: 0, w: srcImage.width, h: srcImage.height }
}

function renderIcon(srcImage, size, { macSafeInset = true } = {}) {
  const canvas = createCanvas(size, size)
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  // Apple macOS HIG icon tile: 824 / 1024 (~80.47%), centered with subtle ambient shadow
  const tileScale = macSafeInset ? 824 / 1024 : 960 / 1024
  const tileSize = Math.round(size * tileScale)
  const offset = Math.round((size - tileSize) / 2)
  const radius = Math.round(tileSize * cfg.cornerRatio)
  const crop = resolveCrop(srcImage)

  if (size >= 64) {
    ctx.save()
    ctx.shadowColor = 'rgba(0, 0, 0, 0.42)'
    ctx.shadowBlur = Math.max(2, Math.round(size * 0.028))
    ctx.shadowOffsetX = 0
    ctx.shadowOffsetY = Math.max(1, Math.round(size * 0.014))
    traceSquircle(ctx, offset, offset, tileSize, tileSize, radius)
    ctx.fillStyle = '#081022'
    ctx.fill()
    ctx.restore()
  }

  ctx.save()
  traceSquircle(ctx, offset, offset, tileSize, tileSize, radius)
  ctx.clip()
  ctx.drawImage(srcImage, crop.x, crop.y, crop.w, crop.h, offset, offset, tileSize, tileSize)
  ctx.restore()

  // Crisp subtle metallic/cyan outer rim polish
  ctx.save()
  traceSquircle(ctx, offset + 0.5, offset + 0.5, tileSize - 1, tileSize - 1, radius)
  ctx.strokeStyle = cfg.rimColor
  ctx.lineWidth = Math.max(1, size / 420)
  ctx.stroke()
  ctx.restore()

  return canvas.toBuffer('image/png')
}

async function main() {
  const srcImage = await loadImage(cfg.src)
  const png1024 = renderIcon(srcImage, 1024, { macSafeInset: true })
  const png256Mac = renderIcon(srcImage, 256, { macSafeInset: true })
  const png256Full = renderIcon(srcImage, 256, { macSafeInset: false })

  const png128Avatar = renderIcon(srcImage, 128, { macSafeInset: false })

  mkdirSync(join(repoRoot, 'resources/build'), { recursive: true })
  writeFileSync(join(repoRoot, 'resources/build/icon.png'), png1024)
  writeFileSync(join(repoRoot, 'resources/icon.png'), png256Mac)
  writeFileSync(join(repoRoot, 'resources/icon-dev.png'), png256Full)
  writeFileSync(join(repoRoot, 'resources/icon-dev-mac.png'), png256Mac)
  writeFileSync(join(repoRoot, 'local-mod/assets/icons/active-icon-1024.png'), png1024)
  writeFileSync(
    join(repoRoot, 'src/renderer/src/custom/team-hub/bingbing-avatar.png'),
    png128Avatar
  )

  const tmp = mkdtempSync(join(tmpdir(), 'orca-custom-icon-'))
  try {
    const iconsetDir = join(tmp, 'icon.iconset')
    mkdirSync(iconsetDir, { recursive: true })
    const slots = [
      ['icon_16x16.png', 16],
      ['icon_16x16@2x.png', 32],
      ['icon_32x32.png', 32],
      ['icon_32x32@2x.png', 64],
      ['icon_128x128.png', 128],
      ['icon_128x128@2x.png', 256],
      ['icon_256x256.png', 256],
      ['icon_256x256@2x.png', 512],
      ['icon_512x512.png', 512],
      ['icon_512x512@2x.png', 1024]
    ]
    for (const [filename, px] of slots) {
      const buf = renderIcon(srcImage, px, { macSafeInset: px >= 64 })
      writeFileSync(join(iconsetDir, filename), buf)
    }
    execFileSync('iconutil', [
      '-c',
      'icns',
      iconsetDir,
      '-o',
      join(repoRoot, 'resources/build/icon.icns')
    ])
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }

  console.log(`[apply-icon] Applied variant "${variant}" (${cfg.name})`)
  console.log('  - resources/build/icon.icns')
  console.log('  - resources/build/icon.png (1024x1024)')
  console.log(
    '  - resources/icon.png, resources/icon-dev.png, resources/icon-dev-mac.png (256x256)'
  )
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
