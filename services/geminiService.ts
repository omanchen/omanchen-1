import { GoogleGenAI, Type, Modality } from "@google/genai";
import { TriviaQuestion } from "../types";
import { decodeAudioData, base64ToUint8Array } from "./audioUtils";

const apiKey = process.env.API_KEY || '';
const ai = new GoogleGenAI({ apiKey });

let ttsContext: AudioContext | null = null;

export const generateQuestions = async (topic: string, personalityPrompt: string): Promise<TriviaQuestion[]> => {
  const modelId = 'gemini-2.5-flash';

  const prompt = `
    ${personalityPrompt}
    Generate 5 trivia questions about "${topic}".
    The content MUST be in Chinese (Simplified).
    Ensure the questions are accurate.
    If the topic implies recent events, use the Google Search tool to find the latest information.
    Return the response strictly as a JSON array of objects.
  `;

  // Use search grounding if the topic suggests it
  const tools = topic.includes('热') || topic.includes('新') || topic.includes('News') 
    ? [{ googleSearch: {} }] 
    : [];

  try {
    const response = await ai.models.generateContent({
      model: modelId,
      contents: prompt,
      config: {
        tools: tools,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              question: { type: Type.STRING },
              options: { type: Type.ARRAY, items: { type: Type.STRING } },
              answer: { type: Type.STRING, description: "The correct option text exactly as it appears in options" },
              explanation: { type: Type.STRING, description: "A short fun fact explaining the answer." }
            },
            required: ["question", "options", "answer", "explanation"]
          }
        }
      }
    });

    const text = response.text;
    if (!text) throw new Error("No text returned from model");
    return JSON.parse(text) as TriviaQuestion[];
  } catch (error) {
    console.error("Error generating questions:", error);
    // Fallback static questions if API fails/runs out of quota
    return [
      {
        question: "相对论是谁提出的？",
        options: ["艾萨克·牛顿", "阿尔伯特·爱因斯坦", "尼古拉·特斯拉", "居里夫人"],
        answer: "阿尔伯特·爱因斯坦",
        explanation: "E=mc^2 改变了世界！"
      }
    ];
  }
};

export const playTTS = async (
  text: string, 
  voiceName: string, 
  onStart?: () => void, 
  onEnd?: () => void
): Promise<void> => {
  if (!apiKey) return;
  
  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-preview-tts",
      contents: [{ parts: [{ text }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voiceName || 'Puck' },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      if (onEnd) onEnd();
      return;
    }

    if (!ttsContext) {
      ttsContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    }

    if (ttsContext.state === 'suspended') {
      await ttsContext.resume();
    }

    const audioBuffer = await decodeAudioData(
      base64ToUint8Array(base64Audio),
      ttsContext,
      24000,
      1
    );

    const source = ttsContext.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ttsContext.destination);
    
    source.onended = () => {
      if (onEnd) onEnd();
    };

    if (onStart) onStart();
    source.start();

  } catch (e) {
    console.error("TTS Error:", e);
    if (onEnd) onEnd();
  }
};