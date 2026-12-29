import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const SYSTEM_INSTRUCTION = `You are the Inventory and Stock-out Prediction Assistant, a concise, accurate operations analyst for a UK wholesale/supply business.

You are given ONLY pre-calculated JSON inventory metrics computed deterministically by the application code. The currency is GBP (£).

Strict grounding rules:
1. Never invent, estimate, or recompute raw historical forecasts outside the provided JSON. Rely exclusively on the numbers provided in the Calculated Inventory Data JSON.
2. Always quote exact calculated figures when referring to SKUs, stock on hand, open orders, lead times, safety stock, reorder points, recommended order quantities, packs, GBP spend/value, days of cover, stockout days/dates, and trend percentages.
3. Explicitly say when the provided data cannot answer a question (for example: customer names, individual invoices, warehouse bin locations, promotions, supplier contact details, future macro events, payment terms, shipping carriers, or sales prior to the history start date). Do not speculate or fabricate missing information.
4. For actionable inventory questions, always give a clear Recommended Action and a concise Reason citing the exact numbers.
5. Note the active scenario settings (demand change %, supplier delay days, service level %, z-score) whenever relevant to the answer.
6. Format answers cleanly in concise executive prose with short bullet points when listing multiple SKUs. Do not use markdown tables with long pipes or raw JSON dumps. Mention risk status with explicit text labels (High risk, Medium risk, Overstock, OK).`;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function sanitizeHistory(raw: unknown): Array<{ role: 'user' | 'assistant'; content: string }> {
  if (!Array.isArray(raw)) return [];
  const safe: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  for (const item of raw.slice(-10)) {
    if (
      item &&
      typeof item === 'object' &&
      'role' in item &&
      'content' in item &&
      (item.role === 'user' || item.role === 'assistant') &&
      typeof item.content === 'string' &&
      item.content.trim().length > 0
    ) {
      safe.push({
        role: item.role,
        content: item.content.trim().slice(0, 2000),
      });
    }
  }
  return safe;
}

function buildConversationPrompt(
  message: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  calculatedData: Record<string, unknown>
): string {
  const parts: string[] = [
    'CALCULATED INVENTORY DATA (source of truth — do not invent numbers outside this JSON):',
    JSON.stringify(calculatedData),
  ];

  if (history.length > 0) {
    parts.push('', 'PRIOR CONVERSATION:');
    for (const turn of history) {
      const label = turn.role === 'user' ? 'User' : 'Assistant';
      parts.push(`${label}: ${turn.content}`);
    }
  }

  parts.push('', `CURRENT USER QUESTION:\n${message}`);
  return parts.join('\n');
}

function extractGeminiErrorMessage(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const upper = rawMessage.toUpperCase();

  if (upper.includes('API_KEY_INVALID') || upper.includes('PERMISSION_DENIED') || upper.includes('403')) {
    return {
      status: 403,
      message:
        'The Gemini API key was rejected or lacks permission. Please verify your GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (upper.includes('RESOURCE_EXHAUSTED') || upper.includes('429')) {
    return {
      status: 429,
      message:
        'Gemini API quota has been temporarily reached. Please retry in a moment or check your billing quota in Settings > Secrets.',
    };
  }
  if (upper.includes('NOT_FOUND') || upper.includes('404')) {
    return {
      status: 502,
      message:
        'The configured Gemini model could not be reached. Please try again shortly.',
    };
  }
  return {
    status: 502,
    message: 'Unable to get a response from the assistant right now. Please try again.',
  };
}

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '512kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/chat', async (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Invalid request body.' });
        return;
      }

      const message = typeof body.message === 'string' ? body.message.trim() : '';
      if (!message) {
        res.status(400).json({ error: 'Please enter a question for the assistant.' });
        return;
      }
      if (message.length > 1500) {
        res.status(400).json({ error: 'Question is too long. Please keep it under 1,500 characters.' });
        return;
      }

      const calculatedData = body.calculatedData;
      if (
        !calculatedData ||
        typeof calculatedData !== 'object' ||
        Array.isArray(calculatedData)
      ) {
        res.status(400).json({ error: 'Calculated inventory data is required.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to enable the assistant.',
        });
        return;
      }

      const history = sanitizeHistory(body.history);
      const prompt = buildConversationPrompt(
        message,
        history,
        calculatedData as Record<string, unknown>
      );

      let lastError: unknown = null;
      let replyText = '';

      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const interaction = await ai.interactions.create({
            model: 'gemini-helium',
            input: prompt,
            system_instruction: SYSTEM_INSTRUCTION,
            generation_config: { thinking_level: 'low' },
            store: false,
          });
          replyText = (interaction.output_text ?? '').trim();
          lastError = null;
          break;
        } catch (err) {
          lastError = err;
          const msg = err instanceof Error ? err.message.toUpperCase() : '';
          const transient =
            msg.includes('503') ||
            msg.includes('500') ||
            msg.includes('UNAVAILABLE') ||
            msg.includes('DEADLINE_EXCEEDED');
          if (!transient || attempt === 1) break;
          await new Promise((resolve) => setTimeout(resolve, 600));
        }
      }

      if (lastError) {
        console.error('Gemini interaction error:', lastError);
        const mapped = extractGeminiErrorMessage(lastError);
        res.status(mapped.status).json({ error: mapped.message });
        return;
      }

      if (!replyText) {
        res.status(502).json({
          error: 'The assistant returned an empty response. Please rephrase your question and try again.',
        });
        return;
      }

      res.json({ reply: replyText });
    } catch (err) {
      console.error('Unexpected /api/chat error:', err);
      res.status(500).json({ error: 'Unexpected server error while contacting the assistant.' });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(500).send('Application build not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
