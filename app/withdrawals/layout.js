export const metadata = {
    title: 'Withdraw Funds from Your BO Account | Midway Securities',
    description: 'Withdraw matured funds to your bank account free of charge. Portal requests made before 12 PM on a working day arrive by the next working day.',
    authors: [{ name: 'Midway Securities Limited' }],
    alternates: {
        canonical: 'https://www.midwaybd.com/withdrawals',
    },
    openGraph: {
        title: 'Withdraw Funds from Your BO Account | Midway Securities',
        description: 'Withdraw matured funds to your bank account free of charge. Portal requests made before 12 PM on a working day arrive by the next working day.',
        url: 'https://www.midwaybd.com/withdrawals',
        type: 'website',
        images: [{ url: 'https://www.midwaybd.com/og/withdrawals.png' }],
    },
    twitter: {
        card: 'summary_large_image',
        title: 'Withdraw Funds from Your BO Account | Midway Securities',
        description: 'Withdraw matured funds to your bank account free of charge. Portal requests made before 12 PM on a working day arrive by the next working day.',
        images: ['https://www.midwaybd.com/og/withdrawals.png'],
    },
    robots: {
        index: true,
        follow: true,
    },
}

export default function WithdrawlLayout({ children }) {
  return (
    <>
        <main>{children}</main>
    </>
  );
}