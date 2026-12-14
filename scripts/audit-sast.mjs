// scripts/audit-sast.mjs
/**
 * Escáner SAST multiplataforma (Windows / macOS / Linux) — ATRIL v5.0 (CLN-03 / SEG-06).
 * Detecta secretos hardcodeados, service_role keys y llaves privadas antes de cada push.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SCAN_TARGETS = ['src', 'server', 'netlify', 'supabase', 'tests', 'App.tsx'];
const PATTERNS = [
  { name: 'SUPABASE_SERVICE_ROLE_KEY', re: /SUPABASE_SERVICE_ROLE_KEY\s*[:=]\s*['"`][^'"`]{12,}/ },
  { name: 'STRIPE_LIVE_SECRET', re: /sk_live_[0-9A-Za-z]{12,}/ },
  { name: 'OPENAI_SECRET_KEY', re: /sk-proj-[0-9A-Za-z_-]{16,}/ },
  { name: 'GOOGLE_API_KEY', re: /AIza[0-9A-Za-z_-]{35}/ },
  { name: 'PRIVATE_KEY_PEM', re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
];

function walk(entryPath, files = []) {
  if (!fs.existsSync(entryPath)) return files;
  const stat = fs.statSync(entryPath);
  if (stat.isFile()) {
    files.push(entryPath);
    return files;
  }
  for (const name of fs.readdirSync(entryPath)) {
    if (name === 'node_modules' || name === '.git' || name === 'dist') continue;
    walk(path.join(entryPath, name), files);
  }
  return files;
}

const findings = [];
for (const target of SCAN_TARGETS) {
  for (const file of walk(path.join(ROOT, target))) {
    const content = fs.readFileSync(file, 'utf8');
    const lines = content.split(/\r?\n/);
    lines.forEach((line, idx) => {
      for (const pat of PATTERNS) {
        if (pat.re.test(line)) {
          findings.push(`${path.relative(ROOT, file)}:${idx + 1} [${pat.name}]`);
        }
      }
    });
  }
}

if (findings.length > 0) {
  console.error('ERROR SAST: Posibles secretos detectados:');
  findings.forEach((f) => console.error(`  - ${f}`));
  process.exit(1);
}

console.log('OK SAST: 0 secretos hardcodeados en el repositorio.');
