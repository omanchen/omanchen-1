
export interface TriviaQuestion {
  question: string;
  options: string[];
  answer: string;
  explanation: string;
}

export enum GameMode {
  SETUP = 'SETUP',
  CLASSIC = 'CLASSIC', // Text + TTS + Search Grounding
  LIVE = 'LIVE',       // Real-time Voice Conversation
  GAME_OVER = 'GAME_OVER'
}

export type Difficulty = 'Easy' | 'Medium' | 'Hard';

export interface Personality {
  id: string;
  name: string;
  description: string;
  prompt: string;
  voiceName: string; // For TTS/Live
  color: string;
}

export interface GameState {
  score: number;
  currentQuestionIndex: number;
  questions: TriviaQuestion[];
  isGameOver: boolean;
}
