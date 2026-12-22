import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { cloud } from './fakeCloud';

vi.mock('../sound', () => ({ playCoin: vi.fn(), playFanfare: vi.fn(), playLevelUp: vi.fn() }));

afterEach(() => {
  cleanup();
  localStorage.clear();
  cloud.reset();
});

// No network in tests: the cloud layer is replaced by an in-memory fake (see src/test/fakeCloud.ts).
vi.mock('../cloud', async () => (await import('./fakeCloud')).fakeCloud);
