const isProduction = process.env.VERCEL_ENV === "production"
export const metadata = {
    title: 'QuickTrade Pro Mobile Trading App | Midway Securities',
    description: 'Trade DSE stocks on the go with QuickTrade Pro by Midway Securities. Live market data, advanced charts and portfolio tracking on Android and iOS.',
    authors: [{ name: 'Midway Securities Limited' }],
    alternates: {
        canonical: 'https://www.midwaybd.com/mobile-app',
    },
    openGraph: {
        title: 'QuickTrade Pro Mobile Trading App | Midway Securities',
        description: 'Trade DSE stocks on the go with QuickTrade Pro by Midway Securities. Live market data, advanced charts and portfolio tracking on Android and iOS.',
        url: 'https://www.midwaybd.com/mobile-app',
        type: 'website',
        images: [{ url: 'https://www.midwaybd.com/og/quicktrade-pro.png' }],
    },
    twitter: {
        card: 'summary_large_image',
        title: 'QuickTrade Pro Mobile Trading App | Midway Securities',
        description: 'Trade DSE stocks on the go with QuickTrade Pro by Midway Securities. Live market data, advanced charts and portfolio tracking on Android and iOS.',
        images: ['https://www.midwaybd.com/og/quicktrade-pro.png'],
    },
    robots: {
        index: true,
        follow: true,
    },
}

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <main>{children}</main>
      </body>
    </html>
  );
}