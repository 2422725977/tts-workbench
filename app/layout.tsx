import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fish TTS 工作台",
  description: "基于 Fish Audio 的文字转语音 Web 工作台",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
