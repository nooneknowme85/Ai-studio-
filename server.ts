import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Use gemini-helium with thinking_level: "high" (available on free tier without paid-only key gate).
const REASONING_MODEL = 'gemini-helium';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function parseDataUrl(dataUrl?: string): { mime_type: string; data: string } | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  return {
    mime_type: match[1] === 'image/jpg' ? 'image/jpeg' : match[1],
    data: match[2],
  };
}

function extractApiError(err: unknown): { status: number; message: string } {
  const e = err as { status?: number; code?: number; message?: string };
  const status = typeof e?.status === 'number' ? e.status : typeof e?.code === 'number' ? e.code : 500;
  const rawMessage = e?.message || 'Unexpected error communicating with Gemini API.';

  if (status === 401 || status === 403 || rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'Please check your Gemini API key in Settings > Secrets and try again.',
    };
  }
  if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Gemini API rate limit reached. Please wait a moment and try again.',
    };
  }
  return { status: status >= 400 && status < 600 ? status : 500, message: rawMessage };
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, hasKey: Boolean(process.env.GEMINI_API_KEY?.trim()) });
  });

  app.post('/api/explain', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'Gemini API key is not configured yet. Add GEMINI_API_KEY in Settings > Secrets to enable Deep Explanations.',
        });
      }

      const {
        prompt,
        passage,
        options,
        selectedKey,
        correctKey,
        existingExplanation,
        imageDataUrl,
      } = req.body ?? {};

      if (!prompt || !Array.isArray(options) || options.length !== 4 || !correctKey) {
        return res.status(400).json({ error: 'Invalid question payload for explanation.' });
      }

      const formattedOptions = options
        .map((opt: { key: string; text: string }) => `${opt.key}: ${opt.text}`)
        .join('\n');

      const textPrompt = [
        passage ? `Reading Passage:\n${String(passage).slice(0, 6000)}` : '',
        `Question:\n${String(prompt).slice(0, 2000)}`,
        `Options:\n${formattedOptions}`,
        `Correct Answer: ${correctKey}`,
        `Player Selected: ${selectedKey || 'None'}`,
        existingExplanation ? `Reference Note: ${String(existingExplanation).slice(0, 1200)}` : '',
        'Provide a clear, insightful, step-by-step explanation suited for an inquisitive learner.',
        selectedKey && selectedKey !== correctKey
          ? 'Explain specifically why the player’s chosen option is incorrect or misleading.'
          : 'Confirm why the player’s reasoning holds and note what trap to avoid in the strongest distractor.',
      ]
        .filter(Boolean)
        .join('\n\n');

      const parsedImage = parseDataUrl(imageDataUrl);
      const input = parsedImage
        ? [
            { type: 'image' as const, mime_type: parsedImage.mime_type, data: parsedImage.data },
            { type: 'text' as const, text: textPrompt },
          ]
        : textPrompt;

      const interaction = await ai.interactions.create({
        model: REASONING_MODEL,
        input,
        system_instruction:
          'You are an expert tutor explaining quiz answers clearly and concisely. Break down the logic step by step so the learner grasps both the exact answer and the underlying principle. Keep each section focused and easy to read.',
        generation_config: {
          thinking_level: 'high',
        },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: {
                type: 'string',
                description: 'One-to-two sentence core answer summary.',
              },
              stepByStep: {
                type: 'array',
                items: { type: 'string' },
                description: 'Three to four concise logical steps reaching the answer.',
              },
              distractorNote: {
                type: 'string',
                description: 'Why the selected wrong choice (or the strongest distractor if correct) falls short.',
              },
              memoryAnchor: {
                type: 'string',
                description: 'One crisp rule of thumb or mental model to remember next time.',
              },
            },
            required: ['summary', 'stepByStep', 'distractorNote', 'memoryAnchor'],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        return res.status(502).json({ error: 'The model returned an empty explanation. Please try again.' });
      }

      const parsed = JSON.parse(raw);
      return res.json(parsed);
    } catch (err) {
      const { status, message } = extractApiError(err);
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/generate-quiz', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'Gemini API key is not configured yet. Add GEMINI_API_KEY in Settings > Secrets to generate custom quizzes.',
        });
      }

      const {
        topic,
        description,
        notes,
        count = 5,
        difficulty = 'mixed',
        style = 'mixed',
        imageDataUrl,
      } = req.body ?? {};

      const cleanTopic = typeof topic === 'string' ? topic.trim().slice(0, 400) : '';
      const cleanDescription =
        typeof description === 'string' ? description.trim().slice(0, 2000) : '';
      const cleanNotes = typeof notes === 'string' ? notes.trim().slice(0, 12000) : '';
      const parsedImage = parseDataUrl(imageDataUrl);
      const clampedCount = Math.max(3, Math.min(10, Number(count) || 5));

      if (!cleanTopic && !cleanDescription && !cleanNotes && !parsedImage) {
        return res.status(400).json({
          error: 'Provide a topic, description, study notes, or diagram image to generate a quiz.',
        });
      }

      const styleInstruction =
        style === 'passage'
          ? 'Make questions reading-comprehension style with rich, self-contained 2–4 sentence passages inside the "passage" field.'
          : style === 'concise'
            ? 'Make questions crisp and direct with empty "passage" strings unless essential.'
            : 'Mix concise conceptual questions with rich multi-sentence scenario passages.';

      const textPrompt = [
        cleanTopic ? `Topic: ${cleanTopic}` : 'Topic: Derived from the provided material/image',
        cleanDescription ? `Quiz Description / Instructions:\n${cleanDescription}` : '',
        `Number of questions: ${clampedCount}`,
        `Difficulty target: ${difficulty}`,
        `Question style: ${styleInstruction}`,
        cleanNotes ? `Source Material / Notes:\n${cleanNotes}` : '',
        parsedImage
          ? 'An image/diagram is attached. Craft sharp visual reasoning questions grounded directly in details visible in the image (and set format to "diagram" for image-dependent questions).'
          : '',
        'Ensure every question has exactly 4 distinct options labeled A, B, C, D, one unambiguously correct answer, plausible distractors, and a clear explanation.',
      ]
        .filter(Boolean)
        .join('\n\n');

      const input = parsedImage
        ? [
            { type: 'image' as const, mime_type: parsedImage.mime_type, data: parsedImage.data },
            { type: 'text' as const, text: textPrompt },
          ]
        : textPrompt;

      const interaction = await ai.interactions.create({
        model: REASONING_MODEL,
        input,
        system_instruction:
          'You are a master curriculum designer creating accurate, challenging multiple-choice quiz packs for a turn-based RPG quiz game. Never repeat trivia clichés; verify every answer and make distractors realistic. Output strict JSON matching the requested schema.',
        generation_config: {
          thinking_level: 'high',
        },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string', description: 'Short engaging pack title (3–6 words).' },
              description: { type: 'string', description: 'One concise sentence describing the pack.' },
              questions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    format: {
                      type: 'string',
                      enum: ['short', 'passage', 'diagram'],
                    },
                    passage: {
                      type: 'string',
                      description: 'Optional multi-sentence reading passage or scenario. Empty string if not needed.',
                    },
                    prompt: { type: 'string', description: 'Clear question stem.' },
                    difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
                    options: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          key: { type: 'string', enum: ['A', 'B', 'C', 'D'] },
                          text: { type: 'string' },
                        },
                        required: ['key', 'text'],
                      },
                    },
                    correctKey: { type: 'string', enum: ['A', 'B', 'C', 'D'] },
                    explanation: { type: 'string', description: 'Concise rationale for the right answer.' },
                  },
                  required: ['format', 'prompt', 'difficulty', 'options', 'correctKey', 'explanation'],
                },
              },
            },
            required: ['title', 'description', 'questions'],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        return res.status(502).json({ error: 'The model returned an empty quiz. Please try again.' });
      }

      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.questions) || parsed.questions.length === 0) {
        return res.status(502).json({ error: 'Generated quiz format was incomplete. Please try again.' });
      }

      // Normalize IDs and attach uploaded image to diagram-tagged questions so they render seamlessly.
      const stamp = Date.now();
      const validKeys = ['A', 'B', 'C', 'D'] as const;
      const normalizedQuestions = parsed.questions
        .map((q: Record<string, unknown>, idx: number) => {
          const optsRaw = Array.isArray(q.options) ? q.options : [];
          if (optsRaw.length !== 4) return null;
          const options = validKeys.map((k, oi) => ({
            key: k,
            text: String((optsRaw[oi] as { text?: unknown })?.text ?? '').trim() || `Option ${k}`,
          }));
          const correctKey = validKeys.includes(q.correctKey as (typeof validKeys)[number])
            ? (q.correctKey as (typeof validKeys)[number])
            : 'A';
          const format =
            q.format === 'diagram' && parsedImage
              ? 'diagram'
              : q.format === 'passage' || (typeof q.passage === 'string' && q.passage.trim().length > 40)
                ? 'passage'
                : 'short';
          return {
            id: `gen-${stamp}-${idx + 1}`,
            format,
            passage: typeof q.passage === 'string' && q.passage.trim() ? q.passage.trim() : undefined,
            prompt: String(q.prompt ?? '').trim(),
            difficulty:
              q.difficulty === 'easy' || q.difficulty === 'hard' || q.difficulty === 'medium'
                ? q.difficulty
                : 'medium',
            imageUrl: format === 'diagram' && parsedImage ? imageDataUrl : undefined,
            imageAlt: format === 'diagram' && parsedImage ? `Uploaded diagram for ${cleanTopic || 'quiz'}` : undefined,
            options,
            correctKey,
            explanation: typeof q.explanation === 'string' ? q.explanation.trim() : undefined,
          };
        })
        .filter((item: unknown): item is NonNullable<typeof item> => Boolean(item && (item as { prompt: string }).prompt));

      if (normalizedQuestions.length === 0) {
        return res.status(502).json({ error: 'No valid questions could be built from the model response.' });
      }

      return res.json({
        id: `pack-ai-${stamp}`,
        title: String(parsed.title || cleanTopic || 'Custom Quiz Pack').trim(),
        description: String(parsed.description || 'Generated with Game Cafe Quiz Studio.').trim(),
        source: 'generated',
        questions: normalizedQuestions,
      });
    } catch (err) {
      const { status, message } = extractApiError(err);
      return res.status(status).json({ error: message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Game Cafe server listening on http://localhost:${PORT}`);
  });
}

createApp();
