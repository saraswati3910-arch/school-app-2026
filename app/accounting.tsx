import { Redirect } from "expo-router";

// Preserve old bookmarks while opening Accounting inside the main tab navigator.
export default function AccountingRedirect() {
  return <Redirect href="/accounting-workspace" />;
}
