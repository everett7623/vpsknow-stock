import { Bot, GrammyError, InlineKeyboard, type Context } from 'grammy';
import { prisma } from '@vpsknow/database';
import {
  CATEGORIES,
  PROVIDERS,
  REGIONS,
  categoryDisplayName,
  formatBeijingTimestamp,
  formatSubscriptionStatus,
  mergeDeeplinkProvider,
  normalizeSubscriptionProviders,
  normalizeSubscriptionRegions,
  parseMaxPriceCents,
  parseMuteHours,
  parseSubscribeStartPayload,
  providerDisplayName,
  regionDisplayName,
  toggleFilter,
  toggleProvider,
} from './subscriptions.js';

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
  throw new Error('TELEGRAM_BOT_TOKEN environment variable is required');
}

const bot = new Bot(token);
const PROVIDERS_PER_PAGE = 10;

function isPrivateChat(ctx: Context): boolean {
  return ctx.chat?.type === 'private';
}

async function ensurePrivateChat(ctx: Context): Promise<boolean> {
  if (isPrivateChat(ctx)) return true;
  if (ctx.callbackQuery) {
    await ctx.answerCallbackQuery({
      text: '请私聊 @vpsknow_stock_bot 管理个人订阅',
      show_alert: true,
    });
  } else {
    await ctx.reply('请点击 @vpsknow_stock_bot 私聊设置个人补货与优惠提醒，避免刷屏群聊。');
  }
  return false;
}

async function safeEditReplyMarkup(ctx: Context, keyboard: InlineKeyboard): Promise<void> {
  try {
    await ctx.editMessageReplyMarkup({ reply_markup: keyboard });
  } catch (error) {
    if (
      error instanceof GrammyError &&
      error.error_code === 400 &&
      /message is not modified/i.test(error.description)
    ) {
      return;
    }
    throw error;
  }
}

async function safeEditMessageText(
  ctx: Context,
  text: string,
  keyboard?: InlineKeyboard,
): Promise<void> {
  try {
    await ctx.editMessageText(text, keyboard ? { reply_markup: keyboard } : undefined);
  } catch (error) {
    if (
      error instanceof GrammyError &&
      error.error_code === 400 &&
      /message is not modified/i.test(error.description)
    ) {
      return;
    }
    throw error;
  }
}

function providerKeyboard(selected: string[], page = 0): InlineKeyboard {
  const totalPages = Math.max(1, Math.ceil(PROVIDERS.length / PROVIDERS_PER_PAGE));
  const safePage = Math.max(0, Math.min(page, totalPages - 1));
  const start = safePage * PROVIDERS_PER_PAGE;
  const slice = PROVIDERS.slice(start, start + PROVIDERS_PER_PAGE);

  const keyboard = new InlineKeyboard();
  slice.forEach(([slug, name], index) => {
    keyboard.text(`${selected.includes(slug) ? '✓ ' : ''}${name}`, `provider:toggle:${slug}:${safePage}`);
    if (index % 2 === 1) keyboard.row();
  });
  if (slice.length % 2 === 1) keyboard.row();

  if (totalPages > 1) {
    const prevPage = (safePage - 1 + totalPages) % totalPages;
    const nextPage = (safePage + 1) % totalPages;
    keyboard
      .text('◀ 上一页', `provider:page:${prevPage}`)
      .text(`${safePage + 1} / ${totalPages}`, `provider:noop`)
      .text('下一页 ▶', `provider:page:${nextPage}`)
      .row();
  }

  return keyboard
    .text(selected.length === 0 ? '✓ 全部商家' : '全部商家', `provider:all:${safePage}`)
    .text('完成保存 ✅', 'provider:done');
}

function filterKeyboard(
  prefix: 'region' | 'category',
  options: ReadonlyArray<readonly [string, string]>,
  selected: string[],
): InlineKeyboard {
  const keyboard = new InlineKeyboard();
  options.forEach(([value, label], index) => {
    keyboard.text(`${selected.includes(value) ? '✓ ' : ''}${label}`, `${prefix}:${value}`);
    if (index % 2 === 1) keyboard.row();
  });
  if (options.length % 2 === 1) keyboard.row();

  return keyboard
    .text(selected.length === 0 ? '✓ 全部' : '全部', `${prefix}:all`)
    .text('完成保存 ✅', `${prefix}:done`);
}

