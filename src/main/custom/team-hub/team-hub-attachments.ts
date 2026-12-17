import { randomBytes } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { TeamHubAttachmentResult } from '../../../shared/custom/team-hub/team-hub-types'

const ATTACHMENTS_DIR = join(homedir(), '.orca', 'team-attachments')
const MAX_IMAGE_BYTES = 12 * 1024 * 1024

const MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif'
}

export async function saveTeamHubPastedImage(
  dataUrl: string,
  preferredName?: string
): Promise<TeamHubAttachmentResult> {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl.trim())
  if (!match) {
    return { ok: false, error: '不支持的图片格式（请粘贴 PNG / JPG / WebP 截图）' }
  }
  const mime = match[1].toLowerCase()
  const ext = MIME_TO_EXT[mime] || 'png'
  const buf = Buffer.from(match[2].replace(/\s+/g, ''), 'base64')
  if (buf.length === 0 || buf.length > MAX_IMAGE_BYTES) {
    return { ok: false, error: '图片体积超出 12 MB 上限或内容为空' }
  }

  const safeBase = (preferredName || 'screenshot')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 28)
  const stamp = new Date()
    .toISOString()
    .replace(/[-:T.Z]/g, '')
    .slice(0, 14)
  const rand = randomBytes(3).toString('hex')
  const fileName = `${safeBase || 'screenshot'}-${stamp}-${rand}.${ext}`
  const filePath = join(ATTACHMENTS_DIR, fileName)

  try {
    await mkdir(ATTACHMENTS_DIR, { recursive: true })
    await writeFile(filePath, buf)
    return { ok: true, filePath, fileName }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}
