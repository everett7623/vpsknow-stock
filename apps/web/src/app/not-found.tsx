import Link from 'next/link';
import { getDictionary } from '@/lib/i18n/get-locale';

export default async function NotFound(): Promise<React.JSX.Element> {
  const { locale } = await getDictionary();
  const isZh = locale === 'zh';

  return (
    <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-4 py-16 text-center">
      <p className="font-mono text-sm font-medium text-stock">404</p>
      <h1 className="mt-2 text-2xl font-bold text-foreground">
        {isZh ? '页面不存在或套餐已下架' : 'Page not found'}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {isZh
          ? '该商家或套餐链接可能已变更，你可以返回库存监控页继续筛选。'
          : 'The requested provider or plan could not be found. Browse live stock instead.'}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link
          href="/providers"
          className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-foreground hover:bg-stock-strong"
        >
          {isZh ? '查看实时库存' : 'Browse Live Stock'}
        </Link>
        <Link
          href="/"
          className="rounded-md border border-border bg-card px-4 py-2 text-sm text-foreground hover:bg-muted"
        >
          {isZh ? '返回首页' : 'Back Home'}
        </Link>
      </div>
    </main>
  );
}
