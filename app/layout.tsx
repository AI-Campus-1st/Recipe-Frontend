import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { PretendardStylesheet } from "@/components/PretendardStylesheet";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import { AppShell } from "./AppShell";
import { Providers } from "./providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "요리담",
  description: "저장한 레시피로 주간 식단과 장보기를 계획합니다.",
  applicationName: "요리담",
  appleWebApp: { capable: true, title: "요리담", statusBarStyle: "default" },
  icons: {
    icon: [
      { url: "/icons/yoridam-v2-favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/yoridam-v2-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/icons/yoridam-v2-apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <head>
        {/* Pretendard is the brand font (BASE.md §1.3); its stylesheet loads non-blocking in <PretendardStylesheet /> */}
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="anonymous" />
      </head>
      <body>
        <ServiceWorkerRegister />
        <PretendardStylesheet />
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
