export function getSchoolPushRegistrationKey(input: {
  workspaceKey?: string;
  email: string;
  role: string;
  homeClass?: number;
}) {
  return `${input.workspaceKey ?? "school"}:${input.email.trim().toLowerCase()}:${input.role}:${input.homeClass ?? "no-home-class"}`;
}
