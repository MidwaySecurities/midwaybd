export const metadata = {
    title: 'Frequently Asked Questions | Midway Securities',
    description: 'Answers to common questions about opening a BO account, trading on the DSE, deposits, withdrawals and QuickTrade Pro.',
    authors: [{ name: 'Midway Securities Limited' }],
    alternates: {
        canonical: 'https://midwaybd.com/frequently-asked-question',
    },
    openGraph: {
        title: 'Frequently Asked Questions | Midway Securities',
        description: 'Answers to common questions about opening a BO account, trading on the DSE, deposits, withdrawals and QuickTrade Pro.',
        url: 'https://midwaybd.com/frequently-asked-question',
        type: 'website',
        images: [{ url: 'https://midwaybd.com/og/faq.png' }],
    },
    twitter: {
        card: 'summary_large_image',
        title: 'Midway Securities Branch Locations',
        description: 'Answers to common questions about opening a BO account, trading on the DSE, deposits, withdrawals and QuickTrade Pro.',
    },
    robots: {
        index: true,
        follow: true,
    },
}

export default function FaqLayout({ children }) {
  return (
    <>
      <body>
        <main>{children}</main>
      </body>
    </>
  );
}