export type ImportFormat = 'csv' | 'json';

function validateSpin(value: unknown, index: number): number {
  const number = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  if (!Number.isInteger(number) || number < 0 || number > 36) {
    throw new Error(`Invalid roulette result at row ${index + 1}: expected an integer from 0 to 36.`);
  }
  return number;
}

function parseCsv(input: string): unknown[] {
  const lines = input.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!lines.length) throw new Error('CSV input is empty.');

  const firstCells = lines[0]!.split(',').map((cell) => cell.trim().replace(/^"|"$/g, ''));
  const headerIndex = firstCells.findIndex((cell) => ['number', 'result', 'spin'].includes(cell.toLowerCase()));
  if (headerIndex >= 0) {
    return lines.slice(1).map((line) => {
      const cells = line.split(',').map((cell) => cell.trim().replace(/^"|"$/g, ''));
      return cells[headerIndex];
    });
  }
  return lines.flatMap((line) => line.split(',').map((cell) => cell.trim().replace(/^"|"$/g, '')));
}

export function parseSpinImport(format: ImportFormat, input: string | unknown[]): number[] {
  let values: unknown[];
  if (format === 'csv') {
    if (typeof input !== 'string') throw new Error('CSV import data must be a string.');
    values = parseCsv(input);
  } else {
    let parsed: unknown = input;
    if (typeof input === 'string') {
      try { parsed = JSON.parse(input) as unknown; }
      catch { throw new Error('JSON import data is not valid JSON.'); }
    }
    if (Array.isArray(parsed)) values = parsed;
    else if (parsed && typeof parsed === 'object' && 'spins' in parsed && Array.isArray((parsed as { spins: unknown }).spins)) {
      values = (parsed as { spins: unknown[] }).spins;
    } else if (parsed && typeof parsed === 'object' && 'results' in parsed && Array.isArray((parsed as { results: unknown }).results)) {
      values = (parsed as { results: unknown[] }).results;
    } else {
      throw new Error('JSON data must be an array or an object containing a spins or results array.');
    }
  }

  if (values.length < 1 || values.length > 100000) throw new Error('Import must contain between 1 and 100,000 spin results.');
  return values.map((value, index) => {
    if (value && typeof value === 'object' && 'number' in value) {
      return validateSpin((value as { number: unknown }).number, index);
    }
    return validateSpin(value, index);
  });
}
