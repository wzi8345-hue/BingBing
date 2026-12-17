import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

const TEAM_BOARD_PORT_FILE = join(homedir(), '.orca', 'team-board', 'team-board.port')
const DEFAULT_BOARD_PORT = 18787

async function resolveBoardPort(): Promise<number> {
  try {
    const raw = (await readFile(TEAM_BOARD_PORT_FILE, 'utf8')).trim()
    const port = Number.parseInt(raw, 10)
    if (Number.isFinite(port) && port > 0 && port < 65536) {
      return port
    }
  } catch {
    // use default
  }
  return DEFAULT_BOARD_PORT
}

export type TeamHubSseController = {
  restart: (taskId?: string) => void
  stop: () => void
  isConnected: () => boolean
}

export function createTeamHubSseClient(options: {
  getTaskId: () => string | undefined
  onTrigger: () => void
  onStatusChange?: (connected: boolean) => void
}): TeamHubSseController {
  let stopped = false
  let connected = false
  let abortCtrl: AbortController | null = null
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null
  let backoffMs = 1000
  let lastTriggerAt = 0
  let debounceTimer: ReturnType<typeof setTimeout> | null = null

  const setConnected = (next: boolean): void => {
    if (connected !== next) {
      connected = next
      options.onStatusChange?.(next)
    }
  }

  const scheduleTrigger = (): void => {
    const now = Date.now()
    if (now - lastTriggerAt >= 320) {
      lastTriggerAt = now
      options.onTrigger()
      return
    }
    if (!debounceTimer) {
      debounceTimer = setTimeout(() => {
        debounceTimer = null
        lastTriggerAt = Date.now()
        options.onTrigger()
      }, 320)
    }
  }

  const scheduleReconnect = (): void => {
    if (stopped || reconnectTimer) {
      return
    }
    const wait = backoffMs
    backoffMs = Math.min(10_000, Math.round(backoffMs * 1.6))
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null
      void connect()
    }, wait)
  }

  const connect = async (): Promise<void> => {
    if (stopped) {
      return
    }
    abortCtrl?.abort()
    const ctrl = new AbortController()
    abortCtrl = ctrl
    const port = await resolveBoardPort()
    const taskId = options.getTaskId()
    const qs = taskId ? `?task=${encodeURIComponent(taskId)}` : ''
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/stream${qs}`, {
        headers: { Accept: 'text/event-stream' },
        signal: ctrl.signal
      })
      if (!res.ok || !res.body) {
        setConnected(false)
        scheduleReconnect()
        return
      }
      backoffMs = 1000
      setConnected(true)
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      while (!stopped && !ctrl.signal.aborted) {
        const { value, done } = await reader.read()
        if (done) {
          break
        }
        buffer += decoder.decode(value, { stream: true })
        let splitIdx = buffer.indexOf('\n\n')
        while (splitIdx !== -1) {
          const frame = buffer.slice(0, splitIdx)
          buffer = buffer.slice(splitIdx + 2)
          if (frame.includes('data:')) {
            scheduleTrigger()
          }
          splitIdx = buffer.indexOf('\n\n')
        }
      }
      if (!ctrl.signal.aborted) {
        setConnected(false)
        scheduleReconnect()
      }
    } catch {
      if (!ctrl.signal.aborted) {
        setConnected(false)
        scheduleReconnect()
      }
    }
  }

  void connect()

  return {
    restart: () => {
      if (reconnectTimer) {
        clearTimeout(reconnectTimer)
        reconnectTimer = null
      }
      backoffMs = 1000
      void connect()
    },
    stop: () => {
      stopped = true
      if (reconnectTimer) {
        clearTimeout(reconnectTimer)
      }
      if (debounceTimer) {
        clearTimeout(debounceTimer)
      }
      abortCtrl?.abort()
      setConnected(false)
    },
    isConnected: () => connected
  }
}
