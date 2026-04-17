import React, { useEffect, useMemo, useState } from "react";

import type { McpTabComponentData } from "../hooks/useMcpParser";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { McpForm } from "./McpForm";
import type { McpFormProps } from "./McpForm";

export interface McpTabProps {
  label?: string;
  name?: string;
  data?: McpTabComponentData;
  onFormDataChange?: McpFormProps["onFormDataChange"];
  onButtonInvoke?: McpFormProps["onButtonInvoke"];
  onButtonRefresh?: McpFormProps["onButtonRefresh"];
  onCardAction?: McpFormProps["onCardAction"];
  onButtonViewAction?: McpFormProps["onButtonViewAction"];
  onButtonSelect?: McpFormProps["onButtonSelect"];
  fieldErrors?: McpFormProps["fieldErrors"];
}
export const McpTab: React.FC<McpTabProps> = ({
  label,
  name,
  data,
  onFormDataChange,
  onButtonInvoke,
  onButtonRefresh,
  onCardAction,
  onButtonViewAction,
  onButtonSelect,
  fieldErrors = {},
}) => {
  const tabs = data?.tabs ?? [];
  const fieldKey = label ?? name ?? "tabcomponent";
  const [activeTab, setActiveTab] = useState<string>(tabs[0]?.name ?? "");
  const [tabFormData, setTabFormData] = useState<
    Record<string, Record<string, unknown>>
  >({});

  useEffect(() => {
    const nextActiveTab = tabs[0]?.name ?? "";
    if (!activeTab || !tabs.some((tab) => tab.name === activeTab)) {
      setActiveTab(nextActiveTab);
    }
  }, [activeTab, tabs]);

  const mergedFormData = useMemo(
    () => Object.assign({}, ...Object.values(tabFormData)),
    [tabFormData],
  );

  useEffect(() => {
    onFormDataChange?.(mergedFormData);
  }, [mergedFormData, onFormDataChange]);

  if (tabs.length === 0) {
    return (
      <div
        className="text-center py-8 text-muted-foreground"
        role="status"
        aria-label={fieldKey}
      >
        No tab data available.
      </div>
    );
  }

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
      <TabsList
        className="grid w-full"
        style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }}
      >
        {tabs.map((tab) => (
          <TabsTrigger key={tab.name} value={tab.name}>
            {tab.name}
          </TabsTrigger>
        ))}
      </TabsList>

      {tabs.map((tab) => (
        <TabsContent key={tab.name} value={tab.name} className="mt-6">
          {tab.fields.length > 0 ? (
            <McpForm
              config={{ fields: tab.fields }}
              onFormDataChange={(formData) => {
                setTabFormData((previous) => {
                  if (previous[tab.name] === formData) {
                    return previous;
                  }
                  return { ...previous, [tab.name]: formData };
                });
              }}
              onButtonInvoke={onButtonInvoke}
              onButtonRefresh={onButtonRefresh}
              onCardAction={onCardAction}
              onButtonViewAction={onButtonViewAction}
              onButtonSelect={onButtonSelect}
              fieldErrors={fieldErrors}
            />
          ) : (
            <div className="text-center py-8 text-muted-foreground">
              No content available.
            </div>
          )}
        </TabsContent>
      ))}
    </Tabs>
  );
};

export default McpTab;
