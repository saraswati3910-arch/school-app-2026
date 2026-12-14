export function getSchoolPushRegistrationKey(input: {
  workspaceKey?: string;
  email: string;
  role: string;
}) {
  return `${input.workspaceKey ?? "school"}:${input.email.trim().toLowerCase()}:${input.role}`;
}
