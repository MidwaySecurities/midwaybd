export const metadata = {
    title: 'Link BO Account',
    description: 'Link your existing BO account with Midway Securities to access your brokerage account and live stock trading services.',
    authors: [{ name: 'Midway Securities Limited' }],
    alternates: {
        canonical: 'https://www.midwaybd.com/link-bo-account',
    },
    openGraph: {
        title: 'Link BO Account | Midway Securities',
        description: 'Link your existing BO account with Midway Securities to access your brokerage account and live stock trading services.',
        url: 'https://www.midwaybd.com/link-bo-account',
        type: 'website',
        images: [{ url: 'https://www.midwaybd.com/og/link-bo-account.png' }],
    },
    twitter: {
        card: 'summary_large_image',
        title: 'Link BO Account | Midway Securities',
        description: 'Link your existing BO account with Midway Securities to access your brokerage account and live stock trading services.',
        images: ['https://www.midwaybd.com/og/link-bo-account.png'],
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