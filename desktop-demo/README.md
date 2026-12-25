# The desktop on the website

The app's own simulated Linux desktop, on the app's own simulated server, running in the page. Nothing here copies the
app: the build takes its source from a Veyra Labs checkout (0.5.0), and only the two things a server would answer are
replaced. `fake.ts` answers the desktop's requests from the WebAssembly engine, and `Terminal.tsx` stands where the
app's networked terminal is. `Desk.cs` adds those answers to the browser demo's engine.

```powershell
pwsh desktop-demo/build.ps1 -App <VeyraLabs checkout>
```

The result is committed in `public/desktop/` and `public/demo/`, because the deploy has neither .NET nor the app.
