export function getSchoolPushRegistrationKey(input: {
  workspaceKey?: string;
  email: string;
  role: string;
  homeClass?: number;
}) {
  const baseKey = `${input.workspaceKey ?? "school"}:${input.email.trim().toLowerCase()}:${input.role}`;
  return input.homeClass === undefined ? baseKey : `${baseKey}:${input.homeClass}`;
}
