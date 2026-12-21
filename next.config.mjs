/** @type {import('next').NextConfig} */
const nextConfig = {
    async redirects() {
        return [
            {
                source: '/blog/:slug',
                destination: 'https://blog.midwaybd.com/learn/:slug',
                permanent: true,
            },
            {
                source: '/blogs.html',
                destination: '/blog',
                permanent: true,
            },
            {
                source: '/open-a-bo-account.html',
                destination: 'https://portal.midwaybd.com/bo/portal-login',
                permanent: true,
            },
            {
                source: '/mobile-app.html',
                destination: '/mobile-app',
                permanent: true,
            },
            {
                source: '/blog/open-bo-account-free-bangladesh',
                destination: 'https://portal.midwaybd.com/bo/portal-login',
                permanent: true,
            },
            {
                source: '/bangla-bo-account.html',
                destination: 'https://portal.midwaybd.com/bo/portal-login',
                permanent: true,
            },
            {
                source: '/boaccountrefface.html',
                destination: 'https://portal.midwaybd.com/bo/portal-login',
                permanent: true,
            },
            {
                source: '/blog/bo-account-opening-rules-bangladesh',
                destination: 'https://portal.midwaybd.com/bo/portal-login',
                permanent: true,
            },
            {
                source: '/faq/how-do-i-open-a-bo-account',
                destination: 'https://midwaybd.com/new-investor',
                permanent: true,
            },
            {
                source: '/faq/what-is-a-bo-account',
                destination: 'https://midwaybd.com/new-investor',
                permanent: true,
            },
            {
                source: '/faq/category/bo-account',
                destination: 'https://midwaybd.com/new-investor',
                permanent: true,
            },
            {
                source: '/faq/what-documents-are-required-to-open-a-bo-account',
                destination: 'https://midwaybd.com/new-investor',
                permanent: true,
            },
            {
                source: '/blog/open-a-bo-account-in-3-easy-steps',
                destination: 'https://portal.midwaybd.com/bo/portal-login',
                permanent: true,
            },
            {
                source: '/taka-deposit.html',
                destination: '/deposit',
                permanent: true,
            },
            {
                source: '/mobilemoney.html',
                destination: '/deposit?tab=mobile',
                permanent: true,
            },
            {
                source: '/credit-card-deposit.html',
                destination: '/deposit?tab=credit',
                permanent: true,
            },
            {
                source: '/our-branches.html',
                destination: '/our-branches',
                permanent: true,
            },
            {
                source: '/contact-us.html',
                destination: '/contact-us',
                permanent: true,
            },
            {
                source: '/faq',
                destination: '/contact-us',
                permanent: true,
            },
            {
                source: '/pricing.html',
                destination: '/pricing',
                permanent: true,
            },
            {
                source: '/link-account.html',
                destination: '/link-bo-account',
                permanent: true,
            },
            {
                source: '/faq.html',
                destination: '/frequently-asked-question',
                permanent: true,
            },
            {
                source: '/price.html',
                destination: '/pricing',
                permanent: true,
            },
            {
                source: '/nrb-bo-account.html',
                destination: 'https://portal.midwaybd.com/bo/portal-login',
                permanent: true,
            },
            {
                source: '/open-joint-bo-account.html',
                destination: 'https://portal.midwaybd.com/bo/portal-login',
                permanent: true,
            },
            {
                source: '/blog.html',
                destination: 'https://blog.midwaybd.com',
                permanent: true,
            },
            {
                source: '/visual-research.html',
                destination: 'https://blog.midwaybd.com/research',
                permanent: true,
            },
            {
                source: '/taka-withdraw.html',
                destination: '/withdrawals',
                permanent: true,
            },
            {
                source: '/latest-stock-market-news/5171615',
                destination: 'https://blog.midwaybd.com/research',
                permanent: true,
            },
            {
                source: '/latest-stock-market-news/4385752',
                destination: 'https://blog.midwaybd.com/research',
                permanent: true,
            },
            {
                source: '/latest-stock-market-news/8760988',
                destination: 'https://blog.midwaybd.com/research',
                permanent: true,
            },
            {
                source: '/latest-market-news/9640849',
                destination: 'https://blog.midwaybd.com/research',
                permanent: true,
            },
            {
                source: '/blog/bo-account-transfer',
                destination: 'https://blog.midwaybd.com/learn/how-to-switch-stock-brokers-in-bangladesh-with-a-link-bo-account',
                permanent: true,
            },
            {
                source: '/latest-stock-market-news/6764533',
                destination: 'https://blog.midwaybd.com/research',
                permanent: true,
            },
            {
                source: '/blog/quicktrade-pro',
                destination: 'https://blog.midwaybd.com/bn/learn/quicktrade-pro-demo-app',
                permanent: true,
            },
            {
                source: '/latest-stock-market-news/1797624',
                destination: 'https://blog.midwaybd.com/research',
                permanent: true,
            },
            {
                source: '/g-sec/treasury-auction-calendar-september-2026',
                destination: '/treasury-bond-center/auction-calendar',
                permanent: true,
            },
            {
                source: '/g-sec/government-securities-auction-calendar-march-2024',
                destination: '/treasury-bond-center/auction-calendar',
                permanent: true,
            },
            {
                source: '/g-sec/treasury-auction-calendar-june-2026',
                destination: '/treasury-bond-center/auction-calendar',
                permanent: true,
            },
            {
                source: '/latest-stock-market-news/5719876',
                destination: 'https://blog.midwaybd.com/research',
                permanent: true,
            },
            {
                source: '/latest-stock-market-news/1780947',
                destination: 'https://blog.midwaybd.com/research',
                permanent: true,
            },
            {
                source: '/latest-stock-market-news/1062836',
                destination: 'https://blog.midwaybd.com/research',
                permanent: true,
            },
            {
                source: '/blog/basics-of-share-market-explained-part-2',
                destination: 'https://blog.midwaybd.com/learn/how-to-start-investing-in-the-bangladesh-stock-market-a-beginners-guide',
                permanent: true,
            }
        ]
    },
    reactStrictMode: true,
    images: {
        remotePatterns: [
            {
                protocol: 'https',
                hostname: 'www.midwaybd.com',
                port: '',
                pathname: '/uploads/**',
            },
            {
                protocol: 'https',
                hostname: 'cdbl.com.bd',
                port: '',
                pathname: '/assets/img/**',
            },
            {
                protocol: 'https',
                hostname: 'www.dsebd.org',
                port: '',
                pathname: '/assets/images/**',
            },
            {
                protocol: 'https',
                hostname: 'sec.gov.bd',
                port: '',
                pathname: '/images/**',
            },
            {
                protocol: 'https',
                hostname: 'images.unsplash.com',
                port: '',
                pathname: '/**',
            },
            {
                protocol: 'https',
                hostname: 'cdn.pixabay.com',
                port: '',
                pathname: '/photo/**',
            },
            {
                protocol: 'https',
                hostname: 'cdn-icons-png.flaticon.com',
                port: '',
            },
            {
                protocol: 'https',
                hostname: 'upload.wikimedia.org',
                port: '',
                pathname: '/wikipedia/commons/**',
            },
            {
                protocol: 'https',
                hostname: 'www.bracbank.com',
                port: '',
                pathname: '/client_end/img/bb/**',
            },
            {
                protocol: 'https',
                hostname: 'www.squarepharma.com.bd',
                port: '',
                pathname: '/images/**',
            },
            {
                protocol: 'https',
                hostname: 'platform.biniyog.com.bd',
                port: '',
                pathname: '/assets/logo/company/**',
            }
        ],
    },
    experimental: {
        appDir: true,
    },
    allowedDevOrigins: ['192.168.1.246:3000'],
    outputFileTracingExcludes: ['**/node_modules/next/dist/server/future/route-modules/**'],
};

export default nextConfig;
