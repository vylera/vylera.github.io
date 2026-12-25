// The simulated server as WebAssembly: the same files the terminal demo loads, so a visitor fetches them once.
export interface Engine {
  Start(id: string, seed: number, columns: number, rows: number): string
  Write(data: string): string
  Resize(columns: number, rows: number): string
  DeskState(): string
  DeskFiles(admin: boolean): string
  DeskRead(path: string, admin: boolean): string
  DeskWrite(path: string, text: string, admin: boolean): string
  DeskRun(command: string): string
}

export async function load(progress: (done: number, total: number) => void): Promise<Engine> {
  const url = new URL('/demo/_framework/dotnet.js', location.origin).href
  const { dotnet } = await import(/* @vite-ignore */ url)
  const runtime = await dotnet.withModuleConfig({ onDownloadResourceProgress: progress }).create()
  const exports = await runtime.getAssemblyExports(runtime.getConfig().mainAssemblyName)
  return exports.VeyraLabs.Demo.Demo as Engine
}
