import { Notification } from 'electron'

export function fireInterventionNotification(title: string, body: string): boolean {
  try {
    if (!Notification.isSupported()) {
      return false
    }
    const notif = new Notification({ title, body, silent: false })
    notif.show()
    return true
  } catch {
    return false
  }
}
