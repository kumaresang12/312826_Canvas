import { getStoredUserData } from "../auth/authUtils";

const DEFAULT_JOB_TITLE = "Client Account Lead";

export function getUserJobTitle(): string {
  const claims = getStoredUserData();
  const jobTitle = claims?.jobTitle;
  if (typeof jobTitle !== "string") {
    return DEFAULT_JOB_TITLE;
  }

  const normalizedJobTitle = jobTitle.trim();
  return normalizedJobTitle || DEFAULT_JOB_TITLE;
}
