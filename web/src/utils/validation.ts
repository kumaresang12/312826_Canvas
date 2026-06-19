/**
 * Project creation validation utilities
 */

export interface ProjectValidationErrors {
  projectName?: string;
  startDate?: string;
  endDate?: string;
}

/**
 * Validates project name according to requirements:
 * - Must be between 3 and 100 characters
 * - Allowed characters: letters, numbers, spaces, hyphens (-), underscores (_), periods (.)
 * - Must not start or end with a space
 * - Must be case-insensitive unique within the tenant
 */
export function validateProjectName(
  name: string,
  existingProjectNames: string[] = [],
): string | undefined {
  const trimmed = name.trim();

  // Required field check
  if (!trimmed) {
    return "Project name is required";
  }

  // Length validation
  if (trimmed.length < 3) {
    return "Project name must be at least 3 characters";
  }
  if (trimmed.length > 100) {
    return "Project name must be no more than 100 characters";
  }

  // Leading/trailing space check (should not happen after trim, but double-check)
  if (name !== trimmed) {
    return "Project name must not start or end with a space";
  }

  // Allowed characters: letters, numbers, spaces, hyphens, underscores, periods
  const allowedPattern = /^[a-zA-Z0-9\s._-]+$/;
  if (!allowedPattern.test(trimmed)) {
    return "Project name can only contain letters, numbers, spaces, hyphens (-), underscores (_), and periods (.)";
  }

  // Case-insensitive uniqueness check
  const lowerTrimmed = trimmed.toLowerCase();
  const isDuplicate = existingProjectNames.some(
    (existing) => existing.toLowerCase() === lowerTrimmed,
  );
  if (isDuplicate) {
    return "A project with this name already exists";
  }

  return undefined;
}

/**
 * Validates date format (DD/MM/YYYY)
 */
export function validateDateFormat(date: string): string | undefined {
  if (!date) {
    return undefined; // Date is optional
  }

  const DATE_REGEX = /^\d{2}\/\d{2}\/\d{4}$/;
  if (!DATE_REGEX.test(date)) {
    return "Use DD/MM/YYYY format";
  }

  // Validate that the date is actually valid (e.g., not 32/13/2024)
  const [day, month, year] = date.split("/").map(Number);
  const dateObj = new Date(year, month - 1, day);
  if (
    dateObj.getFullYear() !== year ||
    dateObj.getMonth() !== month - 1 ||
    dateObj.getDate() !== day
  ) {
    return "Invalid date";
  }

  return undefined;
}

/**
 * Parses DD/MM/YYYY date string to Date object
 */
export function parseDate(dateStr: string): Date | null {
  if (!dateStr || !/^\d{2}\/\d{2}\/\d{4}$/.test(dateStr)) {
    return null;
  }
  const [day, month, year] = dateStr.split("/").map(Number);
  const date = new Date(year, month - 1, day);
  // Verify the date is valid
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

/** DD/MM/YYYY -> YYYY-MM-DD for native date input */
export function toNativeDate(value: string): string {
  const parsed = parseDate(value);
  if (!parsed) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`;
}

/** YYYY-MM-DD -> DD/MM/YYYY for display */
export function fromNativeDate(value: string): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const [y, m, d] = value.split("-").map(Number);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d)}/${pad(m)}/${y}`;
}

/**
 * Validates that end date is later than start date
 */
export function validateDateRange(
  startDate: string,
  endDate: string,
): string | undefined {
  if (!startDate || !endDate) {
    return undefined; // Both dates are optional, so range validation only applies if both are present
  }

  // First validate formats
  const startDateError = validateDateFormat(startDate);
  const endDateError = validateDateFormat(endDate);
  if (startDateError || endDateError) {
    return undefined; // Format errors are handled separately
  }

  const start = parseDate(startDate);
  const end = parseDate(endDate);

  if (!start || !end) {
    return undefined; // Invalid dates are handled by format validation
  }

  if (end <= start) {
    return "End date must be later than start date";
  }

  return undefined;
}

/**
 * Validates all project fields and returns errors object
 */
export function validateProject(
  projectName: string,
  startDate: string,
  endDate: string,
  existingProjectNames: string[] = [],
): ProjectValidationErrors {
  const errors: ProjectValidationErrors = {};

  const projectNameError = validateProjectName(
    projectName,
    existingProjectNames,
  );
  if (projectNameError) {
    errors.projectName = projectNameError;
  }

  const startDateError = validateDateFormat(startDate);
  if (startDateError) {
    errors.startDate = startDateError;
  }

  const endDateError = validateDateFormat(endDate);
  if (endDateError) {
    errors.endDate = endDateError;
  }

  // Only validate date range if both dates are valid
  if (!startDateError && !endDateError) {
    const dateRangeError = validateDateRange(startDate, endDate);
    if (dateRangeError) {
      errors.endDate = dateRangeError;
    }
  }

  return errors;
}

/**
 * Allowed file types for project attachments
 */
export const ALLOWED_FILE_TYPES = {
  pdf: [".pdf"],
  word: [".doc", ".docx"],
  excel: [".xls", ".xlsx", ".xlsm", ".xlsb"],
  powerpoint: [".ppt", ".pptx"],
  web: [".html", ".htm"],
  bpmn: [".bpmn"],
  text: [".csv", ".txt", ".md"],
} as const;

export const ALLOWED_FILE_EXTENSIONS = [
  ...ALLOWED_FILE_TYPES.pdf,
  ...ALLOWED_FILE_TYPES.word,
  ...ALLOWED_FILE_TYPES.excel,
  ...ALLOWED_FILE_TYPES.powerpoint,
  ...ALLOWED_FILE_TYPES.web,
  ...ALLOWED_FILE_TYPES.bpmn,
  ...ALLOWED_FILE_TYPES.text,
] as const;

/**
 * Maximum number of files allowed for upload
 */
export const MAX_UPLOAD_FILES = 10;

/**
 * Validates file type against allowed extensions
 */
export function validateFileType(file: File): string | undefined {
  const fileName = file.name.toLowerCase();
  const extension = fileName.substring(fileName.lastIndexOf("."));

  if (
    !ALLOWED_FILE_EXTENSIONS.includes(
      extension as (typeof ALLOWED_FILE_EXTENSIONS)[number],
    )
  ) {
    const allowedTypes = ALLOWED_FILE_EXTENSIONS.join(", ");
    return `Invalid file type. Allowed formats: ${allowedTypes}`;
  }

  return undefined;
}

/**
 * Validates the number of files against the maximum limit
 */
export function validateFileCount(
  currentFiles: File[],
  newFiles: File[],
): string | undefined {
  const totalFiles = currentFiles.length + newFiles.length;

  if (totalFiles > MAX_UPLOAD_FILES) {
    return `Maximum ${MAX_UPLOAD_FILES} files allowed. You selected ${totalFiles} file${totalFiles > 1 ? "s" : ""}.`;
  }

  return undefined;
}

/**
 * Validates files for upload (type and count)
 */
export function validateFiles(
  currentFiles: File[],
  newFiles: File[],
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  // Validate file count
  const countError = validateFileCount(currentFiles, newFiles);
  if (countError) {
    errors.push(countError);
  }

  // Validate each file type
  newFiles.forEach((file) => {
    const typeError = validateFileType(file);
    if (typeError) {
      errors.push(`${file.name}: ${typeError}`);
    }
  });

  return {
    valid: errors.length === 0,
    errors,
  };
}
