/**
 * Vitest setup file for last30days TypeScript providers.
 *
 * Sets up global test environment and common mocks.
 */

import { vi } from "vitest";

// Mock process.stderr for logger tests
vi.spyOn(process.stderr, "write").mockImplementation(() => true);

