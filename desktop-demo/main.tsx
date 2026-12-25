// The desktop on its own page, shown in a frame on the Veyra Labs page.
import '@fontsource-variable/source-sans-3'
import '@fontsource-variable/source-serif-4'
import '@fontsource-variable/jetbrains-mono'
import '../src/index.css'
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import LinuxDesktop from '../src/cases/desktop/linux/LinuxDesktop'
import { PrefsProvider } from '../src/lib/prefs'
import { load } from './engine'
import { answerFrom } from './fake'
import { useEngine } from './Terminal'

const root = createRoot(document.getElementById('root')!)
const status = document.getElementById('status')!

function Page() {
  // Leaving the desktop closes the frame. Opened on its own, the page starts over.
  const [visit, setVisit] = useState(0)
  const close = () => (parent !== window ? parent.postMessage('veyra-desktop-close', location.origin) : setVisit(visit + 1))
  return <LinuxDesktop key={visit} attempt="demo" close={close} />
}

load((done, total) => (status.textContent = `Starting the server… ${Math.round((100 * done) / total)}%`))
  .then((engine) => {
    engine.Start('inventory-offline', Math.floor(Math.random() * 1_000_000), 80, 24)
    answerFrom(engine)
    useEngine(engine)
    status.remove()
    root.render(<PrefsProvider><Page /></PrefsProvider>)
  })
  .catch((error) => {
    console.error(error)
    status.textContent = 'The desktop could not be started. Close it and try again.'
  })