function subscribePrompt(note?: string): { text: string; reply_markup: InlineKeyboard } {
  const keyboard = new InlineKeyboard()
    .text('📦 补货 + 优惠（推荐）', 'events:both')
    .row()
    .text('🟢 仅补货提醒', 'events:restock')
    .text('🔥 仅优惠资讯', 'events:offers');

  const suffix = note ? `\n\n${note}` : '\n\n新订阅默认接收全部商家、地区和分类（已有筛选条件会被保留）。';

  return {
    text: `请选择要接收的提醒类型：${suffix}`,
    reply_markup: keyboard,
  };
}

bot.command('start', async (ctx) => {
  if (!(await ensurePrivateChat(ctx))) return;

  const payload = ctx.match?.trim() ?? '';
  const subscribe = parseSubscribeStartPayload(payload);
  if (subscribe) {
    if (subscribe.providerSlug && ctx.from) {
      const telegramUserId = BigInt(ctx.from.id);
      const chatId = BigInt(ctx.chat.id);
      const providerName = providerDisplayName(subscribe.providerSlug);
      const existing = await prisma.subscription.findUnique({ where: { telegramUserId } });
      const mergedProviders = existing
        ? mergeDeeplinkProvider(existing.providers, subscribe.providerSlug)
        : [subscribe.providerSlug];

      await prisma.subscription.upsert({
        where: { telegramUserId },
        update: {
          chatId,
          providers: mergedProviders,
          isActive: true,
          mutedUntil: null,
        },
        create: {
          telegramUserId,
          chatId,
          providers: mergedProviders,
          regions: [],
          categories: [],
          maxPriceCents: null,
          eventTypes: ['restock', 'offers'],
        },
      });

      const note = existing && existing.providers.length > 0
        ? `已将 ${providerName} 加入你的关注商家列表（原有商家已保留），你也可以在下一步调整。`
        : `已为你聚焦关注 ${providerName}，你也可以在下一步增减其他商家。`;
      const prompt = subscribePrompt(note);
      await ctx.reply(prompt.text, { reply_markup: prompt.reply_markup });
      return;
    }

    const note = subscribe.invalidProviderSlug
      ? `提示：商家 “${subscribe.invalidProviderSlug}” 当前不在直连库存监控列表中，你可以先选择下方提醒类型再挑选其他商家。`
      : undefined;
    const prompt = subscribePrompt(note);
    await ctx.reply(prompt.text, { reply_markup: prompt.reply_markup });
    return;
  }

  await ctx.reply(
    [
      '👋 欢迎使用 VPSKnow Stock 订阅助手！',
      '',
      '我可以按你的筛选条件，实时推送 VPS 补货通知与精选优惠。',
      '',
      '常用命令：',
      '/subscribe — 开启或修改提醒类型与商家',
      '/providers — 查看或直接筛选监控商家',
      '/regions — 筛选目标机房大区',
      '/categories — 筛选产品分类（VPS / VDS / 存储 / 独服 / NAT）',
      '/maxprice — 设置折合月付 USD 预算上限',
      '/status — 查看当前订阅配置',
      '/mute [小时] — 临时静音（默认 8 小时）',
      '/unmute — 恢复推送',
      '/unsubscribe — 停用订阅',
      '/help — 查看完整帮助',
      '',
      '🌐 实时库存看板：https://stock.vpsknow.com',
      '📢 公开推送频道：@vpsknow_offers',
    ].join('\n'),
  );
});

