"use client";
import { CrashScreen } from "@/components/CrashScreen";

export default function GlobalError({ error }: { error: Error }) {
  return (
    <html lang="pt-BR">
      <body style={{ margin: 0, background: "#f7f4ee" }}>
        <CrashScreen error={error} />
      </body>
    </html>
  );
}
