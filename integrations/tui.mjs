import { Plugin } from '@opencode/plugin/tui'
import { event, review, settings } from './alerts.mjs'

export default Plugin.define({
  id: 'bloodcleaner',
  setup(context) {
    const { dialog, toast } = context.ui
    const tasks = new Map()
    const off = context.data.on('session.status', ({ data: { sessionID, status } }) => {
      const session = context.data.session.get(sessionID)
      const cwd = session?.location?.directory
      if (!cwd || session.parentID || cwd !== context.location?.directory) return
      const input = { cwd, session_id: sessionID }
      if (status.type === 'busy' && !tasks.has(sessionID)) {
        tasks.set(sessionID, event('start', input, 'opencode').catch(() => {}))
      } else if (status.type === 'idle' && tasks.has(sessionID)) {
        const started = tasks.get(sessionID)
        tasks.delete(sessionID)
        started.then(() => event('finish', input, 'opencode')).then(({ systemMessage }) => {
          if (systemMessage) toast.show({ message: systemMessage, sessionID, duration: 10000 })
        }).catch(() => {})
      }
    })

    const remove = context.keymap.layer(() => ({
      mode: 'global',
      commands: [{
        id: 'bloodcleaner.settings',
        title: 'BloodCleaner settings',
        palette: true,
        slash: { name: 'bloodcleaner', arguments: true },
        async run(input) {
          try {
            const value = input?.trim() || ''
            if (value === 'review') {
              const paths = await review(context.location.directory)
              return dialog.alert({ title: 'BloodCleaner · local preview', message: paths })
            }
            const current = await settings(value)
            if (value) return dialog.alert({ title: 'BloodCleaner', message: current })
            const hours = await dialog.prompt({
              title: `BloodCleaner · ${current.split('\n')[0]}`,
              placeholder: 'New interval in hours (1–8760), or Esc to keep'
            })
            if (hours?.trim()) {
              await dialog.alert({ title: 'BloodCleaner', message: await settings(hours) })
            }
          } catch {
            toast.show({ variant: 'warning', message: 'Check the BloodCleaner build and interval (1–8760 hours).' })
          }
        }
      }]
    }))
    return () => {
      off()
      remove?.()
      tasks.clear()
    }
  }
})
