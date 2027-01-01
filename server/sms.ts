import { toLatinDigits } from '../frontend/src/lib/jalali.ts';

export interface SmsLogRecord {
  memberId?: number | null;
  mobile: string;
  patternCode: string;
  kind: string;
  sent: boolean;
  error?: string | null;
  campaignId?: string | null;
}

type SmsLoggerFn = (rec: SmsLogRecord) => void;
let smsLogger: SmsLoggerFn | null = null;

export function registerSmsLogger(fn: SmsLoggerFn): void {
  smsLogger = fn;
}

function emitSmsLog(rec: SmsLogRecord): void {
  if (!smsLogger) return;
  try {
    smsLogger(rec);
  } catch {
    // Never block SMS delivery on logging error
  }
}

export interface SmsSendResult {
  sent: boolean;
  skipped?: boolean;
  provider: 'panelpayamak';
  error?: string;
}

export interface PanelPayamakConfig {
  baseUrl: string;
  apiKey: string;
  sender: string;
  patternCode: string;
  patternVar: string;
}

export function getPanelPayamakConfig(): PanelPayamakConfig {
  return {
    baseUrl: (process.env.PANELPAYAMAK_BASE_URL || 'https://panelpayamak.com').replace(/\/$/, ''),
    apiKey: (process.env.PANELPAYAMAK_API_KEY || '').trim(),
    sender: (process.env.PANELPAYAMAK_SENDER || 'خدماتی').trim(),
    patternCode: (process.env.PANELPAYAMAK_PATTERN_CODE || '').trim(),
    patternVar: (process.env.PANELPAYAMAK_PATTERN_VAR || 'code').trim(),
  };
}

export function formatIranianLocalMobile(rawPhone: string): string {
  const digits = toLatinDigits(rawPhone).replace(/[\s\-()+.]/g, '');
  if (digits.startsWith('98') && digits.length === 12) {
    return '0' + digits.slice(2);
  }
  return digits;
}

/**
 * Builds a PanelPayamak `/api/v1/send/fast` request matching the official WBS.pdf spec:
 * POST multipart/form-data with `token`, `from`, `numbers`, `type`, `message`, and optional `patterns`.
 */
export function buildPanelPayamakRequest(
  phone: string,
  code: string,
  cfg: PanelPayamakConfig,
  forceDirectMessage = false
): { url: string; fields: Record<string, string> } {
  const recipient = formatIranianLocalMobile(phone);
  const url = `${cfg.baseUrl}/api/v1/send/fast`;

  if (cfg.patternCode && !forceDirectMessage) {
    return {
      url,
      fields: {
        token: cfg.apiKey,
        from: cfg.sender,
        numbers: JSON.stringify([recipient]),
        type: 'pattern',
        message: cfg.patternCode,
        patterns: JSON.stringify({ [cfg.patternVar]: code }),
      },
    };
  }

  return {
    url,
    fields: {
      token: cfg.apiKey,
      from: cfg.sender,
      numbers: JSON.stringify([recipient]),
      type: 'message',
      message: `کد ورود شما به پنل اعضای پروشات: ${code}\nلغو۱۱`,
    },
  };
}

async function postPanelPayamak(url: string, fields: Record<string, string>): Promise<{ ok: boolean; code?: number; error?: string }> {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    form.append(k, v);
  }
  const res = await fetch(url, { method: 'POST', body: form });
  const data: any = await res.json().catch(() => ({}));
  if (res.ok && data?.status === 1000) {
    return { ok: true };
  }
  const msg = data?.result?.messsage || data?.result?.message || data?.message || `HTTP ${res.status}`;
  return { ok: false, code: Number(data?.result?.code), error: String(msg) };
}

export async function sendOtpSms(phone: string, code: string): Promise<SmsSendResult> {
  const cfg = getPanelPayamakConfig();
  const patternLabel = cfg.patternCode || 'direct';
  if (!cfg.apiKey) {
    emitSmsLog({ mobile: phone, patternCode: patternLabel, kind: 'otp', sent: false, error: 'skipped:no_api_key' });
    return { sent: false, skipped: true, provider: 'panelpayamak' };
  }

  try {
    const primary = buildPanelPayamakRequest(phone, code, cfg, false);
    const res = await postPanelPayamak(primary.url, primary.fields);
    if (res.ok) {
      emitSmsLog({ mobile: phone, patternCode: patternLabel, kind: 'otp', sent: true });
      return { sent: true, provider: 'panelpayamak' };
    }

    // If pattern template is still pending approval (code 6), fall back to direct service-line SMS
    if (cfg.patternCode && (res.code === 6 || res.error?.includes('مجوز'))) {
      const fallback = buildPanelPayamakRequest(phone, code, cfg, true);
      const fbRes = await postPanelPayamak(fallback.url, fallback.fields);
      if (fbRes.ok) {
        emitSmsLog({ mobile: phone, patternCode: 'direct', kind: 'otp', sent: true });
        return { sent: true, provider: 'panelpayamak' };
      }
      emitSmsLog({ mobile: phone, patternCode: 'direct', kind: 'otp', sent: false, error: fbRes.error });
      return { sent: false, provider: 'panelpayamak', error: fbRes.error };
    }

    emitSmsLog({ mobile: phone, patternCode: patternLabel, kind: 'otp', sent: false, error: res.error });
    return { sent: false, provider: 'panelpayamak', error: res.error };
  } catch (err: any) {
    const errMsg = err?.message || 'SMS network error';
    emitSmsLog({ mobile: phone, patternCode: patternLabel, kind: 'otp', sent: false, error: errMsg });
    return { sent: false, provider: 'panelpayamak', error: errMsg };
  }
}

