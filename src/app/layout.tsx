import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { asset } from "@/lib/paths";
import { StoreProvider } from "@/store/StoreProvider";
import { SyncProvider } from "@/store/SyncProvider";
import { ToastProvider } from "@/components/ui";
import { ServiceWorker } from "@/components/ServiceWorker";
import { TextFixer } from "@/components/TextFixer";
import { GcalSync } from "@/components/GcalSync";
import { ERROR_SCRIPT } from "@/lib/errorReport";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });

export const metadata: Metadata = {
  title: "NORTE",
  description: "Direção para uma vida com propósito. Rotina, leitura, família e um assistente que ajuda a organizar o dia.",
  applicationName: "NORTE",
  appleWebApp: { capable: true, title: "NORTE", statusBarStyle: "black-translucent" },
  icons: {
    icon: [{ url: asset("/icon.svg"), type: "image/svg+xml" }],
    apple: asset("/icon-192.png"),
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0e2a45",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={inter.variable}>
      <body>
        <script dangerouslySetInnerHTML={{ __html: ERROR_SCRIPT }} />
        <StoreProvider>
          <SyncProvider>
            <ToastProvider>
              <div className="app">{children}</div>
              <GcalSync />
            </ToastProvider>
          </SyncProvider>
        </StoreProvider>
        <ServiceWorker />
        <TextFixer />
      </body>
    </html>
  );
}
