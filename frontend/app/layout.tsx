import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GuardianAngel | 문서 보안의 새로운 기준",
  description: "중요한 PDF를 안전하게 공유하고 열람하세요.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
