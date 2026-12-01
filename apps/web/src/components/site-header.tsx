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
    <header className="sticky top-0 z-40 border-b border-border/80 bg-background/85 backdrop-blur-md">
      <div
        className={
          isProviders
            ? 'flex w-full items-center justify-between gap-3 px-3 py-3 sm:gap-4 sm:px-4 lg:px-5'
            : 'mx-auto flex w-full max-w-[1440px] items-center justify-between gap-3 px-3 py-3 sm:gap-4 sm:px-5 lg:px-6'
        }
      >
        <Link
          href="/"
          className="min-w-0 shrink rounded-md transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <BrandLogo size="sm" />
        </Link>
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
          <nav
            aria-label="Primary navigation"
            className="flex min-w-0 items-center gap-1.5 overflow-x-auto text-sm text-muted-foreground [-webkit-overflow-scrolling:touch] sm:gap-3"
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
                      ? 'shrink-0 rounded-md px-1.5 py-1 font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:px-0 sm:py-0'
                      : 'shrink-0 rounded-md px-1.5 py-1 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:px-0 sm:py-0'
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
              className="shrink-0 rounded-md bg-accent px-2.5 py-1 text-xs font-medium text-accent-foreground transition-colors hover:bg-stock-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:text-sm"
            >
              {dictionary.nav.alerts}
            </a>
            <a
              href="https://t.me/vpsknow_offers"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden shrink-0 rounded-md hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:inline"
            >
              {dictionary.nav.channel}
            </a>
          </nav>
          <div className="ml-0.5 flex shrink-0 items-center gap-1.5 sm:ml-1">
            <LocaleSwitcher />
            <ThemeToggle />
          </div>
        </div>
      </div>
    </header>
  );
}
