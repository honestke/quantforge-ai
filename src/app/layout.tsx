import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Sidebar } from "@/components/sidebar";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "QuantForge AI", template: "%s · QuantForge AI" },
  description: "Unified quantitative trading ecosystem: strategy lab, backtesting, broker connectivity, news intelligence and research.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex font-sans">
        <Sidebar />
        <main className="flex-1 min-w-0 px-6 py-6 lg:px-10">{children}</main>
      </body>
    </html>
  );
}
