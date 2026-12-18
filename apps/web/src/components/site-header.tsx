'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BrandLogo } from '@/components/brand-logo';
import { LocaleSwitcher } from '@/components/locale-switcher';
import { ThemeToggle } from '@/components/theme-toggle';
import { useLocale } from '@/components/locale-provider';
import { botSubscribeUrl } from '@/lib/utils';

function isActivePath(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  if (href === '/providers') {
    return (
      pathname === '/providers' ||
      pathname.startsWith('/providers/') ||
      pathname.startsWith('/provider/')
    );
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteHeader(): React.JSX.Element {
  const pathname = usePathname();
  const isProviders = pathname.startsWith('/providers');
  const { dictionary } = useLocale();

  const links = [
    { href: '/', label: dictionary.nav.home },
    { href: '/providers', label: dictionary.nav.stock },
    { href: '/offers', label: dictionary.nav.offers },
  ] as const;

  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-background/90 backdrop-blur-md">
      <div
        className={
          isProviders
            ? 'flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2.5 sm:flex-nowrap sm:gap-4 sm:px-4 sm:py-3 lg:px-5'
            : 'mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2.5 sm:flex-nowrap sm:gap-4 sm:px-5 sm:py-3 lg:px-6'
        }
      >
        <Link
          href="/"
          className="shrink-0 rounded-md transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <BrandLogo size="sm" />
        </Link>
        <div className="flex shrink-0 items-center gap-1.5 sm:order-3">
          <LocaleSwitcher />
          <ThemeToggle />
        </div>
        <nav
          aria-label="Primary navigation"
          className="order-3 flex w-full items-center gap-2 overflow-x-auto border-t border-border/50 pt-2 text-sm text-muted-foreground [-webkit-overflow-scrolling:touch] sm:order-2 sm:ml-auto sm:w-auto sm:gap-3 sm:border-t-0 sm:pt-0"
        >
          {links.map((link) => {
            const active = isActivePath(pathname, link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? 'page' : undefined}
                className={
                  active
                    ? 'shrink-0 rounded-md px-1.5 py-1 font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-0 sm:py-0'
                    : 'shrink-0 rounded-md px-1.5 py-1 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-0 sm:py-0'
                }
              >
                {link.label}
              </Link>
            );
          })}
          <a
            href={botSubscribeUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 rounded-md bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground transition-colors hover:bg-stock-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-sm"
          >
            {dictionary.nav.alerts}
          </a>
          <a
            href="https://t.me/vpsknow_offers"
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 rounded-md px-1.5 py-1 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-0 sm:py-0"
          >
            {dictionary.nav.channel}
          </a>
        </nav>
      </div>
    </header>
  );
}
