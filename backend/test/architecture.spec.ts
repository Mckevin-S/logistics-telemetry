import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

/** Règles de dépendance de l'architecture hexagonale, vérifiées sur les imports du code (hors tests). */
const SRC = join(__dirname, '..', 'src');

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    // test-kit.ts : outillage des tests, exclu du build comme les specs
    return entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts') && entry.name !== 'test-kit.ts' ? [path] : [];
  });
}

function imports(file: string): string[] {
  const code = readFileSync(file, 'utf8');
  return [...code.matchAll(/^\s*import\s[^;]*?from\s+'([^']+)'/gms)].map((m) => m[1]);
}

function violations(layer: string, allowed: (specifier: string) => boolean): string[] {
  return sources(join(SRC, layer)).flatMap((file) =>
    imports(file)
      .filter((specifier) => !allowed(specifier))
      .map((specifier) => `${relative(SRC, file)} importe ${specifier}`),
  );
}

describe('Architecture', () => {
  it("le domaine n'importe que lui-même", () => {
    expect(violations('domain', (s) => s.startsWith('./'))).toEqual([]);
  });

  it("l'application n'importe que le domaine et ses ports, aucun framework", () => {
    expect(violations('application', (s) => s.startsWith('./') || /^(\.\.\/)+domain\//.test(s))).toEqual([]);
  });

  it('les adaptateurs ne se connaissent pas entre eux', () => {
    const adapters = readdirSync(join(SRC, 'adapters'));
    const found = adapters.flatMap((adapter) =>
      violations(join('adapters', adapter), (s) => !adapters.some((other) => other !== adapter && s.includes(`/${other}/`) && s.startsWith('../'))),
    );
    expect(found).toEqual([]);
  });
});
