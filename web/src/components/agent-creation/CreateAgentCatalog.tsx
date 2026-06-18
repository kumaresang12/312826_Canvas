import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { LuPlus, LuX, LuChevronDown, LuChevronRight } from "react-icons/lu";
import type { AgentCreationState } from "./types";

interface Props {
  state: AgentCreationState;
  onStateChange: (s: AgentCreationState) => void;
}

const LICENSE_OPTIONS = ["Proprietary", "MIT", "Apache 2.0", "GPL-3.0", "BSD-3-Clause", "Other"];
const AUDIENCE_OPTIONS = ["Internal", "Consumer Facing", "Both"] as const;

const AUDIENCE_LABEL_KEYS: Record<(typeof AUDIENCE_OPTIONS)[number], string> = {
  Internal: "catalog?.audience?.internal",
  "Consumer Facing": "catalog?.audience?.consumerFacing",
  Both: "catalog?.audience?.both",
};

function SectionHeader({ title, open, onToggle }: { title: string; open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="w-full flex items-center justify-between py-3 text-left"
    >
      <span className="text-sm font-semibold text-text-primary">{title}</span>
      {open ? <LuChevronDown size={16} className="text-text-secondary" /> : <LuChevronRight size={16} className="text-text-secondary" />}
    </button>
  );
}

function FieldLabel({
  children,
  optional,
  optionalLabel,
}: {
  children: React.ReactNode;
  optional?: boolean;
  optionalLabel: string;
}) {
  return (
    <label className="block text-xs font-medium text-text-primary mb-1">
      {children}
      {optional && <span className="ml-1 text-text-secondary font-normal">{optionalLabel}</span>}
    </label>
  );
}

function TextInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <input
      type="text"
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full rounded-lg border border-border-default bg-bg-default px-3 py-2 text-sm text-text-primary placeholder-text-secondary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
    />
  );
}

function TextArea({ value, onChange, placeholder, rows = 3 }: { value: string; onChange: (v: string) => void; placeholder?: string; rows?: number }) {
  return (
    <textarea
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      rows={rows}
      className="w-full rounded-lg border border-border-default bg-bg-default px-3 py-2 text-sm text-text-primary placeholder-text-secondary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none"
    />
  );
}

function TagInput({ tags, onChange, placeholder }: { tags: string[]; onChange: (t: string[]) => void; placeholder?: string }) {
  const [input, setInput] = useState("");

  const add = () => {
    const v = input.trim();
    if (v && !tags.includes(v)) onChange([...tags, v]);
    setInput("");
  };

  return (
    <div className="flex flex-wrap gap-1.5 p-2 rounded-lg border border-border-default bg-bg-default min-h-[40px]">
      {tags.map(t => (
        <span key={t} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-medium">
          {t}
          <button type="button" onClick={() => onChange(tags.filter(x => x !== t))} className="hover:opacity-70">
            <LuX size={10} />
          </button>
        </span>
      ))}
      <input
        type="text"
        value={input}
        onChange={e => setInput(e.target.value)}
        onKeyDown={e => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); } }}
        onBlur={add}
        placeholder={tags.length === 0 ? placeholder : ""}
        className="flex-1 min-w-[120px] bg-transparent text-sm text-text-primary placeholder-text-secondary outline-none"
      />
    </div>
  );
}

