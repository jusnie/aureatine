const ACCOUNT_ROUTES = ['/profile', '/member-card', '/tasks', '/orders', '/admin', '/login', '/signup', '/forgot-password', '/reset-password', '/inbox']

export default function MobileTabBar({ page, session, Link, Icon }) {
  const chatEnabled = import.meta.env.VITE_CHAT_ENABLED !== 'false'
  const tabs = [
    { to: '/', label: 'Home', icon: 'star', current: page === '/' },
    { to: '/menu', label: 'Menu', icon: 'cup', current: page === '/menu' },
    ...(chatEnabled ? [{ assistant: true, label: 'AI', icon: 'bot' }] : []),
    { to: session ? '/profile' : '/login', label: 'Settings', icon: 'sliders', current: ACCOUNT_ROUTES.includes(page) },
  ]
  const openAssistant = () => window.dispatchEvent(new Event('aureatine:open-chat'))
  return <nav className="mobile-tabbar" aria-label="App navigation">
    {tabs.map(tab => tab.assistant
      ? <button key={tab.label} type="button" onClick={openAssistant} aria-haspopup="dialog"><Icon name={tab.icon} size={20}/><span>{tab.label}</span></button>
      : <Link key={tab.label} to={tab.to} aria-current={tab.current ? 'page' : undefined}><Icon name={tab.icon} size={20}/><span>{tab.label}</span></Link>)}
  </nav>
}
