export interface EnvKey { key: string; suggested: boolean; registered: boolean; reason: string | null; }

const REASONS: Record<string, string> = {
    number: 'number — would replace every occurrence in the project',
    boolean: 'true/false — would replace every occurrence in the project',
    short: 'shorter than 6 characters',
    invalid: 'contains a tab or newline — cannot be registered'
};

/** Validate `ossm import <file> --dry-run --json` output (key names only, never values). */
export function parseEnvKeys(stdout: string): EnvKey[] {
    const data = JSON.parse(stdout);
    if (!Array.isArray(data?.keys)) { throw new Error('Unexpected import output'); }
    return data.keys.filter((k: EnvKey) => typeof k?.key === 'string' && /^[A-Za-z0-9_.-]+$/.test(k.key) &&
        typeof k.suggested === 'boolean' && typeof k.registered === 'boolean');
}

export interface PickItem { label: string; description: string; picked: boolean; }

/** Quick pick items: suggested, not-yet-registered keys start checked; numbers, booleans and short values start unchecked. */
export function envPickItems(keys: EnvKey[]): PickItem[] {
    return keys.filter(k => k.reason !== 'invalid').map(k => ({
        label: k.key,
        description: k.registered ? 'already registered' : k.reason ? 'unchecked: ' + (REASONS[k.reason] ?? k.reason) : '',
        picked: k.suggested && !k.registered
    }));
}

/** Parse the `done: N added, M existing, K skipped` summary line. */
export function importSummary(stdout: string): { added: number; existing: number } | undefined {
    const m = /done: (\d+) added, (\d+) existing/.exec(stdout);
    return m ? { added: Number(m[1]), existing: Number(m[2]) } : undefined;
}
