export interface Span { start: number; end: number; }
export function selectionOnlyCopy(text: string, spans: Span[]): string {
    const sorted = spans.filter(s => s.end > s.start).map(s => ({ ...s })).sort((a, b) => a.start - b.start);
    if (!sorted.length) { throw new Error('Select the text you want to share first.'); }
    const merged: Span[] = [];
    for (const span of sorted) {
        if (!Number.isInteger(span.start) || !Number.isInteger(span.end) || span.start < 0 || span.end > text.length) {
            throw new Error('Invalid selection. Select the text again.');
        }
        const last = merged[merged.length - 1];
        if (last && span.start <= last.end) { last.end = Math.max(last.end, span.end); }
        else { merged.push(span); }
    }
    const parts: string[] = [];
    let cursor = 0;
    for (const span of merged) {
        if (span.start > cursor) { parts.push('[OSSM: unselected content hidden]'); }
        parts.push(text.slice(span.start, span.end));
        cursor = span.end;
    }
    if (cursor < text.length) { parts.push('[OSSM: unselected content hidden]'); }
    return parts.join('\n');
}
