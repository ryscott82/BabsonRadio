import type { Metadata, Viewport } from 'next'
import './globals.css'
import './booth-kit.css'
import { AuthProvider } from '@/contexts/AuthContext'
import Nav from '@/components/Nav'
import Splash from '@/components/Splash'
import Footer from '@/components/Footer'
import AnnouncementBanner from '@/components/AnnouncementBanner'
import SetupBanner from '@/components/setup/SetupBanner'
import SetupPrompt from '@/components/setup/SetupPrompt'
import ReturnToBooth from '@/components/booth/ReturnToBooth'
import TermsGate from '@/components/TermsGate'
import AudioLightConfig from '@/components/AudioLightConfig'
import GuestFence from '@/components/GuestFence'
import SignInModal from '@/components/SignInModal'
import TapeAddress from '@/components/TapeAddress'
import FullViewQr from '@/components/FullViewQr'
import { THEME_SCRIPT } from '@/lib/themeScript'

// Colors the browser's address bar to match the walnut top bar. ThemeToggle and the head script follow the chosen theme.
export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#4a2d1b' },
    { media: '(prefers-color-scheme: dark)', color: '#2b1a10' },
  ],
}

export const metadata: Metadata = {
  metadataBase: new URL('https://babsonradio.com'),
  title: 'Babson Radio',
  description: 'The first all-internet radio station in the United States. Student-run at Babson College, since 1998.',
  openGraph: {
    title: 'Babson Radio',
    description: 'The first all-internet radio station in the United States. Student-run at Babson College, since 1998.',
    siteName: 'Babson Radio',
  },
  twitter: { card: 'summary_large_image' },
  // Pinterest's "Save" button and extension honor this opt-out on every page.
  other: { pinterest: 'nopin', 'pinterest-rich-pin': 'false' },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-dvh flex flex-col bg-br-dk-bg text-br-dk-text">
        <AuthProvider>
          <GuestFence />
          <ReturnToBooth />
          <Splash />
          <SignInModal />
          <Nav />
          <SetupBanner />
          <SetupPrompt />
          <TermsGate />
          <AudioLightConfig />
          <TapeAddress />
          <FullViewQr />
          <main className="hw-stage hw-main relative z-[1] pt-[calc(4rem+var(--setup-h,0px))] pb-12 flex-1">
            <AnnouncementBanner />
            {children}
          </main>
          <Footer />
        </AuthProvider>
      </body>
    </html>
  )
}
