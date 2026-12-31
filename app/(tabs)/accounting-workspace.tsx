import AccountingScreen from "@/components/accounting-screen";

// Mount the accounting screen directly in the tab navigator. Redirecting from
// a tab route to a second root-stack route can leave Android navigation stuck
// during the tab transition; the dedicated /accounting route remains available
// for direct links and web navigation.
export default function AccountingWorkspace() {
  return <AccountingScreen />;
}
