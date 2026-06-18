import { Dropdown, type DropdownOption } from "@reinvention-ai/canvas-core";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import React, { useMemo, useRef } from "react";

import type {
  ProjectClientOption,
  ProjectIndustryOption,
  ProjectTypeOption,
} from "../../api/session-api";
import AppTooltip from "../AppTooltip";
import calendarIcon from "../../icons/calendar.svg";
import {
  fromNativeDate,
  toNativeDate,
  validateProject,
} from "../../utils/validation";

export interface ProjectGeneralErrors {
  projectName?: string;
  description?: string;
  startDate?: string;
  endDate?: string;
}

export interface ProjectGeneralValidationInput {
  projectName: string;
  description: string;
  startDate: string;
  endDate: string;
}

/**
 * Centralized validation for the Project "General" tab.
 *
 * Notes:
 * - A UI-level case-insensitive duplicate check is performed against `existingProjectNames`
 *   (via `validateProject`) to give the user early feedback. True tenant-wide uniqueness still
 *   requires a backend lookup; that is enforced server-side on creation.
 * - Project "Draft" state is expected to be applied by the backend on creation.
 */
export function validateProjectGeneral(
  input: ProjectGeneralValidationInput,
  existingProjectNames: string[] = [],
): ProjectGeneralErrors {
  // Description is intentionally not mandatory on save (do not validate here).
  const errors = validateProject(
    input.projectName,
    input.startDate,
    input.endDate,
    existingProjectNames,
  );

  // Important: only include keys with actual error messages.
  // ProjectConfigurationTabs currently checks Object.keys(errors).length to decide if validation failed.
  const mapped: ProjectGeneralErrors = {};
  if (errors.projectName) mapped.projectName = errors.projectName;
  if (errors.startDate) mapped.startDate = errors.startDate;
  if (errors.endDate) mapped.endDate = errors.endDate;
  return mapped;
}

interface ProjectGeneralProps {
  projectName?: string;
  projectType?: string;
  description?: string;
  startDate?: string;
  endDate?: string;
  client?: string;
  industry?: string;
  githubRepoLink?: string;
  branchName?: string;
  patToken?: string;
  projectTypeOptions?: ProjectTypeOption[];
  clientOptions?: ProjectClientOption[];
  industryOptions?: ProjectIndustryOption[];
  errors?: ProjectGeneralErrors;
  onProjectNameChange?: (name: string) => void;
  onProjectTypeChange?: (value: string) => void;
  onDescriptionChange?: (description: string) => void;
  onStartDateChange?: (date: string) => void;
  onEndDateChange?: (date: string) => void;
  onClientChange?: (value: string) => void;
  onIndustryChange?: (value: string) => void;
  onGithubRepoLinkChange?: (value: string) => void;
  onBranchNameChange?: (value: string) => void;
  onPatTokenChange?: (value: string) => void;
}

