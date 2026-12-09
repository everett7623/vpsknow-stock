import { prisma } from '@vpsknow/database';
import type { StockResult } from '@vpsknow/providers';
import { resolveRegion, toMonthlyUsdCents } from '@vpsknow/shared';
import {
  formatRestockMessage,
  isTelegramRecipientUnreachable,
  sendChannelMessage,
} from '@vpsknow/telegram';
import type { Logger } from 'pino';
import { claimSubscriberRateLimit } from './subscriber-rate-limit.js';

export interface RestockSubscription {
  providers: string[];
  regions: string[];
  categories: string[];
  maxPriceCents: number | null;
}

/**
 * Match subscription region filters against a free-text location.
 * Supports coarse regions (Asia, US West, …) and legacy city values (Tokyo → Asia).
 */
export function locationMatchesRegions(location: string, selectedRegions: string[]): boolean {
  if (selectedRegions.length === 0) return true;

  const resolvedLocation = resolveRegion(location);
  return selectedRegions.some((selected) => {
    if (selected === location) return true;
    const resolvedSelected = resolveRegion(selected);
    return resolvedSelected === resolvedLocation;
  });
}

export function matchesRestockSubscription(
  subscription: RestockSubscription,
  result: StockResult,
): boolean {
  if (subscription.providers.length > 0 && !subscription.providers.includes(result.provider)) {
    return false;
  }
  if (!locationMatchesRegions(result.location, subscription.regions)) {
    return false;
  }
  if (subscription.categories.length > 0 && !subscription.categories.includes(result.category)) {
    return false;
  }
  if (subscription.maxPriceCents !== null) {
    const monthlyUsdCents = toMonthlyUsdCents(
      result.price,
      result.currency,
      result.billingCycle,
    );
    if (monthlyUsdCents === null || monthlyUsdCents > subscription.maxPriceCents) {
      return false;
    }
  }
  return true;
}

export async function notifyRestockSubscribers(
  result: StockResult,
  affiliateUrl: string | undefined,
  logger: Logger,
): Promise<void> {
  try {
    const queryNow = new Date();
    const subscriptions = await prisma.subscription.findMany({
      where: {
        isActive: true,
        eventTypes: { has: 'restock' },
        OR: [{ mutedUntil: null }, { mutedUntil: { lte: queryNow } }],
      },
    });

    for (const subscription of subscriptions) {
      if (!matchesRestockSubscription(subscription, result)) continue;

      const now = new Date();
      const channelId = subscription.chatId.toString();
      if (!await claimSubscriberRateLimit(subscription.id, now)) {
        logger.debug(
          { telegramUserId: subscription.telegramUserId.toString() },
          'Subscriber notification rate limited',
        );
        continue;
      }

      try {
        const message = formatRestockMessage(result, affiliateUrl);
        const messageId = await sendChannelMessage(channelId, message, {
          parseMode: 'HTML',
          disableWebPagePreview: true,
        });
        await prisma.telegramMessage.create({
          data: { channelId, messageId, content: message, status: 'sent' },
        });
      } catch (error) {
        if (isTelegramRecipientUnreachable(error)) {
          await prisma.subscription.updateMany({
            where: { id: subscription.id },
            data: { isActive: false },
          });
          logger.warn(
            { telegramUserId: subscription.telegramUserId.toString() },
            'Deactivated subscription after permanent Telegram delivery failure',
          );
          continue;
        }
        logger.error(
          { telegramUserId: subscription.telegramUserId.toString(), err: error },
          'Failed to send subscriber restock notification',
        );
      }
    }
  } catch (error) {
    logger.error({ provider: result.provider, err: error }, 'Failed to query restock subscribers');
  }
}
