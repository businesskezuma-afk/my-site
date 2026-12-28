export const metadata = {
  title: 'Kezrblx Store - Roblox & Digital Marketplace',
  description: 'Find available Roblox, Minecraft, and Digital Accounts quickly and easily. 100% Legit & Trusted!',
  openGraph: {
    title: 'Kezrblx Store - Roblox & Digital Marketplace',
    description: 'Find available Roblox, Minecraft, and Digital Accounts quickly and easily. 100% Legit & Trusted!',
    images: ['https://kezrblx.xyz/kezuma-preview.jpg'],
    type: 'website', url: 'https://kezrblx.vercel.app'
  }
}

export default function Layout({children}) {
  return <html lang="en"><head>
    <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='black'/><text x='50%' y='55%' dominant-baseline='middle' text-anchor='middle' fill='%23ff0033' font-family='Arial, sans-serif' font-weight='900' font-size='75'>K</text></svg>" />
    {['store-base','storefront','support','market'].map(name =>
      <link key={name} rel="stylesheet" href={'/'+name+'.css'} />
    )}
  </head><body>{children}</body></html>
}
