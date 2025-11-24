import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { createPcmBlob, decodeAudioData, base64ToUint8Array } from './audioUtils';

export interface LiveClientConfig {
  personalityPrompt: string;
  voiceName: string;
  onAudioData: (frequencyData: Uint8Array) => void;
  onClose: () => void;
}

export class LiveClient {
  private ai: GoogleGenAI;
  private sessionPromise: Promise<any> | null = null;
  private inputAudioContext: AudioContext | null = null;
  private outputAudioContext: AudioContext | null = null;
  private nextStartTime: number = 0;
  private sources: Set<AudioBufferSourceNode> = new Set();
  private stream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private analyser: AnalyserNode | null = null;
  private animationFrameId: number | null = null;

  constructor(apiKey: string) {
    this.ai = new GoogleGenAI({ apiKey });
  }

  async connect(config: LiveClientConfig) {
    this.inputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
    this.outputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    
    // Setup Analyser for visualization
    this.analyser = this.outputAudioContext.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.connect(this.outputAudioContext.destination); // Connect to speakers

    // Start Visualization Loop
    const bufferLength = this.analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    const draw = () => {
      if (!this.analyser) return;
      this.analyser.getByteFrequencyData(dataArray);
      config.onAudioData(dataArray);
      this.animationFrameId = requestAnimationFrame(draw);
    };
    draw();

    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });

    this.sessionPromise = this.ai.live.connect({
      model: 'gemini-2.5-flash-native-audio-preview-09-2025',
      callbacks: {
        onopen: () => {
          console.log("Live Session Opened");
          this.startAudioStreaming();
        },
        onmessage: async (message: LiveServerMessage) => {
          const base64Audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
          
          if (base64Audio) {
            if (!this.outputAudioContext) return;
            
            // Sync time
            this.nextStartTime = Math.max(this.nextStartTime, this.outputAudioContext.currentTime);

            const audioBuffer = await decodeAudioData(
              base64ToUint8Array(base64Audio),
              this.outputAudioContext,
              24000,
              1
            );

            const source = this.outputAudioContext.createBufferSource();
            source.buffer = audioBuffer;
            
            // Connect to analyser for visuals, then to destination
            if (this.analyser) {
                source.connect(this.analyser);
            } else {
                source.connect(this.outputAudioContext.destination);
            }

            source.addEventListener('ended', () => {
              this.sources.delete(source);
            });

            source.start(this.nextStartTime);
            this.nextStartTime += audioBuffer.duration;
            this.sources.add(source);
          }

          if (message.serverContent?.interrupted) {
            this.stopAudioOutput();
          }
        },
        onclose: () => {
          console.log("Live Session Closed");
          config.onClose();
        },
        onerror: (err) => {
          console.error("Live Session Error:", err);
          config.onClose();
        }
      },
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: config.voiceName || 'Puck' } },
        },
        systemInstruction: `
          ${config.personalityPrompt}
          You are hosting a "Goldfish (Carassius auratus)" Trivia Game for the user in **Cantonese (Hong Kong)**.
          1. Speak ONLY in Cantonese (Guangdonghua).
          2. Ask a trivia question specifically about Goldfish breeds, care, water quality, or history.
          3. Wait for the user's voice answer.
          4. Evaluate if they are right or wrong regarding Goldfish care/facts.
          5. Provide entertaining commentary based on your personality.
          6. Ask the next question.
          Keep it snappy and fun.
        `,
      },
    });
  }

  private startAudioStreaming() {
    if (!this.inputAudioContext || !this.stream || !this.sessionPromise) return;

    const source = this.inputAudioContext.createMediaStreamSource(this.stream);
    this.processor = this.inputAudioContext.createScriptProcessor(4096, 1, 1);

    this.processor.onaudioprocess = (e) => {
      const inputData = e.inputBuffer.getChannelData(0);
      const pcmBlob = createPcmBlob(inputData);
      
      this.sessionPromise?.then((session) => {
        session.sendRealtimeInput({ media: pcmBlob });
      });
    };

    source.connect(this.processor);
    this.processor.connect(this.inputAudioContext.destination);
  }

  private stopAudioOutput() {
    this.sources.forEach(s => s.stop());
    this.sources.clear();
    this.nextStartTime = 0;
  }

  async disconnect() {
    if (this.processor) {
      this.processor.disconnect();
      this.processor.onaudioprocess = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach(t => t.stop());
    }
    if (this.inputAudioContext) {
      await this.inputAudioContext.close();
    }
    if (this.outputAudioContext) {
      await this.outputAudioContext.close();
    }
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
    }
    this.sessionPromise?.then(session => {
        // cleanup
    });
  }
}