import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "通用 TTS 工作台",
  description: "多供应商可切换的文字转语音工作台，支持语音克隆与批量合成",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
