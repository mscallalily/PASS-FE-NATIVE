import { normalizeApiUrl } from '../src/config';

test.each([
  ['https://pass-be.edu-nexus.org', 'https://pass-be.edu-nexus.org'],
  ['https://pass-be.edu-nexus.org/api', 'https://pass-be.edu-nexus.org'],
  ['  https://pass-be.edu-nexus.org/api///  ', 'https://pass-be.edu-nexus.org'],
  ['http://10.0.2.2:8000/api/', 'http://10.0.2.2:8000'],
  ['https://example.test/pass/api', 'https://example.test/pass'],
  ['', 'http://10.0.2.2:8000'],
  [undefined, 'http://10.0.2.2:8000'],
])('normalizes native API configuration %s without duplicating /api', (value, expected) => {
  expect(normalizeApiUrl(value)).toBe(expected);
});
