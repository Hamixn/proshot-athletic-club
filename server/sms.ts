import { toLatinDigits } from '../frontend/src/lib/jalali.ts';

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
  if (!cfg.apiKey) {
    return { sent: false, skipped: true, provider: 'panelpayamak' };
  }

  try {
    const primary = buildPanelPayamakRequest(phone, code, cfg, false);
    const res = await postPanelPayamak(primary.url, primary.fields);
    if (res.ok) {
      return { sent: true, provider: 'panelpayamak' };
    }

    // If pattern template is still pending approval (code 6), fall back to direct service-line SMS
    if (cfg.patternCode && (res.code === 6 || res.error?.includes('مجوز'))) {
      const fallback = buildPanelPayamakRequest(phone, code, cfg, true);
      const fbRes = await postPanelPayamak(fallback.url, fallback.fields);
      if (fbRes.ok) {
        return { sent: true, provider: 'panelpayamak' };
      }
      return { sent: false, provider: 'panelpayamak', error: fbRes.error };
    }

    return { sent: false, provider: 'panelpayamak', error: res.error };
  } catch (err: any) {
    return { sent: false, provider: 'panelpayamak', error: err?.message || 'SMS network error' };
  }
}

export async function sendPatternSms(
  phone: string,
  patternCode: string,
  variables: Record<string, string>
): Promise<SmsSendResult> {
  const cfg = getPanelPayamakConfig();
  if (!cfg.apiKey || !patternCode) {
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
    return res.ok ? { sent: true, provider: 'panelpayamak' } : { sent: false, provider: 'panelpayamak', error: res.error };
  } catch (err: any) {
    return { sent: false, provider: 'panelpayamak', error: err?.message || 'SMS network error' };
  }
}

export async function sendWelcomeSms(
  phone: string,
  vars: { name: string; branch: string; date: string }
): Promise<SmsSendResult> {
  const patternCode = (process.env.PANELPAYAMAK_WELCOME_PATTERN_CODE || '117').trim();
  return sendPatternSms(phone, patternCode, {
    name: vars.name,
    branch: vars.branch,
    date: vars.date,
  });
}

export async function sendRenewalReminderSms(
  phone: string,
  vars: { name: string; days: string }
): Promise<SmsSendResult> {
  const patternCode = (process.env.PANELPAYAMAK_RENEWAL_PATTERN_CODE || '118').trim();
  return sendPatternSms(phone, patternCode, { name: vars.name, days: vars.days });
}

export async function sendCareersReceivedSms(phone: string, name: string): Promise<SmsSendResult> {
  const patternCode = (process.env.PANELPAYAMAK_CAREERS_PATTERN_CODE || '119').trim();
  return sendPatternSms(phone, patternCode, { name });
}

export async function sendPlanReadySms(phone: string, name: string): Promise<SmsSendResult> {
  const patternCode = (process.env.PANELPAYAMAK_PLAN_PATTERN_CODE || '120').trim();
  return sendPatternSms(phone, patternCode, { name });
}

export async function sendBirthdaySms(phone: string, name: string): Promise<SmsSendResult> {
  const patternCode = (process.env.PANELPAYAMAK_BIRTHDAY_PATTERN_CODE || '').trim();
  if (!patternCode) {
    return { sent: false, skipped: true, provider: 'panelpayamak' };
  }
  return sendPatternSms(phone, patternCode, { name });
}
