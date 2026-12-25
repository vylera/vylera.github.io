// The programs every desktop shares, without the music player: its tracks are not on the website.
import { createElement } from 'react'
import { Notes } from '../src/screens/os/apps/Notes'
import type { App } from '../src/screens/os/Shell'
import '../src/screens/os/apps/apps.css'

export const sharedApps = (desk: string): App[] => [
  { id: 'notes', title: 'Notes', icon: 'ticket', size: [620, 440], body: createElement(Notes, { desk }) },
]