bot.command('providers', async (ctx) => {
  if (!(await ensurePrivateChat(ctx))) return;
  if (!ctx.from) return;

  const telegramUserId = BigInt(ctx.from.id);
  const subscription = await prisma.subscription.findUnique({ where: { telegramUserId } });

  if (subscription && subscription.isActive) {
    const cleaned = normalizeSubscriptionProviders(subscription.providers);
    if (cleaned.join('\0') !== subscription.providers.join('\0')) {
      await prisma.subscription.update({
        where: { telegramUserId },
        data: { providers: cleaned },
      });
    }
    await ctx.reply(
      `当前共监控 ${PROVIDERS.length} 家 VPS 商家，点击下方按钮即可快速勾选/取消关注：`,
      { reply_markup: providerKeyboard(cleaned, 0) },
    );
    return;
  }

  await ctx.reply(
    [
      `当前共监控 ${PROVIDERS.length} 家 VPS 商家：`,
      '',
      ...PROVIDERS.map(([, name], index) => `${index + 1}. ${name}`),
      '',
      '发送 /subscribe 开启个人订阅并自定义关注商家。',
    ].join('\n'),
  );
});

bot.command('subscribe', async (ctx) => {
  if (!(await ensurePrivateChat(ctx))) return;
  const prompt = subscribePrompt();
  await ctx.reply(prompt.text, { reply_markup: prompt.reply_markup });
});

bot.command('settings', async (ctx) => {
  if (!(await ensurePrivateChat(ctx))) return;
  if (!ctx.from) return;
  const subscription = await prisma.subscription.findUnique({
    where: { telegramUserId: BigInt(ctx.from.id) },
  });
  await ctx.reply(
    [
      formatSubscriptionStatus(subscription),
      '',
      '快捷调整：/subscribe（类型与商家） · /providers（商家） · /regions（地区） · /categories（分类） · /maxprice（预算）',
    ].join('\n'),
  );
});

bot.callbackQuery(/^events:(both|restock|offers)$/, async (ctx) => {
  if (!(await ensurePrivateChat(ctx))) return;
  const selection = ctx.match[1]!;
  const eventTypes = selection === 'both' ? ['restock', 'offers'] : [selection];
  const telegramUserId = BigInt(ctx.from.id);
  const chatId = BigInt(ctx.chat!.id);

  const saved = await prisma.subscription.upsert({
    where: { telegramUserId },
    update: {
      chatId,
      eventTypes,
      isActive: true,
      mutedUntil: null,
    },
    create: {
      telegramUserId,
      chatId,
      providers: [],
      regions: [],
      categories: [],
      maxPriceCents: null,
      eventTypes,
    },
  });

  const providers = normalizeSubscriptionProviders(saved.providers);
  if (providers.join('\0') !== saved.providers.join('\0')) {
    await prisma.subscription.update({
      where: { telegramUserId },
      data: { providers },
    });
  }

  const label =
    selection === 'both' ? '补货 + 优惠' : selection === 'restock' ? '仅补货' : '仅优惠';
  await ctx.answerCallbackQuery({ text: `已保存：${label}` });
  await safeEditMessageText(
    ctx,
    `✅ 已订阅：${label}\n\n请选择要关注的商家（可翻页多选，不选则默认全部商家）：`,
    providerKeyboard(providers, 0),
  );
});

