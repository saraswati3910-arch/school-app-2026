import { Redirect } from "expo-router";

// All Accounting entry points use the same dedicated root screen.
export default function AccountingWorkspaceRedirect() {
  return <Redirect href="/accounting" />;
}
