// The terminal window's shell. The app's own talks to its server; this one talks to the engine in the page.
import { FitAddon } from '@xterm/addon-fit'
import { Terminal as Xterm } from '@xterm/xterm'
import '@xterm/xterm/css/xterm.css'
import { useEffect, useRef } from 'react'
import type { Engine } from './engine'

let engine: Engine
export const useEngine = (made: Engine) => (engine = made)

// The engine has one shell. Every terminal tab shows it.
const screens = new Set<Xterm>()
let said = ''
const print = (text: string) => {
  said = (said + text).slice(-20000)
  screens.forEach((screen) => screen.write(text))
}

export default function Terminal({ colours }: { attemptId: string; colours?: { theme: Xterm['options']['theme'] }; short?: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const xterm = useRef<Xterm>(null)
  useEffect(() => {
    if (xterm.current && colours) xterm.current.options.theme = colours.theme
  }, [colours])
  useEffect(() => {
    const term = new Xterm({
      allowTransparency: true,
      cursorBlink: !matchMedia('(prefers-reduced-motion: reduce)').matches,
      fontFamily: "'JetBrains Mono Variable', ui-monospace, monospace",
      fontSize: 13,
      screenReaderMode: true,
      theme: colours?.theme,
    })
    xterm.current = term
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.open(host.current!)
    fit.fit()
    term.write(said)
    screens.add(term)
    print(engine.Resize(term.cols, term.rows))
    if (!said) print(engine.Write(''))
    term.onData((data) => print(engine.Write(data)))
    term.onResize(({ cols, rows }) => print(engine.Resize(cols, rows)))
    term.attachCustomKeyEventHandler((e) => !(e.key === 'Tab' && e.shiftKey))
    const observer = new ResizeObserver(() => host.current?.clientWidth && fit.fit())
    observer.observe(host.current!)
    term.focus()
    return () => {
      screens.delete(term)
      observer.disconnect()
      term.dispose()
      xterm.current = null
    }
  }, [])
  return (
    <div className="h-full min-h-0 overflow-hidden p-2" style={{ background: colours?.theme?.background }}>
      <div ref={host} className="h-full w-full" />
    </div>
  )
}
