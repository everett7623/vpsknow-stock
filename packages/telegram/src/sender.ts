import { Bot, GrammyError } from 'grammy';

let bot: Bot | null = null;

function getBot(): Bot {
  if (!bot) {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    if (!token) throw new Error('TELEGRAM_BOT_TOKEN is not set');
    bot = new Bot(token);
  }
  return bot;
}

const NON_RETRYABLE_STATUS_CODES = new Set([400, 401, 403, 404]);
const MAX_RETRY_AFTER_MS = 60_000;

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function retryDelayForError(err: unknown, attempt: number, baseBackoffMs: number): number | null {
  if (err instanceof GrammyError) {
    if (err.error_code === 429) {
      const retryAfterSec = err.parameters?.retry_after;
      if (typeof retryAfterSec === 'number' && retryAfterSec > 0) {
        return Math.min(MAX_RETRY_AFTER_MS, (retryAfterSec + 1) * 1_000);
      }
      return baseBackoffMs * attempt;
    }
    if (NON_RETRYABLE_STATUS_CODES.has(err.error_code)) {
      return null;
    }
  }
  return baseBackoffMs * attempt;
}

/**
 * True when Telegram permanently rejects delivery to a user/chat
 * (blocked bot, deactivated user, kicked, or chat not found).
 */
export function isTelegramRecipientUnreachable(err: unknown): boolean {
  if (err instanceof GrammyError) {
    if (err.error_code === 403) return true;
    if (
      err.error_code === 400 &&
      /chat not found|user is deactivated|bot was blocked|bot can't initiate conversation/i.test(
        err.description,
      )
    ) {
      return true;
    }
  }
  if (err instanceof Error) {
    return /403:\s*Forbidden|bot was blocked by the user|user is deactivated|chat not found/i.test(
      err.message,
    );
  }
  return false;
}

export async function sendChannelMessage(
  channelId: string,
  text: string,
  options?: {
    parseMode?: 'HTML' | 'MarkdownV2';
    disableWebPagePreview?: boolean;
  },
): Promise<number> {
  const b = getBot();

  const maxRetries = 3;
  const backoffMs = 5_000;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const msg = await b.api.sendMessage(channelId, text, {
        parse_mode: options?.parseMode,
        link_preview_options: options?.disableWebPagePreview
          ? { is_disabled: true }
          : undefined,
      });
      return msg.message_id;
    } catch (err) {
      const delayMs = retryDelayForError(err, attempt, backoffMs);
      if (delayMs === null || attempt === maxRetries) throw err;
      await sleepMs(delayMs);
    }
  }

  throw new Error('Unreachable');
}

export async function editChannelMessage(
  channelId: string,
  messageId: number,
  text: string,
  options?: {
    parseMode?: 'HTML' | 'MarkdownV2';
    disableWebPagePreview?: boolean;
  },
): Promise<void> {
  const b = getBot();

  const maxRetries = 3;
  const backoffMs = 5_000;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await b.api.editMessageText(channelId, messageId, text, {
        parse_mode: options?.parseMode,
        link_preview_options: options?.disableWebPagePreview
          ? { is_disabled: true }
          : undefined,
      });
      return;
    } catch (err) {
      const delayMs = retryDelayForError(err, attempt, backoffMs);
      if (delayMs === null || attempt === maxRetries) throw err;
      await sleepMs(delayMs);
    }
  }

  throw new Error('Unreachable');
}