bot.callbackQuery(/^provider:(.+)$/, async (ctx) => {
  if (!(await ensurePrivateChat(ctx))) return;
  const payload = ctx.match[1]!;
  if (payload === 'noop') {
    await ctx.answerCallbackQuery();
    return;
  }

  const telegramUserId = BigInt(ctx.from.id);
  const subscription = await prisma.subscription.findUnique({ where: { telegramUserId } });
  if (!subscription || !subscription.isActive) {
    await ctx.answerCallbackQuery({ text: '请先发送 /subscribe 开启订阅', show_alert: true });
    return;
  }

  const currentProviders = normalizeSubscriptionProviders(subscription.providers);

  if (payload === 'done') {
    if (currentProviders.join('\0') !== subscription.providers.join('\0')) {
      await prisma.subscription.update({
        where: { telegramUserId },
        data: { providers: currentProviders },
      });
    }
    const providerSummary =
      currentProviders.length > 0 ? currentProviders.map(providerDisplayName).join('、') : '全部商家';
    const eventSummary = subscription.eventTypes
      .map((t) => (t === 'restock' ? '补货提醒' : t === 'offers' ? '优惠资讯' : t))
      .join('、');

    await ctx.answerCallbackQuery({ text: '商家筛选已保存' });
    await safeEditMessageText(
      ctx,
      [
        '✅ 订阅设置已生效！',
        `• 提醒类型：${eventSummary}`,
        `• 关注商家：${providerSummary}`,
        '',
        '进阶筛选（可选）：/regions（地区） · /categories（分类） · /maxprice（月付预算）',
        '随时发送 /status 查看当前配置。',
      ].join('\n'),
    );
    return;
  }

  if (payload.startsWith('page:')) {
    const page = Number.parseInt(payload.slice('page:'.length), 10) || 0;
    await ctx.answerCallbackQuery();
    await safeEditReplyMarkup(ctx, providerKeyboard(currentProviders, page));
    return;
  }

  if (payload === 'all' || payload.startsWith('all:')) {
    const page = payload.startsWith('all:')
      ? Number.parseInt(payload.slice('all:'.length), 10) || 0
      : 0;
    if (currentProviders.length === 0 && subscription.providers.length === 0) {
      await ctx.answerCallbackQuery({ text: '当前已是全部商家' });
      return;
    }
    await prisma.subscription.update({
      where: { telegramUserId },
      data: { providers: [] },
    });
    await ctx.answerCallbackQuery({ text: '已切换为全部商家' });
    await safeEditReplyMarkup(ctx, providerKeyboard([], page));
    return;
  }

  // Support both new paginated `toggle:<slug>:<page>` and legacy `provider:<slug>` callbacks.
  let slug = payload;
  let page = 0;
  if (payload.startsWith('toggle:')) {
    const [, parsedSlug, parsedPage] = payload.split(':');
    slug = parsedSlug ?? '';
    page = Number.parseInt(parsedPage ?? '0', 10) || 0;
  }

  if (!PROVIDERS.some(([knownSlug]) => knownSlug === slug)) {
    await ctx.answerCallbackQuery({ text: '未知或已下线的商家', show_alert: true });
    return;
  }

  const nextProviders = toggleProvider(currentProviders, slug);
  await prisma.subscription.update({
    where: { telegramUserId },
    data: { providers: nextProviders },
  });
  await ctx.answerCallbackQuery({
    text:
      nextProviders.length === 0
        ? '已恢复为全部商家'
        : nextProviders.includes(slug)
          ? `已关注 ${providerDisplayName(slug)}`
          : `已取消 ${providerDisplayName(slug)}`,
  });
  await safeEditReplyMarkup(ctx, providerKeyboard(nextProviders, page));
});

bot.command('regions', async (ctx) => {
  if (!(await ensurePrivateChat(ctx))) return;
  if (!ctx.from) return;
  const telegramUserId = BigInt(ctx.from.id);
  const subscription = await prisma.subscription.findUnique({
    where: { telegramUserId },
  });
  if (!subscription || !subscription.isActive) {
    await ctx.reply('请先发送 /subscribe 开启订阅。');
    return;
  }
  const regions = normalizeSubscriptionRegions(subscription.regions);
  if (regions.join('\0') !== subscription.regions.join('\0')) {
    await prisma.subscription.update({
      where: { telegramUserId },
      data: { regions },
    });
  }
  const options = REGIONS.map((region) => [region, regionDisplayName(region)] as const);
  await ctx.reply('请选择目标机房大区（可多选，不选则接收全部地区）：', {
    reply_markup: filterKeyboard('region', options, regions),
  });
});

bot.callbackQuery(/^region:(.+)$/, async (ctx) => {
  if (!(await ensurePrivateChat(ctx))) return;
  const action = ctx.match[1]!;
  const telegramUserId = BigInt(ctx.from.id);
  const subscription = await prisma.subscription.findUnique({ where: { telegramUserId } });
  if (!subscription || !subscription.isActive) {
    await ctx.answerCallbackQuery({ text: '请先发送 /subscribe 开启订阅', show_alert: true });
    return;
  }
  const current = normalizeSubscriptionRegions(subscription.regions);
  if (action === 'done') {
    await ctx.answerCallbackQuery({ text: '地区筛选已保存' });
    await safeEditMessageText(
      ctx,
      `✅ 目标地区已更新：${current.length > 0 ? current.map(regionDisplayName).join('、') : '全部地区'}`,
    );
    return;
  }
  if (action !== 'all' && !REGIONS.some((region) => region === action)) {
    await ctx.answerCallbackQuery({ text: '未知地区选项', show_alert: true });
    return;
  }
  if (action === 'all' && current.length === 0 && subscription.regions.length === 0) {
    await ctx.answerCallbackQuery({ text: '当前已是全部地区' });
    return;
  }

  const regions = action === 'all' ? [] : toggleFilter(current, action);
  await prisma.subscription.update({ where: { telegramUserId }, data: { regions } });
  const options = REGIONS.map((region) => [region, regionDisplayName(region)] as const);
  await ctx.answerCallbackQuery({
    text: regions.length === 0 ? '已切换为全部地区' : '地区筛选已更新',
  });
  await safeEditReplyMarkup(ctx, filterKeyboard('region', options, regions));
});

