import { createContext, useContext, type ReactNode } from 'react';

import type { HikeTool } from '../modules/types';

// Provides module-registered Hike tools to the Hike screen without the Hike module
// importing the module registry directly (ADR 0001).
const HikeToolsContext = createContext<readonly HikeTool[]>([]);

export function HikeToolsProvider({ tools, children }: { tools: readonly HikeTool[]; children: ReactNode }) {
  return <HikeToolsContext.Provider value={tools}>{children}</HikeToolsContext.Provider>;
}

export function useHikeTools(): readonly HikeTool[] {
  return useContext(HikeToolsContext);
}
