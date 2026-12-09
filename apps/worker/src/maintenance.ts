import { prisma } from '@vpsknow/database';

export const STOCK_CHECK_RETENTION_DAYS = 14;
export const OFFER_DELIVERY_RETENTION_DAYS = 30;
export const TELEGRAM_MESSAGE_RETENTION_DAYS = 90;
export const AFFILIATE_CLICK_RETENTION_DAYS = 180;

export interface RetentionSummary {
  stockChecksDeleted: number;
  offerDeliveriesDeleted: number;
  telegramMessagesDeleted: number;
  affiliateClicksDeleted: number;
  cutoff: Date;
}

const DAY_MS = 24 * 60 * 60 * 1_000;

export async function runDataRetention(now = new Date()): Promise<RetentionSummary> {
  const cutoff = new Date(now.getTime() - STOCK_CHECK_RETENTION_DAYS * DAY_MS);
  const deliveryCutoff = new Date(now.getTime() - OFFER_DELIVERY_RETENTION_DAYS * DAY_MS);
  const messageCutoff = new Date(now.getTime() - TELEGRAM_MESSAGE_RETENTION_DAYS * DAY_MS);
  const clickCutoff = new Date(now.getTime() - AFFILIATE_CLICK_RETENTION_DAYS * DAY_MS);

  const stockChecks = await prisma.stockCheck.deleteMany({
    where: { checkedAt: { lt: cutoff } },
  });

  const offerDeliveries = prisma.offerSubscriberDelivery?.deleteMany
    ? await prisma.offerSubscriberDelivery.deleteMany({
        where: {
          status: { in: ['sent', 'cancelled'] },
          updatedAt: { lt: deliveryCutoff },
        },
      })
    : { count: 0 };

  const telegramMessages = prisma.telegramMessage?.deleteMany
    ? await prisma.telegramMessage.deleteMany({
        where: {
          sentAt: { lt: messageCutoff },
          stockEventId: null,
        },
      })
    : { count: 0 };

  const affiliateClicks = prisma.affiliateClick?.deleteMany
    ? await prisma.affiliateClick.deleteMany({
        where: { clickedAt: { lt: clickCutoff } },
      })
    : { count: 0 };

  return {
    stockChecksDeleted: stockChecks.count,
    offerDeliveriesDeleted: offerDeliveries.count,
    telegramMessagesDeleted: telegramMessages.count,
    affiliateClicksDeleted: affiliateClicks.count,
    cutoff,
  };
}
