// Stands where Veyra Labs' own server would: the desktop asks over /api, and the engine in this page answers.
import type { Engine } from './engine'

export function answerFrom(engine: Engine) {
  const real = window.fetch.bind(window)
  const json = (text: string, status = 200) => new Response(text, { status, headers: { 'Content-Type': 'application/json' } })
  window.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), location.origin)
    if (url.origin !== location.origin || !url.pathname.startsWith('/api/')) return real(input, init)
    const route = `${init?.method ?? 'GET'} ${url.pathname.replace(/^\/api\/attempts\/[^/]+\/desk/, 'desk')}`
    const sent = init?.body ? JSON.parse(String(init.body)) : {}
    const admin = url.searchParams.get('admin') === 'true'
    switch (route) {
      case 'GET desk': return json(engine.DeskState())
      case 'GET desk/files': return json(engine.DeskFiles(admin))
      case 'GET desk/file': return json(engine.DeskRead(url.searchParams.get('path') ?? '', admin))
      case 'POST desk/file': return json(engine.DeskWrite(sent.path, sent.text, sent.admin))
      case 'POST desk/run': return json(engine.DeskRun(sent.command))
      // Settings are kept in this browser only, so there is nothing to fetch or save.
      default: return json('{}')
    }
  }
}
