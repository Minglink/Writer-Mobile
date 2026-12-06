import React from "react";
import { WriterMobileProvider } from "./src/state/WriterMobileContext";
import { MobileWorkbenchShell } from "./src/ui/MobileWorkbenchShell";

export default function App() {
  return (
    <WriterMobileProvider>
      <MobileWorkbenchShell />
    </WriterMobileProvider>
  );
}
