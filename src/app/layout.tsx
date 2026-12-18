import type { Metadata, Viewport } from "next"
import { Be_Vietnam_Pro, Noto_Sans } from "next/font/google"

import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { AuthProvider } from "@/lib/auth"

import "./globals.css"

const heading = Be_Vietnam_Pro({
  variable: "--font-heading-face",
  subsets: ["latin", "vietnamese"],
  weight: ["500", "600", "700"],
  display: "swap",
})

const body = Noto_Sans({
  variable: "--font-body",
  subsets: ["latin", "vietnamese"],
  display: "swap",
})

export const metadata: Metadata = {
  title: "UEH Knowledge Chat",
  description: "Trợ lý tra cứu tài liệu nội bộ UEH",
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#005f69",
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className={`${heading.variable} ${body.variable} h-full antialiased`}>
      <body className="min-h-full bg-background text-foreground">
        <AuthProvider>
          <TooltipProvider>{children}</TooltipProvider>
        </AuthProvider>
        <Toaster theme="light" position="top-right" richColors closeButton />
      </body>
    </html>
  )
}