bot.command('categories', async (ctx) => {
  if (!(await ensurePrivateChat(ctx))) return;
  if (!ctx.from) return;
  const subscription = await prisma.subscription.findUnique({
    where: { telegramUserId: BigInt(ctx.from.id) },
  });
  if (!subscription || !subscription.isActive) {
    await ctx.reply('请先发送 /subscribe 开启订阅。');
    return;
  }
  await ctx.reply('请选择产品分类（可多选，不选则接收全部分类）：', {
    reply_markup: filterKeyboard('category', CATEGORIES, subscription.categories),
  });
});

bot.callbackQuery(/^category:(.+)$/, async (ctx) => {
  if (!(await ensurePrivateChat(ctx))) return;
  const action = ctx.match[1]!;
  const telegramUserId = BigInt(ctx.from.id);
  const subscription = await prisma.subscription.findUnique({ where: { telegramUserId } });
  if (!subscription || !subscription.isActive) {
    await ctx.answerCallbackQuery({ text: '请先发送 /subscribe 开启订阅', show_alert: true });
    return;
  }
  if (action === 'done') {
    await ctx.answerCallbackQuery({ text: '分类筛选已保存' });
    await safeEditMessageText(
      ctx,
      `✅ 产品分类已更新：${subscription.categories.length > 0 ? subscription.categories.map(categoryDisplayName).join('、') : '全部分类'}`,
    );
    return;
  }
  if (action !== 'all' && !CATEGORIES.some(([category]) => category === action)) {
    await ctx.answerCallbackQuery({ text: '未知分类选项', show_alert: true });
    return;
  }
  if (action === 'all' && subscription.categories.length === 0) {
    await ctx.answerCallbackQuery({ text: '当前已是全部分类' });
    return;
  }

  const categories = action === 'all' ? [] : toggleFilter(subscription.categories, action);
  await prisma.subscription.update({ where: { telegramUserId }, data: { categories } });
  await ctx.answerCallbackQuery({
    text: categories.length === 0 ? '已切换为全部分类' : '分类筛选已更新',
  });
  await safeEditReplyMarkup(ctx, filterKeyboard('category', CATEGORIES, categories));
});

bot.command('maxprice', async (ctx) => {
  if (!(await ensurePrivateChat(ctx))) return;
  if (!ctx.from) return;
  const maxPriceCents = parseMaxPriceCents(ctx.match);
  if (maxPriceCents === undefined) {
    await ctx.reply(
      '用法：/maxprice [月付USD金额|off]\n示例：/maxprice 10（按折合月付 ≤ $10 USD 过滤，年付/外币自动折算）或 /maxprice off（取消上限）',
    );
    return;
  }
  const result = await prisma.subscription.updateMany({
    where: { telegramUserId: BigInt(ctx.from.id), isActive: true },
    data: { maxPriceCents },
  });
  if (result.count === 0) {
    await ctx.reply('你还没有生效中的订阅，请先发送 /subscribe 开启订阅。');
    return;
  }
  await ctx.reply(
    maxPriceCents === null
      ? '✅ 已取消价格上限。'
      : `✅ 已设置预算上限：折合月付 ≤ $${(maxPriceCents / 100).toFixed(2)} USD（年付/外币将按参考汇率自动折算为月付对比）。`,
  );
});

