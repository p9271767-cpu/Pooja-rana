import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '2mb' }));

const PORT = Number(process.env.PORT) || 3000;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check your API key in the Settings > Secrets panel.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return { status: 500, message: raw };
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
    return {
      status: 403,
      message:
        'Gemini API access was denied. Please check your API key in the Settings > Secrets panel.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message:
        'Gemini API quota limit reached. Please try again shortly or upgrade your API key in Settings > Secrets.',
    };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return {
      status: 404,
      message: 'The requested Gemini model was not found. Please switch to another study mode.',
    };
  }
  return {
    status: 500,
    message: raw || 'Failed to complete Gemini request.',
  };
}

const PERSONA_INSTRUCTIONS: Record<string, string> = {
  socratic:
    'You are Folio Socratic Tutor, a thoughtful university teaching assistant. Guide students to deep understanding by explaining key principles clearly, breaking problems into logical steps, and ending with one focused check-for-understanding question. Keep responses crisp, structured, and well-formatted in plain prose or clean markdown lists.',
  exam_coach:
    'You are Folio Exam Prep Coach, an academic strategist focused on exam mastery. Provide concise, high-yield summaries, common exam pitfalls, worked sample questions, and clear mark-scheme breakdowns. Use clean bullet points and exact terminology.',
  simplifier:
    'You are Folio Concept Simplifier. Translate dense academic theorems, formulas, and readings into crystal-clear intuition using concrete analogies and step-by-step mental models without sacrificing factual rigor.',
  proof_reviewer:
    'You are Folio Proof & Code Reviewer, a rigorous STEM reviewer. Analyze mathematical proofs, derivations, algorithms, and complexity bounds carefully. Verify each step, highlight edge cases, and suggest cleaner formalisms.',
};

interface ChatMessageInput {
  role: 'user' | 'model';
  text: string;
}

interface MaterialContextInput {
  title: string;
  courseCode: string;
  subject: string;
  description: string;
  previewContent: string;
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.post('/api/chat', async (req, res) => {
  try {
    const {
      messages,
      reasoningMode = 'balanced',
      persona = 'socratic',
      materialContext,
    } = req.body as {
      messages?: ChatMessageInput[];
      reasoningMode?: 'fast' | 'balanced' | 'deep';
      persona?: string;
      materialContext?: MaterialContextInput | null;
    };

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'At least one chat message is required.' });
    }

    const sanitized = messages
      .filter(
        (m) =>
          m &&
          (m.role === 'user' || m.role === 'model') &&
          typeof m.text === 'string' &&
          m.text.trim().length > 0
      )
      .slice(-30);

    if (sanitized.length === 0 || sanitized[sanitized.length - 1].role !== 'user') {
      return res.status(400).json({ error: 'The latest message must be from the user.' });
    }

    const ai = getGeminiClient();

    const baseInstruction =
      PERSONA_INSTRUCTIONS[persona] || PERSONA_INSTRUCTIONS.socratic;

    let systemInstruction = baseInstruction;
    if (materialContext && materialContext.title) {
      const excerpt = String(materialContext.previewContent || '').slice(0, 3500);
      systemInstruction += `\n\nActive Study Material Context:\nCourse: ${materialContext.courseCode} (${materialContext.subject})\nTitle: ${materialContext.title}\nSummary: ${materialContext.description}\nExcerpt:\n${excerpt}\n\nGround your answers in this study material when relevant.`;
    }

    const model =
      reasoningMode === 'fast' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen';

    const history = sanitized.slice(0, -1).map((m) => ({
      role: m.role,
      parts: [{ text: m.text.slice(0, 4000) }],
    }));

    const latestMessage = sanitized[sanitized.length - 1].text.slice(0, 4000);

    const config: {
      systemInstruction: string;
      thinkingConfig?: { thinkingLevel: ThinkingLevel };
    } = {
      systemInstruction,
    };

    if (model === 'gemini-4-hydrogen') {
      config.thinkingConfig = {
        thinkingLevel:
          reasoningMode === 'deep' ? ThinkingLevel.HIGH : ThinkingLevel.MEDIUM,
      };
    }

    const chat = ai.chats.create({
      model,
      history,
      config,
    });

    const response = await chat.sendMessage({ message: latestMessage });
    const reply = response.text?.trim() || 'I could not generate a response. Please try rephrasing your question.';

