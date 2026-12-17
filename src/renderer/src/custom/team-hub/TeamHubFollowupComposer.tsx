import React, { useRef, useState } from 'react'
import { CornerDownLeft, ImagePlus, Plus, RotateCcw, X } from 'lucide-react'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { useTeamHubStore } from './use-team-hub-store'

type AttachedImageItem = {
  id: string
  filePath: string
  fileName: string
  previewUrl: string
}

type TeamHubFollowupComposerProps = {
  taskDisplayTitle: string
  cliBusy: boolean
  hasKiroIssue: boolean
  onSubmitLine: (line: string) => Promise<void>
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('读取图片失败'))
    reader.readAsDataURL(file)
  })
}

export function TeamHubFollowupComposer({
  taskDisplayTitle,
  cliBusy,
  hasKiroIssue,
  onSubmitLine
}: TeamHubFollowupComposerProps): React.JSX.Element {
  const [draft, setDraft] = useState('')
  const [images, setImages] = useState<AttachedImageItem[]>([])
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  const ingestImageFile = async (file: File): Promise<void> => {
    const api = window.api?.teamHub
    if (!api) {
      return
    }
    setUploading(true)
    try {
      const dataUrl = await readFileAsDataUrl(file)
      const saved = await api.savePastedImage(dataUrl, file.name || 'screenshot.png')
      if (saved.ok && saved.filePath && saved.fileName) {
        setImages((prev) => [
          ...prev,
          {
            id: `${Date.now()}-${prev.length}`,
            filePath: saved.filePath || '',
            fileName: saved.fileName || 'screenshot.png',
            previewUrl: dataUrl
          }
        ])
      } else {
        useTeamHubStore.getState().showFeedback(saved.error || '截图保存失败')
      }
    } catch {
      useTeamHubStore.getState().showFeedback('读取剪贴板图片失败')
    } finally {
      setUploading(false)
    }
  }

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>): void => {
    const items = Array.from(e.clipboardData?.items || [])
    const imgItem = items.find((item) => item.type.startsWith('image/'))
    if (!imgItem) {
      return
    }
    const file = imgItem.getAsFile()
    if (file) {
      e.preventDefault()
      void ingestImageFile(file)
    }
  }

  const handleSend = async (): Promise<void> => {
    if (cliBusy || uploading) {
      return
    }
    const text = draft.trim()
    if (!text && images.length === 0) {
      return
    }
    const attachmentNote =
      images.length > 0
        ? images
            .map((img) => `[用户附带截图: ${img.filePath}（请直接查看此图片理解上下文）]`)
            .join('\n')
        : ''
    const payload = [text, attachmentNote].filter(Boolean).join('\n\n')
    setDraft('')
    setImages([])
    await onSubmitLine(payload)
    textareaRef.current?.focus()
  }

  return (
    <div className="px-5 pt-2 pb-4">
      <div
        className="mx-auto flex max-w-[760px] flex-col gap-2 rounded-xl px-3.5 pt-2.5 pb-2.5"
        style={{ background: 'var(--th-bg-elevated)', boxShadow: 'var(--th-shadow-composer)' }}
      >
        {images.length > 0 ? (
          <div className="flex flex-wrap gap-2 pb-1">
            {images.map((img) => (
              <div
                key={img.id}
                className="group relative flex items-center gap-2 rounded-lg border p-1 pr-2 text-[11px]"
                style={{
                  background: 'var(--th-bg-subtle)',
                  borderColor: 'var(--th-border-default)'
                }}
              >
                <img
                  src={img.previewUrl}
                  alt={img.fileName}
                  className="size-9 rounded object-cover"
                />
                <span className="th-mono max-w-[140px] truncate">{img.fileName}</span>
                <button
                  type="button"
                  onClick={() => setImages((prev) => prev.filter((item) => item.id !== img.id))}
                  className="rounded-full p-0.5 hover:bg-black/15"
                  title="移除截图"
                >
                  <X className="size-3" />
                </button>
              </div>
            ))}
          </div>
        ) : null}

        <textarea
          ref={textareaRef}
          rows={2}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onPaste={handlePaste}
          onKeyDown={(e) => {
            if (isImeOwnedKeyboardEvent(e)) {
              return
            }
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void handleSend()
            }
          }}
          placeholder="向当前会话跟进（支持 Enter 发送、Shift+Enter 换行、⌘V 直接粘贴截图）..."
          className="scrollbar-sleek max-h-[160px] min-h-[42px] w-full resize-none overflow-y-auto bg-transparent text-[13.5px] leading-relaxed focus:outline-none"
          style={{ color: 'var(--th-text-primary)' }}
        />

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) {
              void ingestImageFile(file)
            }
            e.target.value = ''
          }}
        />

        <div
          className="flex flex-wrap items-center justify-between gap-2 border-t pt-2"
          style={{ borderColor: 'var(--th-border-hairline)' }}
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={uploading || cliBusy}
              onClick={() => fileInputRef.current?.click()}
              className="th-btn-tool !h-7 !px-2 !text-[11.5px]"
              title="上传或直接 ⌘V 粘贴截图给钢铁侠 Kiro"
            >
              <ImagePlus className="size-3.5" />
              <span>{uploading ? '处理截图...' : '添加截图'}</span>
            </button>
            <button
              type="button"
              onClick={() => useTeamHubStore.getState().openNewTaskDraft()}
              className="th-btn-tool !h-7 !px-2 !text-[11.5px]"
              style={{ borderColor: 'var(--th-kiro)', color: 'var(--th-kiro)' }}
            >
              <Plus className="size-3.5" />
              <span>新开会话</span>
            </button>
            {hasKiroIssue ? (
              <button
                type="button"
                disabled={cliBusy}
                onClick={() => void onSubmitLine('/recover')}
                className="th-btn-tool !h-7 !px-2 !text-[11.5px]"
                style={{ borderColor: 'var(--th-alert)', color: 'var(--th-alert)' }}
              >
                <RotateCcw className="size-3.5" />
                <span>重连钢铁侠</span>
              </button>
            ) : null}
          </div>

          <div className="flex items-center gap-2.5">
            <span
              className="hidden text-[11px] sm:inline"
              style={{ color: 'var(--th-text-muted)' }}
            >
              跟进：<strong style={{ color: 'var(--th-kiro)' }}>{taskDisplayTitle}</strong>
            </span>
            <button
              type="button"
              disabled={cliBusy || uploading || (!draft.trim() && images.length === 0)}
              onClick={() => void handleSend()}
              className="th-btn-primary !h-7 !px-3"
            >
              <span>{cliBusy ? '发送中...' : '发送'}</span>
              <CornerDownLeft className="size-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
