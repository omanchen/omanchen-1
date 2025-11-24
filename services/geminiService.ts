
import { GoogleGenAI, Type, Modality } from "@google/genai";
import { TriviaQuestion, Difficulty } from "../types";
import { decodeAudioData, base64ToUint8Array } from "./audioUtils";

const apiKey = process.env.API_KEY || '';
const ai = new GoogleGenAI({ apiKey });

let ttsContext: AudioContext | null = null;

export const generateQuestions = async (topic: string, personalityPrompt: string, difficulty: Difficulty): Promise<TriviaQuestion[]> => {
  const modelId = 'gemini-2.5-flash';

  let difficultyPrompt = "";
  switch (difficulty) {
    case 'Easy':
      difficultyPrompt = "Questions should be easy and suitable for beginners. Focus on basic identification, common care mistakes, and general knowledge.";
      break;
    case 'Medium':
      difficultyPrompt = "Questions should be intermediate. Focus on specific breed characteristics, diseases, filtration cycles, and detailed care requirements.";
      break;
    case 'Hard':
      difficultyPrompt = "Questions should be very difficult and obscure, for experts only. Focus on history, rare breeds, scientific names, complex water chemistry, and judging standards.";
      break;
  }

  const prompt = `
    ${personalityPrompt}
    Generate 5 trivia questions specifically about "${topic}" related to **Goldfish (Carassius auratus)** and **Goldfish Keeping (Aquarium hobby)**.
    Difficulty Level: ${difficulty}. ${difficultyPrompt}
    The content MUST be in **Traditional Chinese (Cantonese style/Hong Kong Chinese)**.
    Use Cantonese grammar/particles (e.g., 嘅, 係, 邊種, 點樣).
    Ensure the questions are accurate regarding fish care, biology, or breed standards.
    Provide exactly 4 options for each question.
    Return the response strictly as a JSON array of objects.
  `;

  // Use search grounding if the topic suggests it
  const tools = topic.includes('歷史') || topic.includes('文化') 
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
              explanation: { type: Type.STRING, description: "A short explanation in Cantonese." }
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
    // Fallback static questions about Goldfish in Cantonese
    return [
      {
        question: "金魚其實係由邊種魚改良出黎嘅？",
        options: ["鯉魚", "鯽魚", "羅非魚", "草魚"],
        answer: "鯽魚",
        explanation: "金魚係由野生鯽魚經過長時間嘅人工選育改良而成嘅。"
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
