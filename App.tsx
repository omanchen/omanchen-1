
import React, { useState, useEffect, useRef } from 'react';
import { PERSONALITIES, TOPICS, DIFFICULTIES } from './constants';
import { GameMode, Personality, TriviaQuestion, Difficulty } from './types';
import { generateQuestions, playTTS } from './services/geminiService';
import { LiveClient } from './services/liveClient';
import { playCorrectSound, playWrongSound } from './services/soundEffects';
import Button from './components/Button';
import Visualizer from './components/Visualizer';
import Confetti from './components/Confetti';
import { SpeakerWaveIcon, MicrophoneIcon, SparklesIcon, BookOpenIcon, GlobeAltIcon, ArrowRightIcon, AcademicCapIcon, FireIcon } from '@heroicons/react/24/solid';

// Fallback visualizer data
const emptyAudioData = new Uint8Array(128).fill(0);

const App: React.FC = () => {
  const [gameMode, setGameMode] = useState<GameMode>(GameMode.SETUP);
  const [selectedPersonality, setSelectedPersonality] = useState<Personality>(PERSONALITIES[0]);
  const [selectedTopic, setSelectedTopic] = useState<string>(TOPICS[0]);
  const [selectedDifficulty, setSelectedDifficulty] = useState<Difficulty>('Medium');
  const [isLoading, setIsLoading] = useState(false);
  
  // Classic Mode State
  const [questions, setQuestions] = useState<TriviaQuestion[]>([]);
  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [multiplier, setMultiplier] = useState(1);
  const [lastScoreIncrease, setLastScoreIncrease] = useState(0);
  const [showResult, setShowResult] = useState(false);
  const [lastSelectedOption, setLastSelectedOption] = useState<string | null>(null);
  const [isHostSpeaking, setIsHostSpeaking] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const [isScoreAnimating, setIsScoreAnimating] = useState(false);
  const [scoreParticles, setScoreParticles] = useState<{id: number, style: React.CSSProperties}[]>([]);

  // Live Mode State
  const [isLiveConnected, setIsLiveConnected] = useState(false);
  const [audioVisualData, setAudioVisualData] = useState<Uint8Array>(emptyAudioData);
  const liveClientRef = useRef<LiveClient | null>(null);

  // Effect to animate score when it changes
  useEffect(() => {
    if (score > 0 && lastScoreIncrease > 0) {
      setIsScoreAnimating(true);
      
      // Create explosion particles
      const count = 10;
      const newParticles = [];
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * 360;
        const radian = (angle * Math.PI) / 180;
        const dist = 50 + Math.random() * 30; // Distance to travel
        const tx = Math.cos(radian) * dist;
        const ty = Math.sin(radian) * dist;
        
        newParticles.push({
            id: Date.now() + i,
            style: {
                '--tx': `${tx}px`,
                '--ty': `${ty}px`,
                backgroundColor: ['#fbbf24', '#f87171', '#34d399', '#60a5fa'][Math.floor(Math.random() * 4)] 
            } as React.CSSProperties // Type assertion to allow custom props
        });
      }
      setScoreParticles(newParticles);

      const timer = setTimeout(() => {
        setIsScoreAnimating(false);
        setScoreParticles([]);
      }, 800);
      
      return () => clearTimeout(timer);
    }
  }, [score, lastScoreIncrease]);

  const speak = (text: string) => {
    playTTS(
      text, 
      selectedPersonality.voiceName, 
      () => setIsHostSpeaking(true), 
      () => setIsHostSpeaking(false)
    );
  };

  // Setup Phase Handlers
  const handleStartClassic = async () => {
    setIsLoading(true);
    try {
      const q = await generateQuestions(selectedTopic, selectedPersonality.prompt, selectedDifficulty);
      setQuestions(q);
      setCurrentQIndex(0);
      setScore(0);
      setMultiplier(1);
      setLastScoreIncrease(0);
      setShowResult(false);
      setGameMode(GameMode.CLASSIC);
      
      // Intro TTS
      speak(`歡迎黎到金魚大百科挑戰！我係${selectedPersonality.name}，今日我哋要考下你關於${selectedTopic}嘅知識。難度係${selectedDifficulty === 'Easy' ? '入門級' : selectedDifficulty === 'Medium' ? '進階級' : '專家級'}。準備好未？開波！`);
    } catch (e) {
      console.error(e);
      alert("無法開始遊戲，請檢查網絡連接。");
    } finally {
      setIsLoading(false);
    }
  };

  const handleStartLive = async () => {
    setGameMode(GameMode.LIVE);
    setIsLiveConnected(true);
    
    liveClientRef.current = new LiveClient(process.env.API_KEY || '');
    
    await liveClientRef.current.connect({
      personalityPrompt: selectedPersonality.prompt,
      voiceName: selectedPersonality.voiceName,
      onAudioData: (data) => setAudioVisualData(new Uint8Array(data)), // Copy data to trigger re-render
      onClose: () => setIsLiveConnected(false)
    });
  };

  const handleDisconnectLive = async () => {
    if (liveClientRef.current) {
      await liveClientRef.current.disconnect();
      liveClientRef.current = null;
    }
    setIsLiveConnected(false);
    setGameMode(GameMode.GAME_OVER); // Simple exit to results screen or main menu
  };

  // Classic Game Handlers
  const handleOptionClick = (option: string) => {
    if (lastSelectedOption) return; // Prevent double click
    setLastSelectedOption(option);
    
    const currentQ = questions[currentQIndex];
    const isCorrect = option === currentQ.answer;

    if (isCorrect) {
      // Scale score based on difficulty and multiplier
      const basePoints = selectedDifficulty === 'Easy' ? 10 : selectedDifficulty === 'Medium' ? 20 : 30;
      const pointsToAdd = basePoints * multiplier;
      
      setLastScoreIncrease(pointsToAdd);
      setScore(s => s + pointsToAdd);
      setMultiplier(m => Math.min(m + 1, 5)); // Increase multiplier, cap at 5x
      
      playCorrectSound();
      setShowConfetti(true);
    } else {
      setMultiplier(1); // Reset multiplier
      playWrongSound();
    }
    
    // Show result after small delay
    setTimeout(() => {
        setShowResult(true);
        // Maybe read the explanation
        if (isCorrect) {
            speak("答啱咗！" + currentQ.explanation);
        } else {
            speak(`答錯咗啦！正確答案係 ${currentQ.answer}。` + currentQ.explanation);
        }
    }, 500);
  };

  const handleNextQuestion = () => {
    setLastSelectedOption(null);
    setShowResult(false);
    setShowConfetti(false);
    if (currentQIndex < questions.length - 1) {
      setCurrentQIndex(prev => prev + 1);
    } else {
      setGameMode(GameMode.GAME_OVER);
    }
  };

  const handleRestart = () => {
    setGameMode(GameMode.SETUP);
    setQuestions([]);
    setScore(0);
    setMultiplier(1);
    setLastScoreIncrease(0);
    setCurrentQIndex(0);
    setShowConfetti(false);
  };

  // Render Helpers
  const renderSetup = () => (
    <div className="max-w-4xl mx-auto p-6 space-y-12 animate-float">
      <div className="text-center space-y-4">
        <h1 className="text-6xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-orange-400 to-red-600">
          金魚大百科: Goldfish Trivia
        </h1>
        <p className="text-xl text-gray-300">選擇你嘅導師，挑戰養魚知識，睇下你係高手定係殺手！</p>
      </div>

      <div className="space-y-6">
        <h2 className="text-2xl font-bold text-white flex items-center gap-2">
          <SparklesIcon className="w-6 h-6 text-yellow-400" /> 揀個導師
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {PERSONALITIES.map(p => (
            <div 
              key={p.id}
              onClick={() => setSelectedPersonality(p)}
              className={`p-4 rounded-2xl border-2 cursor-pointer transition-all duration-300 hover:scale-105 ${
                selectedPersonality.id === p.id 
                  ? `border-orange-500 bg-gray-800 shadow-[0_0_20px_rgba(249,115,22,0.4)]` 
                  : 'border-gray-800 bg-gray-900/50 hover:bg-gray-800'
              }`}
            >
              <div className={`w-12 h-12 rounded-full mb-4 bg-gradient-to-br ${p.color}`} />
              <h3 className="font-bold text-lg">{p.name}</h3>
              <p className="text-sm text-gray-400 mt-2 leading-relaxed">{p.description}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-6">
        <h2 className="text-2xl font-bold text-white flex items-center gap-2">
          <BookOpenIcon className="w-6 h-6 text-cyan-400" /> 揀個話題
        </h2>
        <div className="flex flex-wrap gap-3">
          {TOPICS.map(topic => (
            <button
              key={topic}
              onClick={() => setSelectedTopic(topic)}
              className={`px-4 py-2 rounded-full text-sm font-semibold transition-all ${
                selectedTopic === topic
                  ? 'bg-white text-gray-900 shadow-lg scale-105'
                  : 'bg-gray-800 text-gray-400 hover:bg-gray-700'
              }`}
            >
              {(topic.includes('Search') || topic.includes('歷史')) && <GlobeAltIcon className="w-4 h-4 inline mr-1" />}
              {topic}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-6">
        <h2 className="text-2xl font-bold text-white flex items-center gap-2">
          <AcademicCapIcon className="w-6 h-6 text-green-400" /> 揀個難度
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {DIFFICULTIES.map(diff => (
            <div
              key={diff.id}
              onClick={() => setSelectedDifficulty(diff.id)}
              className={`p-4 rounded-xl border-2 cursor-pointer transition-all flex items-center justify-between ${
                selectedDifficulty === diff.id
                  ? `${diff.color} bg-gray-800 shadow-lg scale-105 font-bold`
                  : 'border-gray-700 text-gray-400 hover:bg-gray-800'
              }`}
            >
              <div>
                <div className="text-lg">{diff.label}</div>
                <div className="text-sm opacity-70">{diff.description}</div>
              </div>
              {selectedDifficulty === diff.id && <div className="w-3 h-3 rounded-full bg-current shadow-[0_0_10px_currentColor] animate-pulse" />}
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 justify-center pt-8">
        <Button 
            onClick={handleStartClassic} 
            isLoading={isLoading}
            className="w-full sm:w-auto bg-gradient-to-r from-orange-600 to-red-600 hover:from-orange-500 hover:to-red-500"
        >
          開始挑戰 (文字 + 語音)
        </Button>
        <Button 
            onClick={handleStartLive} 
            variant="secondary"
            isLoading={isLoading}
            className="w-full sm:w-auto border-orange-500/50 hover:bg-orange-900/20"
        >
            <MicrophoneIcon className="w-5 h-5 mr-2 text-orange-400" />
            同導師直接傾偈 (Live)
        </Button>
      </div>
    </div>
  );

  const renderClassicGame = () => {
    if (questions.length === 0) return null;
    const q = questions[currentQIndex];

    return (
      // Added pb-32 to ensure content isn't hidden behind fixed bottom button
      <div className="max-w-2xl mx-auto p-4 flex flex-col h-screen pt-12 md:pt-16 pb-32 relative z-10 overflow-y-auto no-scrollbar">
        {showConfetti && <Confetti />}
        
        <div className="mb-6 flex justify-between items-start text-gray-400 uppercase tracking-widest text-sm font-bold flex-shrink-0">
            <span className="mt-2">問題 {currentQIndex + 1}/{questions.length}</span>
            <div className="relative flex flex-col items-end min-w-[120px]">
                
                {/* Multiplier Badge - Show if next multiplier is high OR current streak is active */}
                {multiplier > 1 && (
                    <div className="flex items-center gap-1 text-yellow-400 font-black text-sm md:text-base animate-bounce mb-1 drop-shadow-[0_0_8px_rgba(250,204,21,0.6)]">
                         <FireIcon className="w-5 h-5 text-orange-500" />
                         連擊 x{multiplier}!
                    </div>
                )}

                {/* Floating score text based on last increase */}
                {isScoreAnimating && (
                    <span className="absolute top-8 right-0 text-green-400 font-black text-2xl animate-float-up whitespace-nowrap z-20 drop-shadow-lg">
                        +{lastScoreIncrease}
                    </span>
                )}

                {/* Particles */}
                {isScoreAnimating && scoreParticles.map(p => (
                    <div 
                        key={p.id} 
                        className="particle-burst shadow-[0_0_10px_currentColor]"
                        style={p.style as any}
                    />
                ))}

                {/* Main Score */}
                <span className={`text-xl transition-all duration-300 transform inline-block ${
                    isScoreAnimating 
                      ? 'animate-pop-bounce text-green-400 font-black text-2xl' 
                      : 'text-orange-400 font-bold'
                }`}>
                   分數: {score}
                </span>
            </div>
        </div>

        {/* AI Host Avatar */}
        <div className="flex justify-center mb-6 flex-shrink-0">
            <div className={`relative w-24 h-24 rounded-full bg-gradient-to-br ${selectedPersonality.color} p-1 shadow-xl transition-all duration-300 ${isHostSpeaking ? 'scale-110 shadow-[0_0_40px_rgba(249,115,22,0.6)]' : ''}`}>
                {isHostSpeaking && (
                    <div className="absolute inset-0 rounded-full border-4 border-orange-400 animate-ping opacity-30" />
                )}
                <div className="w-full h-full rounded-full bg-gray-900 flex items-center justify-center overflow-hidden">
                    <SpeakerWaveIcon className={`w-12 h-12 text-white/90 transition-all ${isHostSpeaking ? 'animate-pulse' : ''}`} />
                </div>
            </div>
        </div>

        <div className={`bg-gray-900/80 backdrop-blur-xl border rounded-3xl p-8 shadow-2xl relative overflow-hidden transition-all duration-500 mb-8 ${showResult && lastSelectedOption === q.answer ? 'border-green-500 shadow-[0_0_30px_rgba(34,197,94,0.3)]' : 'border-gray-700'}`}>
            <div className={`absolute top-0 left-0 w-full h-1 bg-gradient-to-r ${selectedPersonality.color}`} />
            
            <h2 className="text-2xl font-bold mb-6 leading-relaxed flex gap-3">
              {q.question}
              <button 
                onClick={() => speak(q.question)}
                className="p-2 rounded-full hover:bg-gray-800 transition-colors self-start flex-shrink-0"
                title="朗讀問題"
              >
                  <SpeakerWaveIcon className="w-5 h-5 text-orange-400" />
              </button>
            </h2>

            <div className="space-y-3">
                {q.options.map((option, idx) => {
                    let btnClass = "w-full text-left p-4 rounded-xl border border-gray-700 hover:bg-gray-800 transition-all font-medium";
                    if (showResult) {
                        if (option === q.answer) btnClass = "w-full text-left p-4 rounded-xl border border-green-500 bg-green-500/10 text-green-400 font-bold shadow-[0_0_15px_rgba(34,197,94,0.4)]";
                        else if (option === lastSelectedOption) btnClass = "w-full text-left p-4 rounded-xl border border-red-500 bg-red-500/10 text-red-400";
                        else btnClass = "w-full text-left p-4 rounded-xl border border-gray-800 bg-gray-900/50 text-gray-500 opacity-50";
                    } else if (lastSelectedOption === option) {
                         btnClass = "w-full text-left p-4 rounded-xl border border-orange-500 bg-orange-500/20";
                    }

                    return (
                        <button
                            key={idx}
                            onClick={() => handleOptionClick(option)}
                            disabled={!!lastSelectedOption}
                            className={btnClass}
                        >
                            {option}
                        </button>
                    );
                })}
            </div>

            {showResult && (
                <div className="mt-6 pt-6 border-t border-gray-800 animate-fade-in">
                    <p className="text-gray-300 italic mb-4">
                        <span className="font-bold text-orange-400">{selectedPersonality.name}:</span> "{q.explanation}"
                    </p>
                    {/* Next button removed from here to be fixed at bottom */}
                </div>
            )}
        </div>

        {/* Fixed Bottom Action Bar - Always Visible when result is shown */}
        {showResult && (
            <div className="fixed bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-gray-950 via-gray-900 to-transparent z-50 flex justify-center">
                <Button 
                    onClick={handleNextQuestion} 
                    className="w-full max-w-md text-lg py-4 shadow-[0_0_30px_rgba(249,115,22,0.4)] bg-gradient-to-r from-orange-600 to-red-600 hover:scale-105 transition-transform"
                >
                    {currentQIndex < questions.length - 1 ? (
                      <>下一題 <ArrowRightIcon className="w-6 h-6 ml-2" /></>
                    ) : (
                      <>睇結果 <SparklesIcon className="w-6 h-6 ml-2" /></>
                    )}
                </Button>
            </div>
        )}
      </div>
    );
  };

  const renderLiveGame = () => (
    <div className="flex flex-col items-center justify-center h-screen p-6 relative overflow-hidden">
      {/* Background Ambience */}
      <div className="absolute inset-0 bg-gray-900 z-0">
         <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-orange-900/20 rounded-full blur-3xl animate-pulse"></div>
         <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-red-900/20 rounded-full blur-3xl animate-pulse" style={{animationDelay: '1s'}}></div>
      </div>

      <div className="z-10 w-full max-w-md space-y-8 text-center">
         <div className="space-y-2">
            <h2 className="text-3xl font-bold text-white tracking-tight">連線中：{selectedPersonality.name}</h2>
            <p className="text-orange-300 uppercase tracking-widest text-xs font-bold">金魚街專線接通中</p>
         </div>

         {/* Avatar / Visualizer Container */}
         <div className="relative w-64 h-64 mx-auto flex items-center justify-center">
             <div className={`absolute inset-0 rounded-full border-4 border-dashed border-orange-700 animate-[spin_10s_linear_infinite] opacity-30`} />
             <div className={`w-48 h-48 rounded-full bg-gradient-to-br ${selectedPersonality.color} shadow-[0_0_50px_rgba(0,0,0,0.5)] flex items-center justify-center relative overflow-hidden pulse-glow`}>
                  <div className="absolute inset-0 bg-black/20" />
                  {/* Visualizer Overlay */}
                  <div className="w-full h-full opacity-60 mix-blend-overlay">
                    <Visualizer audioData={audioVisualData} />
                  </div>
                  <MicrophoneIcon className="w-16 h-16 text-white z-10 opacity-90" />
             </div>
         </div>

         <div className="bg-gray-800/50 backdrop-blur-md rounded-2xl p-6 border border-white/5">
            <p className="text-gray-300 text-sm">
                請用廣東話發問或者回答。
                <br/>講完可以講「停」或者撳掣結束。
            </p>
         </div>

         <Button variant="danger" onClick={handleDisconnectLive} className="w-full">
             返去水面 (結束)
         </Button>
      </div>
    </div>
  );

  const renderGameOver = () => (
    <div className="max-w-md mx-auto p-8 text-center h-screen flex flex-col justify-center items-center space-y-8">
        <h1 className="text-5xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-orange-400 to-red-500">
            挑戰完結!
        </h1>
        {score > 0 && (
             <div className="text-8xl font-black text-white drop-shadow-[0_0_15px_rgba(255,255,255,0.3)]">
                {score}
             </div>
        )}
        <p className="text-gray-400">
            {gameMode === GameMode.LIVE ? "多謝傾偈！記得換水啊。" : "最終分數"}
        </p>
        <Button onClick={handleRestart} className="w-full bg-gradient-to-r from-orange-600 to-red-600">再來一次</Button>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-950 text-white selection:bg-orange-500/30">
        {gameMode === GameMode.SETUP && renderSetup()}
        {gameMode === GameMode.CLASSIC && renderClassicGame()}
        {gameMode === GameMode.LIVE && renderLiveGame()}
        {gameMode === GameMode.GAME_OVER && renderGameOver()}
    </div>
  );
};

export default App;
