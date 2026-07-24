import React from "react";
import { LuArrowLeft } from "react-icons/lu";
import { useLocation, useNavigate, useParams } from "react-router-dom";

import { getJourneyTemplateDetails } from "../api/session-api";
import AppShell from "../components/AppShell";
import type { TemplateContext } from "../components/TemplateStatusBar";
import { ProjectsProvider } from "../contexts/ProjectsContext";
import {
  migrateToV3,
  type StrategyFlowDocumentV3,
} from "../utils/journeyFlowTypesV3";

interface TemplatePreviewPageProps {
  templateId?: string;
}

const TemplatePreviewPage: React.FC<TemplatePreviewPageProps> = ({
  templateId: templateIdProp,
}) => {
  const { templateId: templateIdFromRoute } = useParams<{ templateId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const templateId =
    templateIdProp ??
    templateIdFromRoute ??
    (
      location.state as {
        sharedTemplatePreview?: { templateId?: string };
      } | null
    )?.sharedTemplatePreview?.templateId;
  const [document, setDocument] = React.useState<StrategyFlowDocumentV3 | null>(
    null,
  );
  const [templateName, setTemplateName] = React.useState("Journey template");
  const [templateContext, setTemplateContext] =
    React.useState<TemplateContext | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!templateId) {
      setError("Template not found.");
      return;
    }

    let cancelled = false;
    void getJourneyTemplateDetails(templateId)
      .then((details) => {
        if (cancelled) return;
        // Shared-library preview must never render the editable backing journey
        // draft. Prefer the version that was explicitly approved; the fallback
        // keeps legacy published templates (without a version snapshot) viewable.
        const previewFlow = details.approved_flow_json ?? details.flow_json;
        if (!previewFlow) {
          setError("This template has no journey flow to preview.");
          return;
        }

        setTemplateName(details.template_name ?? "Journey template");
        setTemplateContext({
          templateId: details.template_id,
          templateName: details.template_name ?? "Journey template",
          templateStatus: "Published",
          creatorId: details.creator_id,
          approverId: details.approver_id,
          approvedJourneyVersionId: details.approved_journey_version_id,
          creatorName: details.creator_name ?? undefined,
          createdAt: details.created_at ?? undefined,
          templateDescription: details.template_description,
          visibility: details.visibility,
          buyerPersona: details.buyer_persona as TemplateContext["buyerPersona"],
          role: details.role,
          industry: details.industry,
          tags: details.tags,
          ticket_type: details.ticket_type,
          tower: details.tower,
          sub_type: details.sub_type,
          tech_cluster: details.tech_cluster,
          compliance: details.compliance,
          environment: details.environment,
          support_tier: details.support_tier,
          criticality: details.criticality,
          geography: details.geography,
          autonomy_gate: details.autonomy_gate,
          sourceType: details.source_type,
          sourceChatId: details.chat_id ?? undefined,
          chatSessionType: "template-noedit",
        });
        setDocument(
          migrateToV3(
            previewFlow as Parameters<typeof migrateToV3>[0],
          ),
        );
      })
      .catch(() => {
        if (!cancelled) setError("Unable to load the template preview.");
      });

    return () => {
      cancelled = true;
    };
  }, [templateId]);

  if (error || !document || !templateId || !templateContext) {
    return (
      <main className="flex h-full min-h-screen-dynamic items-center justify-center bg-bg-canvas text-sm text-text-secondary">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-2 rounded-md px-3 py-2 hover:bg-bg-hover"
        >
          <LuArrowLeft size={16} /> {error ?? "Loading template preview…"}
        </button>
      </main>
    );
  }

  return (
    <ProjectsProvider>
      <AppShell
        sharedTemplatePreview={{
          templateId,
          templateName,
          document,
          templateContext,
        }}
      />
    </ProjectsProvider>
  );
};

export default TemplatePreviewPage;