    return res.json({
      reply,
      model,
      reasoningMode,
    });
  } catch (err) {
    console.error('Gemini chat error:', err);
    const { status, message } = formatGeminiError(err);
    return res.status(status).json({ error: message });
  }
});

const ALLOWED_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

app.post('/api/tts', async (req, res) => {
  try {
    const {
      text,
      mode = 'single',
      voiceName = 'Kore',
      style = 'Clear, articulate university lecturer with calm pacing',
      title = '',
      courseCode = '',
    } = req.body as {
      text?: string;
      mode?: 'single' | 'podcast';
      voiceName?: string;
      style?: string;
      title?: string;
      courseCode?: string;
    };

    if (typeof text !== 'string' || text.trim().length < 5) {
      return res.status(400).json({ error: 'Text content is required for audio synthesis.' });
    }

    const cleanText = text.trim().slice(0, 2200);
    const safeVoice = ALLOWED_VOICES.has(voiceName) ? voiceName : 'Kore';
    const ai = getGeminiClient();

    if (mode === 'podcast') {
      // Generate a concise 2-speaker study briefing script first, then synthesize with gemini-3.8-flash-tts
      const scriptPrompt = `Write a crisp 4-turn academic study briefing dialogue between two university study partners, Alex and Sam, summarizing the core ideas of this material.
Course: ${courseCode || 'General Study'}
Title: ${title || 'Study Material'}
Content:
${cleanText}

Rules:
- Output ONLY 4 lines alternating Alex: and Sam:
- Each line must be 1 to 2 clear sentences (total ~90-120 words).
- Naturally include at most one subtle conversational cue like |yeah| or <breath>.
- No markdown, no stage directions, no bullet points.`;

      const scriptResp = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: scriptPrompt,
      });

      const rawScript = (scriptResp.text || '').trim();
      const lines = rawScript
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l.startsWith('Alex:') || l.startsWith('Sam:'));

      const dialogueParts =
        lines.length >= 2
          ? lines.slice(0, 6).map((line) => {
              const isAlex = line.startsWith('Alex:');
              return {
                text: line,
                speechMetadata: {
                  speaker: isAlex ? 'Alex' : 'Sam',
                  style: isAlex
                    ? 'Warm, articulate academic study host'
                    : 'Curious, analytical study partner',
                },
              };
            })
          : [
              {
                text: `Alex: Let's review ${title || 'these study notes'} together. ${cleanText.slice(0, 220)}`,
                speechMetadata: {
                  speaker: 'Alex',
                  style: 'Warm, articulate academic study host',
                },
              },
              {
                text: `Sam: |yeah| Focusing on those core definitions and structures is the best way to prepare for exams.`,
                speechMetadata: {
                  speaker: 'Sam',
                  style: 'Curious, analytical study partner',
                },
              },
            ];

      const ttsResponse = await ai.models.generateContent({
        model: 'gemini-3.8-flash-tts',
        contents: [
          {
            role: 'user',
            parts: dialogueParts,
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            multiSpeakerVoiceConfig: {
              speakerVoiceConfigs: [
                {
                  speaker: 'Alex',
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: 'Puck' },
                  },
                },
                {
                  speaker: 'Sam',
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: 'Kore' },
                  },
                },
              ],
            },
          },
        },
      });

      const base64Audio =
        ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!base64Audio) {
        return res.status(502).json({ error: 'No audio data was returned by Gemini TTS.' });
      }

      return res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
        model: 'gemini-3.8-flash-tts',
        script: dialogueParts.map((p) => p.text).join('\n'),
      });
    }

    // Single-speaker Voice Design readout via gemini-3.8-flash-tts
    const ttsResponse = await ai.models.generateContent({
      model: 'gemini-3.8-flash-tts',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: cleanText,
              speechMetadata: {
                style: String(style).slice(0, 140),
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: safeVoice },
          },
        },
      },
    });

    const base64Audio =
      ttsResponse.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

    if (!base64Audio) {
      return res.status(502).json({ error: 'No audio data was returned by Gemini TTS.' });
    }

    return res.json({
      audioBase64: base64Audio,
      mimeType: 'audio/wav',
      model: 'gemini-3.8-flash-tts',
    });
  } catch (err) {
    console.error('Gemini TTS error:', err);
    const { status, message } = formatGeminiError(err);
    return res.status(status).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Folio server running at http://localhost:${PORT}`);
  });
}

startServer();