export interface SmsSendMeta {
  kind?: string;
  memberId?: number | null;
  campaignId?: string | null;
}

export async function sendPatternSms(
  phone: string,
  patternCode: string,
  variables: Record<string, string>,
  meta: SmsSendMeta = {}
): Promise<SmsSendResult> {
  const cfg = getPanelPayamakConfig();
  const kind = meta.kind || 'pattern';
  if (!cfg.apiKey || !patternCode) {
    emitSmsLog({
      memberId: meta.memberId ?? null,
      mobile: phone,
      patternCode: patternCode || 'none',
      kind,
      sent: false,
      error: !cfg.apiKey ? 'skipped:no_api_key' : 'skipped:no_pattern',
      campaignId: meta.campaignId ?? null,
    });
    return { sent: false, skipped: true, provider: 'panelpayamak' };
  }

  try {
    const res = await postPanelPayamak(`${cfg.baseUrl}/api/v1/send/fast`, {
      token: cfg.apiKey,
      from: cfg.sender,
      numbers: JSON.stringify([formatIranianLocalMobile(phone)]),
      type: 'pattern',
      message: patternCode,
      patterns: JSON.stringify(variables),
    });
    emitSmsLog({
      memberId: meta.memberId ?? null,
      mobile: phone,
      patternCode,
      kind,
      sent: res.ok,
      error: res.ok ? null : res.error || 'SMS error',
      campaignId: meta.campaignId ?? null,
    });
    return res.ok ? { sent: true, provider: 'panelpayamak' } : { sent: false, provider: 'panelpayamak', error: res.error };
  } catch (err: any) {
    const errMsg = err?.message || 'SMS network error';
    emitSmsLog({
      memberId: meta.memberId ?? null,
      mobile: phone,
      patternCode,
      kind,
      sent: false,
      error: errMsg,
      campaignId: meta.campaignId ?? null,
    });
    return { sent: false, provider: 'panelpayamak', error: errMsg };
  }
}

export async function sendWelcomeSms(
  phone: string,
  vars: { name: string; branch: string; date: string },
  memberId?: number | null
): Promise<SmsSendResult> {
  const patternCode = (process.env.PANELPAYAMAK_WELCOME_PATTERN_CODE || '117').trim();
  return sendPatternSms(
    phone,
    patternCode,
    { name: vars.name, branch: vars.branch, date: vars.date },
    { kind: 'welcome', memberId }
  );
}

export async function sendRenewalReminderSms(
  phone: string,
  vars: { name: string; days: string },
  memberId?: number | null
): Promise<SmsSendResult> {
  const patternCode = (process.env.PANELPAYAMAK_RENEWAL_PATTERN_CODE || '118').trim();
  return sendPatternSms(phone, patternCode, { name: vars.name, days: vars.days }, { kind: 'renewal', memberId });
}

export async function sendCareersReceivedSms(phone: string, name: string): Promise<SmsSendResult> {
  const patternCode = (process.env.PANELPAYAMAK_CAREERS_PATTERN_CODE || '119').trim();
  return sendPatternSms(phone, patternCode, { name }, { kind: 'careers' });
}

export async function sendPlanReadySms(phone: string, name: string, memberId?: number | null): Promise<SmsSendResult> {
  const patternCode = (process.env.PANELPAYAMAK_PLAN_PATTERN_CODE || '120').trim();
  return sendPatternSms(phone, patternCode, { name }, { kind: 'plan', memberId });
}

export async function sendBirthdaySms(phone: string, name: string, memberId?: number | null): Promise<SmsSendResult> {
  const patternCode = (process.env.PANELPAYAMAK_BIRTHDAY_PATTERN_CODE || '').trim();
  if (!patternCode) {
    return { sent: false, skipped: true, provider: 'panelpayamak' };
  }
  return sendPatternSms(phone, patternCode, { name }, { kind: 'birthday', memberId });
}

export async function sendInactiveMissYouSms(phone: string, name: string, memberId?: number | null): Promise<SmsSendResult> {
  const patternCode = (process.env.PANELPAYAMAK_INACTIVE_PATTERN_CODE || '').trim();
  if (!patternCode) {
    return { sent: false, skipped: true, provider: 'panelpayamak' };
  }
  return sendPatternSms(phone, patternCode, { name }, { kind: 'inactive_reminder', memberId });
}

export async function sendWinbackSms(phone: string, name: string, memberId?: number | null): Promise<SmsSendResult> {
  const patternCode = (process.env.PANELPAYAMAK_WINBACK_PATTERN_CODE || '').trim();
  if (!patternCode) {
    return { sent: false, skipped: true, provider: 'panelpayamak' };
  }
  return sendPatternSms(phone, patternCode, { name }, { kind: 'winback_reminder', memberId });
}
