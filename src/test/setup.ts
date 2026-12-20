import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

vi.mock('../sound', () => ({ playCoin: vi.fn(), playFanfare: vi.fn(), playLevelUp: vi.fn() }));

afterEach(() => {
  cleanup();
  localStorage.clear();
});
