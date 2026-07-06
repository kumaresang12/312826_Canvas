import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { PublishWizard } from "./PublishWizard";
import type { AgentCreationState } from "../create/types";

/**
 * Thin wrapper consumed by the router.
 * Reads `agentState` from React Router location state (passed by CreateAgentPage).
 */
const PublishWizardPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();

  const agentState: AgentCreationState =
    (location.state as { agentState?: AgentCreationState } | null)?.agentState ??
    { agentName: "", agentIcon: "", agentDescription: "", protocol: "http" };

  return (
    <PublishWizard
      agentState={agentState}
      onBack={() => navigate(-1)}
      onPublish={(data) => {
        // TODO: wire up to actual publish API
        console.log("Publish payload:", data);
      }}
    />
  );
};

export default PublishWizardPage;
