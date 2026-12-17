import React, { useMemo } from 'react'

type TeamHubMarkdownViewProps = {
  content: string
  compact?: boolean
}

type MdBlock =
  | { type: 'code'; lang: string; text: string }
  | { type: 'heading'; level: number; text: string }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'quote'; lines: string[] }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'hr' }
  | { type: 'p'; text: string }

function renderInline(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = []
  const tokenRe = /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g
  let lastIndex = 0
  let match: RegExpExecArray | null = tokenRe.exec(text)
  while (match !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index))
    }
    const raw = match[0]
    const key = `${match.index}-${raw.length}`
    if (raw.startsWith('`') && raw.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="th-mono rounded px-1 py-0.5 text-[0.88em]"
          style={{ background: 'var(--th-bg-subtle)', color: 'var(--th-kiro)' }}
        >
          {raw.slice(1, -1)}
        </code>
      )
    } else if (raw.startsWith('**') && raw.endsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold" style={{ color: 'var(--th-text-primary)' }}>
          {raw.slice(2, -2)}
        </strong>
      )
    } else if (raw.startsWith('[')) {
      const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(raw)
      if (m) {
        nodes.push(
          <span key={key} className="underline decoration-dotted" title={m[2]}>
            {m[1]}
          </span>
        )
      } else {
        nodes.push(raw)
      }
    }
    lastIndex = match.index + raw.length
    match = tokenRe.exec(text)
  }
  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex))
  }
  return nodes
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim())
}

function parseMarkdownBlocks(raw: string): MdBlock[] {
  const lines = raw.replace(/\r\n/g, '\n').split('\n')
  const blocks: MdBlock[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()
    if (!trimmed) {
      i += 1
      continue
    }

    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim()
      const codeLines: string[] = []
      i += 1
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i])
        i += 1
      }
      i += 1
      blocks.push({ type: 'code', lang, text: codeLines.join('\n') })
      continue
    }

    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(trimmed)
    if (headingMatch) {
      blocks.push({ type: 'heading', level: headingMatch[1].length, text: headingMatch[2] })
      i += 1
      continue
    }

    if (/^([-*_]){3,}$/.test(trimmed)) {
      blocks.push({ type: 'hr' })
      i += 1
      continue
    }

    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])
    ) {
      const headers = splitTableRow(line)
      const rows: string[][] = []
      i += 2
      while (i < lines.length && lines[i].trim().includes('|')) {
        rows.push(splitTableRow(lines[i]))
        i += 1
      }
      blocks.push({ type: 'table', headers, rows })
      continue
    }

    if (trimmed.startsWith('> ')) {
      const qLines: string[] = []
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        qLines.push(lines[i].trim().slice(2))
        i += 1
      }
      blocks.push({ type: 'quote', lines: qLines })
      continue
    }

    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = []
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''))
        i += 1
      }
      blocks.push({ type: 'ul', items })
      continue
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = []
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''))
        i += 1
      }
      blocks.push({ type: 'ol', items })
      continue
    }

    const pLines: string[] = [line]
    i += 1
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('```') &&
      !/^(#{1,4})\s+/.test(lines[i].trim()) &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith('> ')
    ) {
      pLines.push(lines[i])
      i += 1
    }
    blocks.push({ type: 'p', text: pLines.join('\n') })
  }
  return blocks
}

export function TeamHubMarkdownView({
  content,
  compact = false
}: TeamHubMarkdownViewProps): React.JSX.Element {
  const blocks = useMemo(() => parseMarkdownBlocks(content), [content])
  const gapClass = compact ? 'gap-1.5 text-[12.2px]' : 'gap-2.5 text-[13px]'

  return (
    <div
      className={`flex flex-col leading-[1.65] ${gapClass}`}
      style={{ color: 'var(--th-text-primary)' }}
    >
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          const sizeClass =
            block.level === 1
              ? 'text-[15px] font-bold pt-1'
              : block.level === 2
                ? 'text-[14px] font-semibold pt-1'
                : 'text-[13px] font-semibold pt-0.5'
          return (
            <div key={idx} className={sizeClass} style={{ color: 'var(--th-text-primary)' }}>
              {renderInline(block.text)}
            </div>
          )
        }
        if (block.type === 'code') {
          return (
            <div
              key={idx}
              className="overflow-x-auto rounded-lg border p-2.5"
              style={{
                background: 'var(--th-bg-terminal)',
                borderColor: 'var(--th-border-hairline)'
              }}
            >
              {block.lang ? (
                <div
                  className="th-mono mb-1 text-[10px] uppercase"
                  style={{ color: 'var(--th-text-muted)' }}
                >
                  {block.lang}
                </div>
              ) : null}
              <pre
                className="th-mono whitespace-pre-wrap break-words text-[11.5px] leading-relaxed"
                style={{ color: '#e2e8f0' }}
              >
                {block.text}
              </pre>
            </div>
          )
        }
        if (block.type === 'table') {
          return (
            <div
              key={idx}
              className="overflow-x-auto rounded-lg border"
              style={{ borderColor: 'var(--th-border-hairline)' }}
            >
              <table className="w-full border-collapse text-left text-[11.8px]">
                <thead>
                  <tr style={{ background: 'var(--th-bg-subtle)' }}>
                    {block.headers.map((h, hIdx) => (
                      <th
                        key={hIdx}
                        className="border-b px-2.5 py-1.5 font-semibold"
                        style={{ borderColor: 'var(--th-border-hairline)' }}
                      >
                        {renderInline(h)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rIdx) => (
                    <tr
                      key={rIdx}
                      className="border-b last:border-b-0"
                      style={{ borderColor: 'var(--th-border-hairline)' }}
                    >
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-2.5 py-1.5 align-top">
                          {renderInline(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
        if (block.type === 'quote') {
          return (
            <div
              key={idx}
              className="rounded-r-md border-l-2 py-1 pl-3 text-[12.2px]"
              style={{
                borderColor: 'var(--th-kiro)',
                background: 'var(--th-bg-subtle)',
                color: 'var(--th-text-secondary)'
              }}
            >
              {block.lines.map((l, lIdx) => (
                <div key={lIdx}>{renderInline(l)}</div>
              ))}
            </div>
          )
        }
        if (block.type === 'ul') {
          return (
            <ul key={idx} className="flex flex-col gap-1 pl-4 list-disc">
              {block.items.map((item, iIdx) => (
                <li key={iIdx}>{renderInline(item)}</li>
              ))}
            </ul>
          )
        }
        if (block.type === 'ol') {
          return (
            <ol key={idx} className="flex flex-col gap-1 pl-5 list-decimal">
              {block.items.map((item, iIdx) => (
                <li key={iIdx}>{renderInline(item)}</li>
              ))}
            </ol>
          )
        }
        if (block.type === 'hr') {
          return <hr key={idx} style={{ borderColor: 'var(--th-border-hairline)' }} />
        }
        return (
          <p key={idx} className="whitespace-pre-wrap break-words">
            {renderInline(block.text)}
          </p>
        )
      })}
    </div>
  )
}