const ProjectGeneral: FC<ProjectGeneralProps> = ({
  projectName = "",
  projectType = "",
  description = "",
  startDate = "",
  endDate = "",
  client = "",
  industry = "",
  githubRepoLink = "",
  branchName = "",
  patToken = "",
  projectTypeOptions = [],
  clientOptions = [],
  industryOptions = [],
  errors = {},
  onProjectNameChange,
  onProjectTypeChange,
  onDescriptionChange,
  onStartDateChange,
  onEndDateChange,
  onClientChange,
  onIndustryChange,
  onGithubRepoLinkChange,
  onBranchNameChange,
  onPatTokenChange,
}) => {
  const { t: tTooltip } = useTranslation("tooltips");
  const { t: tProject } = useTranslation("project");
  const startDateInputRef = useRef<HTMLInputElement>(null);
  const endDateInputRef = useRef<HTMLInputElement>(null);

  const clientDropdownOptions: DropdownOption[] = useMemo(
    () =>
      clientOptions.map((c) => ({
        id: String(c.client_id),
        label: c.client_name,
        value: c.client_name,
      })),
    [clientOptions],
  );

  const industryDropdownOptions: DropdownOption[] = useMemo(
    () =>
      industryOptions
        .filter((i) => i.is_active)
        .map((i) => ({
          id: String(i.id),
          label: i.value,
          value: i.value,
        })),
    [industryOptions],
  );

  const projectTypeDropdownOptions: DropdownOption[] = useMemo(() => {
    const mapped = projectTypeOptions
      .filter((opt) =>
        typeof opt === "string" ? true : opt.is_active !== false,
      )
      .map((opt, index) => {
        const value =
          (typeof opt === "string" ? opt : null)?.trim() ||
          (typeof opt === "string" ? "" : opt.value?.trim()) ||
          (typeof opt === "string" ? "" : opt.label?.trim()) ||
          (typeof opt === "string" ? "" : opt.name?.trim()) ||
          (typeof opt === "string" ? "" : opt.project_type?.trim()) ||
          (typeof opt === "string" ? "" : opt.key?.trim()) ||
          "";
        if (!value) return null;

        return {
          id: String(
            typeof opt === "string"
              ? value
              : (opt.id ?? opt.key ?? value ?? `project-type-${index + 1}`),
          ),
          label: value,
          value,
        };
      })
      .filter((option): option is DropdownOption => option !== null);

    return mapped;
  }, [projectTypeOptions]);

  const openStartDatePicker = () => startDateInputRef.current?.showPicker?.();
  const openEndDatePicker = () => endDateInputRef.current?.showPicker?.();

  const onDateFieldKeyDown = (e: React.KeyboardEvent, open: () => void) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      open();
    }
  };

  const isItsmProject = (projectType ?? "").trim().toUpperCase() === "ITSM";

  return (
    <div className="flex flex-col gap-4">
      {/* Project Name and Project Type */}
      <div className="flex flex-row gap-4 w-full">
        <div className="flex flex-col flex-1 min-w-0">
          <label
            htmlFor="project-name"
            className="text-xs text-[color:var(--color-text-secondary)] mb-1 whitespace-nowrap"
          >
            {tProject("general?.labels?.projectName")}
            <AppTooltip content={tTooltip("project?.requiredToSave")}>
              <span
                aria-hidden
                className="text-[color:var(--color-text-primary)]"
              >
                *
              </span>
            </AppTooltip>
            <span className="sr-only">{tProject("general?.requiredSrOnly")}</span>
          </label>
          <input
            id="project-name"
            type="text"
            value={projectName}
            onChange={(e) => onProjectNameChange?.(e.target.value)}
            placeholder={tProject("general?.placeholders?.projectName")}
            required
            aria-required="true"
            className={`w-full h-10 border rounded-md px-3 text-sm focus:outline-none focus:ring-1 bg-[var(--color-bg-white)] text-[color:var(--color-text-primary)] placeholder:text-[color:var(--color-text-tertiary)] ${
              errors.projectName
                ? "border-[var(--color-danger)] focus:ring-[var(--color-danger)]"
                : "border-[var(--color-border-default)] focus:ring-[var(--color-border-focus)]"
            }`}
          />
          {errors.projectName && (
            <span className="text-xs text-[color:var(--color-danger)] mt-0.5">
              {errors.projectName}
            </span>
          )}
        </div>
        <div className="flex flex-col flex-1 min-w-0">
          <label
            htmlFor="project-type"
            className="text-xs text-[color:var(--color-text-secondary)] mb-1"
          >
            {tProject("general?.labels?.projectType")}
          </label>
          <Dropdown
            options={projectTypeDropdownOptions}
            value={projectType}
            onChange={(value) => onProjectTypeChange?.(value)}
            placeholder={tProject("general?.placeholders?.projectType")}
            className="w-full [&_[role=combobox]]:!h-10 [&_[role=combobox]]:!min-h-10"
          />
        </div>
      </div>

      {/* Description */}
      <div className="flex flex-col">
        <label
          htmlFor="project-description"
          className="text-xs text-[color:var(--color-text-secondary)] mb-1 whitespace-nowrap"
        >
          {tProject("general?.labels?.description")}
          <span className="sr-only">{tProject("general?.requiredSrOnly")}</span>
        </label>
        <textarea
          id="project-description"
          value={description}
          onChange={(e) => onDescriptionChange?.(e.target.value)}
          placeholder={tProject("general?.placeholders?.description")}
          rows={3}
          required
          aria-required="true"
          className={`w-full min-h-10 border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 resize-none bg-[var(--color-bg-white)] text-[color:var(--color-text-primary)] placeholder:text-[color:var(--color-text-tertiary)] ${
            errors.description
              ? "border-[var(--color-danger)] focus:ring-[var(--color-danger)]"
              : "border-[var(--color-border-default)] focus:ring-[var(--color-border-focus)]"
          }`}
        />
        {errors.description && (
          <span className="text-xs text-[color:var(--color-danger)] mt-0.5">
            {errors.description}
          </span>
        )}
      </div>

      {/* Client and Industry */}
      <div className="flex flex-row gap-4 w-full">
        <div className="flex flex-col flex-1 min-w-0">
          <label className="text-xs text-[color:var(--color-text-secondary)] mb-1">
            {tProject("general?.labels?.client")}
          </label>
          <div className="w-full">
            <Dropdown
              options={clientDropdownOptions}
              value={client}
              onChange={(value) => onClientChange?.(value)}
              placeholder={tProject("general?.placeholders?.client")}
              className="w-full [&_[role=combobox]]:!h-10 [&_[role=combobox]]:!min-h-10"
            />
          </div>
        </div>

        <div className="flex flex-col flex-1 min-w-0">
          <label className="text-xs text-[color:var(--color-text-secondary)] mb-1">
            {tProject("general?.labels?.industry")}
          </label>
          <div className="w-full">
            <Dropdown
              options={industryDropdownOptions}
              value={industry}
              onChange={(value) => onIndustryChange?.(value)}
              placeholder={tProject("general?.placeholders?.industry")}
              className="w-full [&_[role=combobox]]:!h-10 [&_[role=combobox]]:!min-h-10"
            />
          </div>
        </div>
      </div>

      {/* ITSM-Specific Fields */}
      {isItsmProject && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col flex-1">
            <label
              htmlFor="github-repo-link"
              className="text-xs text-[color:var(--color-text-secondary)] mb-1"
            >
              {tProject("general?.labels?.githubRepositoryLink")}
            </label>
            <input
              id="github-repo-link"
              type="text"
              value={githubRepoLink}
              onChange={(e) => onGithubRepoLinkChange?.(e.target.value)}
              placeholder={tProject("general?.placeholders?.githubRepositoryLink")}
              className="w-full h-10 border rounded-md px-3 text-sm focus:outline-none focus:ring-1 bg-[var(--color-bg-white)] text-[color:var(--color-text-primary)] placeholder:text-[color:var(--color-text-tertiary)] border-[var(--color-border-default)] focus:ring-[var(--color-border-focus)]"
            />
          </div>
          <div className="flex flex-row gap-4 w-full">
            <div className="flex flex-col flex-1">
              <label
                htmlFor="branch-name"
                className="text-xs text-[color:var(--color-text-secondary)] mb-1"
              >
                {tProject("general?.labels?.branchName")}
              </label>
              <input
                id="branch-name"
                type="text"
                value={branchName}
                onChange={(e) => onBranchNameChange?.(e.target.value)}
                placeholder={tProject("general?.placeholders?.branchName")}
                className="w-full h-10 border rounded-md px-3 text-sm focus:outline-none focus:ring-1 bg-[var(--color-bg-white)] text-[color:var(--color-text-primary)] placeholder:text-[color:var(--color-text-tertiary)] border-[var(--color-border-default)] focus:ring-[var(--color-border-focus)]"
              />
            </div>
            <div className="flex flex-col flex-1">
              <label
                htmlFor="pat-token"
                className="text-xs text-[color:var(--color-text-secondary)] mb-1"
              >
                {tProject("general?.labels?.patToken")}
              </label>
              <input
                id="pat-token"
                type="password"
                value={patToken}
                onChange={(e) => onPatTokenChange?.(e.target.value)}
                placeholder={tProject("general?.placeholders?.patToken")}
                className="w-full h-10 border rounded-md px-3 text-sm focus:outline-none focus:ring-1 bg-[var(--color-bg-white)] text-[color:var(--color-text-primary)] placeholder:text-[color:var(--color-text-tertiary)] border-[var(--color-border-default)] focus:ring-[var(--color-border-focus)]"
              />
            </div>
          </div>
        </div>
      )}

      {/* Date Section */}
      <div className="flex gap-4">
        {/* Start Date */}
        <div className="flex flex-col flex-1">
          <label
            htmlFor="start-date"
            className="text-xs text-[color:var(--color-text-secondary)] mb-1"
          >
            {tProject("general?.labels?.startDate")}
          </label>
          <div className="relative">
            <input
              ref={startDateInputRef}
              type="date"
              aria-hidden
              tabIndex={-1}
              className="absolute opacity-0 w-0 h-0 pointer-events-none"
              value={toNativeDate(startDate)}
              onChange={(e) =>
                onStartDateChange?.(fromNativeDate(e.target.value))
              }
            />
            <input
              id="start-date"
              type="text"
              value={startDate}
              readOnly
              placeholder={tProject("general?.placeholders?.date")}
              onClick={openStartDatePicker}
              onKeyDown={(e) => onDateFieldKeyDown(e, openStartDatePicker)}
              className={`w-full h-10 border rounded-md px-3 pr-10 text-sm focus:outline-none focus:ring-1 cursor-pointer bg-[var(--color-bg-white)] text-[color:var(--color-text-primary)] placeholder:text-[color:var(--color-text-tertiary)] ${
                errors.startDate
                  ? "border-[var(--color-danger)] focus:ring-[var(--color-danger)]"
                  : "border-[var(--color-border-default)] focus:ring-[var(--color-border-focus)]"
              }`}
            />
            <img
              src={calendarIcon}
              alt=""
              aria-hidden
              className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none"
            />
          </div>
          {errors.startDate && (
            <span className="text-xs text-[color:var(--color-danger)] mt-0.5">
              {errors.startDate}
            </span>
          )}
        </div>

        {/* End Date */}
        <div className="flex flex-col flex-1">
          <label
            htmlFor="end-date"
            className="text-xs text-[color:var(--color-text-secondary)] mb-1"
          >
            {tProject("general?.labels?.endDate")}
          </label>
          <div className="relative">
            <input
              ref={endDateInputRef}
              type="date"
              aria-hidden
              tabIndex={-1}
              className="absolute opacity-0 w-0 h-0 pointer-events-none"
              value={toNativeDate(endDate)}
              onChange={(e) =>
                onEndDateChange?.(fromNativeDate(e.target.value))
              }
            />
            <input
              id="end-date"
              type="text"
              value={endDate}
              readOnly
              placeholder={tProject("general?.placeholders?.date")}
              onClick={openEndDatePicker}
              onKeyDown={(e) => onDateFieldKeyDown(e, openEndDatePicker)}
              className={`w-full h-10 border rounded-md px-3 pr-10 text-sm focus:outline-none focus:ring-1 cursor-pointer bg-[var(--color-bg-white)] text-[color:var(--color-text-primary)] placeholder:text-[color:var(--color-text-tertiary)] ${
                errors.endDate
                  ? "border-[var(--color-danger)] focus:ring-[var(--color-danger)]"
                  : "border-[var(--color-border-default)] focus:ring-[var(--color-border-focus)]"
              }`}
            />
            <img
              src={calendarIcon}
              alt=""
              aria-hidden
              className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none"
            />
          </div>
          {errors.endDate && (
            <span className="text-xs text-[color:var(--color-danger)] mt-0.5">
              {errors.endDate}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProjectGeneral;
