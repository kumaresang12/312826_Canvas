import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';

import {
  serializePanelStateToQuery,
  type PanelMode,
  type RightPanelContentProps,
  type RightPanelContentType,
} from '../contexts/rightPanelUtils';

export interface RightPanelStore {
  contentType: RightPanelContentType;
  contentProps: RightPanelContentProps | undefined;
  setContentType: (type: RightPanelContentType) => void;
  setContentProps: (props?: RightPanelContentProps) => void;
  showChat: () => void;
  hidePanel: () => void;
  openStepConfig: (opts?: RightPanelContentProps) => void;
  serializePanelState: () => string;
}

function derivePanelMode(
  contentType: RightPanelContentType,
  contentProps?: RightPanelContentProps
): PanelMode {
  if (contentType === null) return 'HIDDEN';
  if (contentType === 'chat') return 'CHAT';
  return contentProps?.stepId ? 'EDIT_STEP' : 'ADD_STEP';
}

export const useRightPanelStore = create<RightPanelStore>((set, get) => ({
  contentType: 'chat',
  contentProps: undefined,

  setContentType: (type) => set({ contentType: type, contentProps: undefined }),

  setContentProps: (props) => set({ contentProps: props }),

  showChat: () => set({ contentType: 'chat', contentProps: undefined }),

  hidePanel: () => set({ contentType: null, contentProps: undefined }),

  openStepConfig: (opts) => set({ contentProps: opts }),

  serializePanelState: () =>
    serializePanelStateToQuery(get().contentType, get().contentProps),
}));

/** Selectors for derived state (panelMode, activePhaseId, activeStepId). Uses useShallow to avoid infinite re-renders. */
export function useRightPanel(): RightPanelStore & {
  panelMode: PanelMode;
  activePhaseId: string | undefined;
  activeStepId: string | undefined;
} {
  return useRightPanelStore(
    useShallow((s) => {
      const contentType = s.contentType;
      const contentProps = s.contentProps;
      return {
        ...s,
        panelMode: derivePanelMode(contentType, contentProps),
        activePhaseId: contentProps?.phaseId ?? undefined,
        activeStepId: contentProps?.stepId ?? undefined,
      };
    })
  );
}
