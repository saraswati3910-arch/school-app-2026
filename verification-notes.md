# Final Verification Notes

The live school dashboard loaded successfully and displayed the **Sign in** control labelled “Sign in and synchronize school register”. The published-browser callback previously risked using a temporary preview API address. The OAuth routing now uses the current `*.manus.space` origin for both API requests and the callback, while preview builds retain their paired API hostname.

The redirect construction has automated coverage, local preview and API are reachable, and protected register sync correctly rejects an unauthenticated request. A final live staff sign-in must be performed after publishing this corrected checkpoint; no Gmail password was requested or entered during verification.

The reported “Authorize params not found” notice was reproduced against the public authorization page configuration. The login link now requests a fresh authorization state while retaining the required app ID, callback URI, state, and response flow. Direct inspection of the refreshed public URL reaches the school-specific sign-in screen without that missing-parameter notice before an account is selected.
