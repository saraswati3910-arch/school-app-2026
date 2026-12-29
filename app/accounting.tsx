import AccountingScreen, { ErrorBoundary } from "@/components/accounting-screen";

// Keep Accounting on a dedicated root route. This avoids mounting the fee ledger
// inside the tab navigator and preserves a visible route-level error boundary.
export default AccountingScreen;
export { ErrorBoundary };
