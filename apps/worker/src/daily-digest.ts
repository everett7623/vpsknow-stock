import { prisma } from '@vpsknow/database';
import { ACTIVE_PROVIDER_SLUGS, buildStockGoUrl, currencyPrefix, sleep } from '@vpsknow/shared';
import {
  formatDailyStockDigest,
  sendChannelMessage,
  type DigestProductLine,
} from '@vpsknow/telegram';
import type { Logger } from 'pino';

const PUBLIC_CHANNEL_ID = process.env.TELEGRAM_OFFERS_CHANNEL_ID?.trim() || '@vpsknow_offers';
const TELEGRAM_MAX_LENGTH = 3900;
const DIGEST_CHUNK_PACING_MS = 3_500;

function billingLabel(cycle: string): string {
  switch (cycle) {
    case 'monthly':
      return '月付';
    case 'quarterly':
      return '季付';
    case 'semi-annually':
      return '半年付';
    case 'annually':
      return '年付';
    case 'biennially':
      return '两年付';
    case 'triennially':
      return '三年付';
    default:
      return cycle;
  }
}

function formatRam(ramMb: number | null): string {
  if (!ramMb || ramMb <= 0) return '?';
  if (ramMb >= 1024) {
    const gb = ramMb / 1024;
    return Number.isInteger(gb) ? `${gb}GB` : `${Number(gb.toFixed(1))}GB`;
  }
  return `${ramMb}MB`;
}

function splitOversizedBlock(block: string, maxLength: number): string[] {
  if (block.length <= maxLength) return [block];
  const parts: string[] = [];
  let current = '';
  for (const line of block.split('\n')) {
    if (line.length > maxLength) {
      if (current) {
        parts.push(current);
        current = '';
      }
      for (let i = 0; i < line.length; i += maxLength) {
        parts.push(line.slice(i, i + maxLength));
      }
      continue;
    }
    const next = current ? `${current}\n${line}` : line;
    if (next.length > maxLength && current) {
      parts.push(current);
      current = line;
    } else {
      current = next;
    }
  }
  if (current) parts.push(current);
  return parts;
}

function chunkMessages(text: string): string[] {
  if (text.length <= TELEGRAM_MAX_LENGTH) return [text];

  const chunks: string[] = [];
  const rawParts = text.split('\n\n').flatMap((part) => splitOversizedBlock(part, TELEGRAM_MAX_LENGTH));
  let current = '';
  for (const part of rawParts) {
    const next = current ? `${current}\n\n${part}` : part;
    if (next.length > TELEGRAM_MAX_LENGTH && current) {
      chunks.push(current);
      current = part;
    } else {
      current = next;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export type DailyDigestSummary = {
  products: number;
  providers: number;
  messagesSent: number;
};

/**
 * Push a Chinese daily in-stock digest to the public offers channel.
 */
export async function publishDailyStockDigest(logger: Logger): Promise<DailyDigestSummary> {
  const products = await prisma.product.findMany({
    where: {
      inStock: true,
      availabilitySource: 'live',
      provider: {
        isActive: true,
        slug: { in: [...ACTIVE_PROVIDER_SLUGS] },
      },
    },
    include: {
      provider: { select: { slug: true, name: true } },
    },
    orderBy: [{ provider: { name: 'asc' } }, { priceCents: 'asc' }],
  });

  if (products.length === 0) {
    logger.info('Daily digest skipped — no in-stock live products');
    return { products: 0, providers: 0, messagesSent: 0 };
  }

  const lines: DigestProductLine[] = products.map((product) => {
    const ram = formatRam(product.ramMb);
    const storage =
      product.storageGb && product.storageGb > 0
        ? `${product.storageGb}GB-${product.storageType || 'SSD'}`
        : '?';
    const bandwidth =
      product.bandwidthLabel?.trim() ||
      (product.bandwidthTb && product.bandwidthTb > 0 ? `${product.bandwidthTb}TB` : '?');
    const cpu = product.cpu?.trim() || '?';
    const price = `${billingLabel(product.billingCycle)} ${currencyPrefix(product.currency)}${(product.priceCents / 100).toFixed(2)}`;

    return {
      provider: product.provider.name,
      planName: product.planName,
      location: product.location,
      lineType: product.lineType,
      specs: `${cpu} / ${ram} / ${storage} / ${bandwidth}`,
      price,
      orderUrl: buildStockGoUrl(product.provider.slug, product.productId),
    };
  });

  const message = formatDailyStockDigest(lines);
  const chunks = chunkMessages(message);
  let messagesSent = 0;

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i]!;
    if (i > 0) {
      await sleep(DIGEST_CHUNK_PACING_MS);
    }
    const messageId = await sendChannelMessage(PUBLIC_CHANNEL_ID, chunk, {
      disableWebPagePreview: true,
    });
    await prisma.telegramMessage.create({
      data: {
        channelId: PUBLIC_CHANNEL_ID,
        messageId,
        content: chunk,
        status: 'digest',
      },
    });
    messagesSent += 1;
  }

  const providers = new Set(lines.map((line) => line.provider)).size;
  logger.info(
    { products: lines.length, providers, messagesSent },
    'Daily stock digest published',
  );

  return { products: lines.length, providers, messagesSent };
}
