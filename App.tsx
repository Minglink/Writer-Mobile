import React from "react";
import { SafeAreaProvider, initialWindowMetrics } from "react-native-safe-area-context";
import { WriterMobileProvider } from "./src/state/WriterMobileContext";
import { MobileWorkbenchShell } from "./src/ui/MobileWorkbenchShell";

export default function App() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <WriterMobileProvider>
        <MobileWorkbenchShell />
      </WriterMobileProvider>
    </SafeAreaProvider>
  );
}