bot.command('status', async (ctx) => {
  if (!(await ensurePrivateChat(ctx))) return;
  if (!ctx.from) return;
  const subscription = await prisma.subscription.findUnique({
    where: { telegramUserId: BigInt(ctx.from.id) },
  });
  await ctx.reply(formatSubscriptionStatus(subscription));
});

bot.command('mute', async (ctx) => {
  if (!(await ensurePrivateChat(ctx))) return;
  if (!ctx.from) return;
  const hours = parseMuteHours(ctx.match);
  if (hours === null) {
    await ctx.reply('用法：/mute [小时数]（1–168，默认 8 小时）。示例：/mute 8');
    return;
  }

  const mutedUntil = new Date(Date.now() + hours * 60 * 60 * 1_000);
  const result = await prisma.subscription.updateMany({
    where: { telegramUserId: BigInt(ctx.from.id), isActive: true },
    data: { mutedUntil },
  });
  await ctx.reply(
    result.count === 0
      ? '你还没有生效中的订阅，请先发送 /subscribe 开启订阅。'
      : `🔕 已静音推送至 ${formatBeijingTimestamp(mutedUntil)}。`,
  );
});

bot.command('unmute', async (ctx) => {
  if (!(await ensurePrivateChat(ctx))) return;
  if (!ctx.from) return;
  const result = await prisma.subscription.updateMany({
    where: { telegramUserId: BigInt(ctx.from.id), isActive: true },
    data: { mutedUntil: null },
  });
  await ctx.reply(
    result.count === 0
      ? '你还没有生效中的订阅（若已退订请使用 /subscribe 重新开启）。'
      : '🔔 已恢复推送提醒。',
  );
});

bot.command('unsubscribe', async (ctx) => {
  if (!(await ensurePrivateChat(ctx))) return;
  if (!ctx.from) return;
  const result = await prisma.subscription.updateMany({
    where: { telegramUserId: BigInt(ctx.from.id) },
    data: { isActive: false, mutedUntil: null },
  });
  await ctx.reply(
    result.count === 0 ? '当前没有找到你的订阅记录。' : '✅ 已停用订阅提醒。随时可发送 /subscribe 重新开启。',
  );
});

bot.command('help', async (ctx) => {
  await ctx.reply(
    [
      '📖 VPSKnow Stock Bot 命令列表',
      '',
      '/start — 欢迎页与使用引导',
      '/subscribe — 设置提醒类型与关注商家',
      '/providers — 查看或修改监控商家',
      '/regions — 筛选机房大区',
      '/categories — 筛选产品分类',
      '/maxprice [月付USD|off] — 设置或取消折合月付预算上限',
      '/status — 查看当前订阅状态',
      '/settings — 查看配置与快捷调整命令',
      '/mute [小时] — 临时静音（默认 8 小时，最多 168 小时）',
      '/unmute — 提前取消静音',
      '/unsubscribe — 停用个人订阅',
      '/help — 显示本帮助',
    ].join('\n'),
  );
});

bot.catch(({ error }) => {
  console.error('Bot update failed', error);
});

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Received ${signal}, stopping bot...`);
  try {
    await bot.stop();
  } finally {
    await prisma.$disconnect();
    process.exit(0);
  }
}

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

async function bootstrap(): Promise<void> {
  await bot.api
    .setMyCommands([
      { command: 'subscribe', description: '开启或修改提醒类型与商家' },
      { command: 'providers', description: '查看或筛选监控商家' },
      { command: 'regions', description: '筛选目标机房大区' },
      { command: 'categories', description: '筛选产品分类' },
      { command: 'maxprice', description: '设置折合月付 USD 预算上限' },
      { command: 'status', description: '查看当前订阅状态' },
      { command: 'mute', description: '临时静音推送（默认 8 小时）' },
      { command: 'unmute', description: '恢复推送' },
      { command: 'unsubscribe', description: '停用个人订阅' },
      { command: 'help', description: '显示全部命令帮助' },
    ])
    .catch((err: unknown) => {
      console.warn('Failed to register bot command menu:', err);
    });

  console.log('Bot is running...');
  await bot.start();
}

bootstrap().catch((err: unknown) => {
  console.error('Bot failed to start:', err);
  void prisma.$disconnect().finally(() => process.exit(1));
});
