export interface CoverageRow {
    language: string;
    sections: Record<string, { done: number; total: number }>;
}

export function checkI18n(): {
    errors: string[];
    warnings: string[];
    coverage: CoverageRow[];
    /** language → the English keys it lacks that need a translation */
    missing: Record<string, string[]>;
    english?: Map<string, unknown>;
};
export function coverageTable(coverage: CoverageRow[]): string;
export function missingList(missing: Record<string, string[]>, english: Map<string, unknown>, markdown?: boolean): string[];
