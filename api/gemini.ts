interface IncomingReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface OutgoingRes {
  status: (code: number) => OutgoingRes;
  setHeader: (name: string, value: string) => void;
  json: (data: unknown) => void;
  end: (body?: string) => void;
}

interface ProxyRequestBody {
  action?: 'status' | 'models' | 'generateContent' | 'predict';
  model?: string;
  payload?: unknown;
}

const ALLOWED_MODEL_RE = /^[a-zA-Z0-9._-]+$/;

function setCorsHeaders(res: OutgoingRes): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Family-Pin');
}

function getHeader(req: IncomingReq, name: string): string {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(req.headers)) {
    if (k.toLowerCase() === lower) {
      if (Array.isArray(v)) return (v[0] ?? '').trim();
      return typeof v === 'string' ? v.trim() : '';
    }
  }
  return '';
}

function parseBody(raw: unknown): ProxyRequestBody {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as ProxyRequestBody;
    } catch {
      return {};
    }
  }
  if (typeof raw === 'object') {
    return raw as ProxyRequestBody;
  }
  return {};
}

export default async function handler(req: IncomingReq, res: OutgoingRes): Promise<void> {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: { message: 'POST 요청만 지원합니다.' } });
    return;
  }

  const geminiApiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  const familyPin = (process.env.FAMILY_PIN ?? '').trim();

  if (!geminiApiKey || !familyPin) {
    res.status(503).json({
      error: {
        message:
          '서버에 GEMINI_API_KEY 또는 FAMILY_PIN 환경변수가 아직 설정되지 않았습니다. Vercel 프로젝트 Settings → Environment Variables에서 두 항목을 추가해 주세요.',
      },
    });
    return;
  }

  const providedPin = getHeader(req, 'x-family-pin');
  if (!providedPin || providedPin !== familyPin) {
    res.status(401).json({
      error: {
        message: '가족 비밀번호(PIN)가 일치하지 않습니다.',
      },
    });
    return;
  }

  const body = parseBody(req.body);
  const action = body.action ?? 'models';

  try {
    if (action === 'status' || action === 'models') {
      const upstream = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
          geminiApiKey
        )}`
      );
      const data = (await upstream.json().catch(() => ({}))) as unknown;
      res.status(upstream.status).json(data);
      return;
    }

    const model = typeof body.model === 'string' ? body.model.trim() : '';
    if (!model || !ALLOWED_MODEL_RE.test(model)) {
      res.status(400).json({
        error: { message: '올바른 Gemini 모델 이름이 필요합니다.' },
      });
      return;
    }

    if (action !== 'generateContent' && action !== 'predict') {
      res.status(400).json({
        error: { message: '지원하지 않는 요청 action입니다.' },
      });
      return;
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:${action}?key=${encodeURIComponent(geminiApiKey)}`;

    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body.payload ?? {}),
    });

    const data = (await upstream.json().catch(() => ({}))) as unknown;
    res.status(upstream.status).json(data);
  } catch (error) {
    res.status(502).json({
      error: {
        message:
          error instanceof Error
            ? `프록시 통신 오류: ${error.message}`
            : '프록시 서버 통신 중 오류가 발생했습니다.',
      },
    });
  }
}
