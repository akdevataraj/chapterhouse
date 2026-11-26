import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { catalog } from '../../server/src/catalog.js';
const directory = path.resolve('public/covers');
describe('Original local SVG artwork', () => {
  it('contains one local cover for every catalog title', () => {
    const files = readdirSync(directory).filter((file) => file.endsWith('.svg'));
    expect(files).toHaveLength(24);
    expect(new Set(files)).toEqual(new Set(catalog.map((book) => book._id + '.svg')));
  });
  it('parses every cover, favicon, and architecture diagram as valid XML', () => {
    const files = [
      ...catalog.map((book) => path.join(directory, book._id + '.svg')),
      path.resolve('public/favicon.svg'),
      path.resolve('../docs/architecture.svg'),
    ];
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      const document = new DOMParser().parseFromString(text, 'image/svg+xml');
      expect(document.querySelector('parsererror'), file).toBeNull();
      expect(document.documentElement.localName).toBe('svg');
      expect(text).not.toMatch(/(?:href|src)=["']https?:/i);
    }
  });
});
