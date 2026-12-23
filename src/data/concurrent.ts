// The concurrent block a visitor can poke at. Shared by the server render and the browser.
export interface Settings {
  tasks: { integrity: boolean; diagnose: boolean; portscan: boolean };
  host: string;
  ports: string;
  timeout: string;
}
export const defaults: Settings = {
  tasks: { integrity: true, diagnose: true, portscan: true },
  host: 'db.internal',
  ports: '1..1024',
  timeout: '5s',
};

const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const part = (text: string, why: string, color: string) =>
  `<button type="button" class="vx-part ${color}" data-why="${escape(why)}">${escape(text)}</button>`;
const keyword = 'text-[#86c2a2]';
const name = 'text-[#f6f5f1]';
const prop = 'text-[#a7ac9f]';
const text = 'text-[#dcb05a]';
const number = 'text-[#8fcb8c]';

export function code(s: Settings) {
  const lines = [`${part('concurrent', 'Everything inside these braces starts at the same time.', keyword)} {`];
  const space = (ns: string, why: string) => part(`${ns}:`, why, keyword);
  if (s.tasks.integrity)
    lines.push(
      `    ${space('integrity', 'The namespace for checking that files have not changed.')} ${part('monitorbaseline', 'Compares files against a saved, trusted record.', name)} {`,
      `        ${part('sourcePath:', 'A property: which folder to watch.', prop)} ${part('"C:\\Projects"', 'Text values go in quotes.', text)}`,
      '    }',
    );
  if (s.tasks.diagnose)
    lines.push(
      `    ${space('net', 'The namespace for network commands.')} ${part('diagnose', 'Checks name lookup, reachability and latency.', name)} {`,
      `        ${part('host:', 'A property: the machine to check.', prop)} ${part(`"${s.host}"`, 'Change it with the Host control.', text)}`,
      `        ${part('timeout:', 'Give up after this long, so one slow host cannot stall the script.', prop)} ${part(s.timeout, 'Durations are written with a unit.', number)}`,
      '    }',
    );
  if (s.tasks.portscan)
    lines.push(
      `    ${space('net', 'The namespace for network commands.')} ${part('portscan', 'Finds which ports answer.', name)} {`,
      `        ${part('host:', 'A property: the machine to scan.', prop)} ${part(`"${s.host}"`, 'Change it with the Host control.', text)}`,
      `        ${part('ports:', 'A property: which ports to try.', prop)} ${part(s.ports, 'A range, from the first port to the last.', number)}`,
      `        ${part('timeout:', 'Give up after this long.', prop)} ${part(s.timeout, 'Durations are written with a unit.', number)}`,
      '    }',
    );
  lines.push(`} ${part('as', 'Keeps the result under a name.', keyword)} ${part('checks', 'Later lines can use it as $checks.', name)}`);
  return lines.join('\n');
}

export function lanes(s: Settings) {
  const limit = parseFloat(s.timeout);
  const scan = { '1..100': 0.4, '1..1024': 1.4, '1..65535': 4.2 }[s.ports]!;
  return [
    s.tasks.integrity && { label: 'integrity: monitorbaseline', seconds: 0.9, timedOut: false },
    s.tasks.diagnose && { label: 'net: diagnose', seconds: Math.min(0.5, limit), timedOut: false },
    s.tasks.portscan && { label: 'net: portscan', seconds: Math.min(scan, limit), timedOut: scan > limit },
  ].filter((lane) => lane !== false);
}
