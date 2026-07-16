import { describe, it, expect } from 'vitest';
import { getBackendMode, isLocalApiBackend, apiBaseUrl } from './backendMode';

describe('backendMode', () => {
  it('همیشه local-api است', () => {
    expect(getBackendMode()).toBe('local-api');
    expect(isLocalApiBackend()).toBe(true);
  });

  it('apiBaseUrl از env یا origin', () => {
    expect(typeof apiBaseUrl()).toBe('string');
  });
});
