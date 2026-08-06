import type { StudioKnowledgeLinkState } from '../../../types/studio';

export type KnowledgeLinksPatch = (partial: Partial<StudioKnowledgeLinkState>) => void;

export type KnowledgeLinksSectionProps = {
  state: StudioKnowledgeLinkState;
  patch: KnowledgeLinksPatch;
};
