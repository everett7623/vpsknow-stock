'use client';

import Link from 'next/link';
import { useLocale } from '@/components/locale-provider';

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}): React.JSX.Element {
  const { locale } = useLocale();
  const isZh = locale === 'zh';

  return (
    <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-4 py-16 text-center">
      <p className="font-mono text-sm font-medium text-danger">ERROR</p>
      <h1 className="mt-2 text-2xl font-bold text-foreground">
        {isZh ? '数据加载暂时异常' : 'Something went wrong'}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {isZh
          ? '库存服务可能正在短暂刷新，请稍后重试。'
          : 'The stock service encountered a temporary error. Please try again.'}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-foreground hover:bg-stock-strong"
        >
          {isZh ? '重新加载' : 'Try Again'}
        </button>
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
