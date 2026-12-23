/** Splits a command into coloured parts: the program, its options, and files or addresses. */
export function highlight(command: string): { text: string; kind: string }[] {
  let program = false;
  return command.split(/(\s+)/).map((text) => {
    if (!text.trim()) return { text, kind: '' };
    if (!program && text === 'sudo') return { text, kind: 'tk-sudo' };
    if (!program) {
      program = true;
      return { text, kind: 'tk-program' };
    }
    if (text.startsWith('-')) return { text, kind: 'tk-option' };
    if (/[\\/]|\.(git|slnx|csproj|json|ps1)$/.test(text)) return { text, kind: 'tk-path' };
    return { text, kind: '' };
  });
}