const CreateAgentCatalog: React.FC<Props> = ({ state, onStateChange }) => {
  const { t } = useTranslation("agentCreation");
  const optionalLabel = t("common?.optional");
  const [sections, setSections] = useState({ basic: true, capabilities: true, category: true, usecases: true, media: false, docs: false, meta: true });
  const toggle = (k: keyof typeof sections) => setSections(s => ({ ...s, [k]: !s[k] }));

  const set = (patch: Partial<AgentCreationState>) => onStateChange({ ...state, ...patch });

  const addCategory = () => set({ category: [...(state.category ?? []), { name: "", values: [] }] });
  const updateCategory = (i: number, patch: Partial<{ name: string; values: string[] }>) => {
    const cat = [...(state.category ?? [])];
    cat[i] = { ...cat[i], ...patch };
    set({ category: cat });
  };
  const removeCategory = (i: number) => set({ category: (state.category ?? []).filter((_, idx) => idx !== i) });

  const addUsecase = () => set({ usecases: [...(state.usecases ?? []), { title: "", description: "" }] });
  const updateUsecase = (i: number, patch: Partial<{ title: string; description: string }>) => {
    const uc = [...(state.usecases ?? [])];
    uc[i] = { ...uc[i], ...patch };
    set({ usecases: uc });
  };
  const removeUsecase = (i: number) => set({ usecases: (state.usecases ?? []).filter((_, idx) => idx !== i) });

  const divider = <div className="w-full h-px bg-border-default" />;

  return (
    <div className="w-full h-full overflow-y-auto px-1 py-6">
      <div className="w-full px-2 flex flex-col gap-1">
        <h1 className="text-base md:text-lg font-medium text-text-primary">{t("catalog?.title")}</h1>
        <p className="text-xs md:text-sm text-text-secondary mb-4">{t("catalog?.subtitle")}</p>

        <div className="bg-white dark:bg-[#111827] rounded-xl border border-border-default p-4">
          <SectionHeader title={t("catalog?.sections?.basicInfo")} open={sections.basic} onToggle={() => toggle("basic")} />
          {sections.basic && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div>
                <FieldLabel optionalLabel={optionalLabel}>{t("catalog?.fields?.version")}</FieldLabel>
                <TextInput value={state.version ?? ""} onChange={v => set({ version: v })} placeholder={t("catalog?.placeholders?.version")} />
              </div>
              <div>
                <FieldLabel optionalLabel={optionalLabel}>{t("catalog?.fields?.license")}</FieldLabel>
                <select
                  value={state.license ?? ""}
                  onChange={e => set({ license: e.target.value })}
                  className="w-full rounded-lg border border-border-default bg-bg-default px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                >
                  <option value="">{t("catalog?.selectLicense")}</option>
                  {LICENSE_OPTIONS.map(l => <option key={l} value={l}>{l}</option>)}
                </select>
              </div>
              <div>
                <FieldLabel optionalLabel={optionalLabel}>{t("catalog?.fields?.publisher")}</FieldLabel>
                <TextInput value={state.publisher ?? ""} onChange={v => set({ publisher: v })} placeholder={t("catalog?.placeholders?.publisher")} />
              </div>
              <div>
                <FieldLabel optionalLabel={optionalLabel}>{t("catalog?.fields?.department")}</FieldLabel>
                <TextInput value={state.department ?? "Canvas"} onChange={v => set({ department: v })} placeholder={t("catalog?.placeholders?.department")} />
              </div>
              <div className="md:col-span-2">
                <FieldLabel optionalLabel={optionalLabel}>
                  {t("catalog?.fields?.domain")}{" "}
                  <span className="text-text-secondary font-normal">{t("catalog?.pressEnterToAdd")}</span>
                </FieldLabel>
                <TagInput tags={state.domain ?? []} onChange={v => set({ domain: v })} placeholder={t("catalog?.placeholders?.domain")} />
              </div>
            </div>
          )}
        </div>

        {divider}

        <div className="bg-white dark:bg-[#111827] rounded-xl border border-border-default p-4">
          <SectionHeader title={t("catalog?.sections?.capabilitiesIntegrations")} open={sections.capabilities} onToggle={() => toggle("capabilities")} />
          {sections.capabilities && (
            <div className="flex flex-col gap-4 pt-2">
              <div>
                <FieldLabel optionalLabel={optionalLabel}>
                  {t("catalog?.fields?.capabilitiesTags")}{" "}
                  <span className="text-text-secondary font-normal">{t("catalog?.pressEnter")}</span>
                </FieldLabel>
                <TagInput tags={state.capabilities ?? []} onChange={v => set({ capabilities: v })} placeholder={t("catalog?.placeholders?.capabilities")} />
              </div>
              <div>
                <FieldLabel optionalLabel={optionalLabel}>
                  {t("catalog?.fields?.integrations")}{" "}
                  <span className="text-text-secondary font-normal">{t("catalog?.pressEnter")}</span>
                </FieldLabel>
                <TagInput tags={state.integration ?? []} onChange={v => set({ integration: v })} placeholder={t("catalog?.placeholders?.integrations")} />
              </div>
              <div>
                <FieldLabel optionalLabel={optionalLabel}>{t("catalog?.fields?.audience")}</FieldLabel>
                <div className="flex flex-wrap gap-3">
                  {AUDIENCE_OPTIONS.map(opt => (
                    <label key={opt} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={(state.audience ?? []).includes(opt)}
                        onChange={e => {
                          const cur = state.audience ?? [];
                          set({ audience: e.target.checked ? [...cur, opt] : cur.filter(a => a !== opt) });
                        }}
                        className="w-4 h-4 rounded border-border-default accent-primary"
                      />
                      <span className="text-sm text-text-primary">{t(AUDIENCE_LABEL_KEYS[opt])}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {divider}

        <div className="bg-white dark:bg-[#111827] rounded-xl border border-border-default p-4">
          <SectionHeader title={t("catalog?.sections?.category")} open={sections.category} onToggle={() => toggle("category")} />
          {sections.category && (
            <div className="flex flex-col gap-3 pt-2">
              {(state.category ?? []).map((cat, i) => (
                <div key={i} className="flex flex-col gap-2 p-3 rounded-lg border border-border-default bg-bg-muted/30">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-text-secondary">{t("catalog?.categoryN", { n: i + 1 })}</span>
                    <button type="button" onClick={() => removeCategory(i)} className="text-text-secondary hover:text-red-500">
                      <LuX size={14} />
                    </button>
                  </div>
                  <TextInput value={cat.name} onChange={v => updateCategory(i, { name: v })} placeholder={t("catalog?.categoryNamePlaceholder")} />
                  <TagInput tags={cat.values} onChange={v => updateCategory(i, { values: v })} placeholder={t("catalog?.categoryValuesPlaceholder")} />
                </div>
              ))}
              <button
                type="button"
                onClick={addCategory}
                className="flex items-center gap-1.5 text-sm text-primary hover:opacity-80 transition-opacity"
              >
                <LuPlus size={14} /> {t("catalog?.addCategory")}
              </button>
            </div>
          )}
        </div>

        {divider}

        <div className="bg-white dark:bg-[#111827] rounded-xl border border-border-default p-4">
          <SectionHeader title={t("catalog?.sections?.useCases")} open={sections.usecases} onToggle={() => toggle("usecases")} />
          {sections.usecases && (
            <div className="flex flex-col gap-3 pt-2">
              {(state.usecases ?? []).map((uc, i) => (
                <div key={i} className="flex flex-col gap-2 p-3 rounded-lg border border-border-default bg-bg-muted/30">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-text-secondary">{t("catalog?.useCaseN", { n: i + 1 })}</span>
                    <button type="button" onClick={() => removeUsecase(i)} className="text-text-secondary hover:text-red-500">
                      <LuX size={14} />
                    </button>
                  </div>
                  <TextInput value={uc.title} onChange={v => updateUsecase(i, { title: v })} placeholder={t("catalog?.useCaseTitlePlaceholder")} />
                  <TextArea value={uc.description} onChange={v => updateUsecase(i, { description: v })} placeholder={t("catalog?.useCaseDescriptionPlaceholder")} rows={2} />
                </div>
              ))}
              <button
                type="button"
                onClick={addUsecase}
                className="flex items-center gap-1.5 text-sm text-primary hover:opacity-80 transition-opacity"
              >
                <LuPlus size={14} /> {t("catalog?.addUseCase")}
              </button>
            </div>
          )}
        </div>

        {divider}

        <div className="bg-white dark:bg-[#111827] rounded-xl border border-border-default p-4">
          <SectionHeader title={t("catalog?.sections?.metadataContact")} open={sections.meta} onToggle={() => toggle("meta")} />
          {sections.meta && (
            <div className="flex flex-col gap-3 pt-2">
              <div>
                <FieldLabel optional optionalLabel={optionalLabel}>{t("catalog?.fields?.tagsKeywords")}</FieldLabel>
                <TextInput value={state.catalogMetaData?.tagsAndkeywords ?? ""} onChange={v => set({ catalogMetaData: { ...state.catalogMetaData, tagsAndkeywords: v } })} placeholder={t("catalog?.placeholders?.tagsKeywords")} />
              </div>
              <div>
                <FieldLabel optional optionalLabel={optionalLabel}>{t("catalog?.fields?.ownerContact")}</FieldLabel>
                <TextInput value={state.catalogMetaData?.ownerContact ?? ""} onChange={v => set({ catalogMetaData: { ...state.catalogMetaData, ownerContact: v } })} placeholder={t("catalog?.placeholders?.ownerContact")} />
              </div>
              <div>
                <FieldLabel optional optionalLabel={optionalLabel}>{t("catalog?.fields?.supportChannel")}</FieldLabel>
                <TextInput value={state.catalogMetaData?.supportChannel ?? ""} onChange={v => set({ catalogMetaData: { ...state.catalogMetaData, supportChannel: v } })} placeholder={t("catalog?.placeholders?.supportChannel")} />
              </div>
            </div>
          )}
        </div>

        {divider}

        <div className="bg-white dark:bg-[#111827] rounded-xl border border-border-default p-4">
          <SectionHeader title={t("catalog?.sections?.documentation")} open={sections.docs} onToggle={() => toggle("docs")} />
          {sections.docs && (
            <div className="flex flex-col gap-3 pt-2">
              <div>
                <FieldLabel optional optionalLabel={optionalLabel}>{t("catalog?.fields?.wikiUrl")}</FieldLabel>
                <TextInput value={state.catalogDocumentation?.wiki ?? ""} onChange={v => set({ catalogDocumentation: { ...state.catalogDocumentation, wiki: v } })} placeholder={t("catalog?.placeholders?.url")} />
              </div>
              <div>
                <FieldLabel optional optionalLabel={optionalLabel}>{t("catalog?.fields?.userGuideUrl")}</FieldLabel>
                <TextInput value={state.catalogDocumentation?.userGuide ?? ""} onChange={v => set({ catalogDocumentation: { ...state.catalogDocumentation, userGuide: v } })} placeholder={t("catalog?.placeholders?.url")} />
              </div>
              <div>
                <FieldLabel optional optionalLabel={optionalLabel}>{t("catalog?.fields?.apiDocumentationUrl")}</FieldLabel>
                <TextInput value={state.catalogDocumentation?.apiDocumentation ?? ""} onChange={v => set({ catalogDocumentation: { ...state.catalogDocumentation, apiDocumentation: v } })} placeholder={t("catalog?.placeholders?.url")} />
              </div>
            </div>
          )}
        </div>

        {divider}

        <div className="bg-white dark:bg-[#111827] rounded-xl border border-border-default p-4">
          <SectionHeader title={t("catalog?.sections?.media")} open={sections.media} onToggle={() => toggle("media")} />
          {sections.media && (
            <div className="flex flex-col gap-3 pt-2">
              <div>
                <FieldLabel optional optionalLabel={optionalLabel}>{t("catalog?.fields?.coverImageUrl")}</FieldLabel>
                <TextInput value={state.catalogMedia?.coverImage ?? ""} onChange={v => set({ catalogMedia: { ...state.catalogMedia, coverImage: v } })} placeholder={t("catalog?.placeholders?.mediaUrl")} />
              </div>
              <div>
                <FieldLabel optional optionalLabel={optionalLabel}>{t("catalog?.fields?.demoVideoUrl")}</FieldLabel>
                <TextInput value={state.catalogMedia?.demoVideo ?? ""} onChange={v => set({ catalogMedia: { ...state.catalogMedia, demoVideo: v } })} placeholder={t("catalog?.placeholders?.mediaUrl")} />
              </div>
              <div>
                <FieldLabel optional optionalLabel={optionalLabel}>{t("catalog?.fields?.architecturalDiagramUrl")}</FieldLabel>
                <TextInput value={state.catalogMedia?.architecturalDiagram ?? ""} onChange={v => set({ catalogMedia: { ...state.catalogMedia, architecturalDiagram: v } })} placeholder={t("catalog?.placeholders?.mediaUrl")} />
              </div>
            </div>
          )}
        </div>

      </div>
    </div>
  );
};

export default CreateAgentCatalog;
