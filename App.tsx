import React, { useState, useEffect, useRef } from 'react';
import { PERSONALITIES, TOPICS } from './constants';
import { GameMode, Personality, TriviaQuestion } from './types';
import { generateQuestions, playTTS } from './services/geminiService';
import { LiveClient } from './services/liveClient';
import Button from './components/Button';
import Visualizer from './components/Visualizer';
import { SpeakerWaveIcon, MicrophoneIcon, SparklesIcon, BookOpenIcon, GlobeAltIcon } from '@heroicons/react/24/solid';

// Fallback visualizer data
const emptyAudioData = new Uint8Array(128).fill(0);

const App: React.FC = () => {
  const [gameMode, setGameMode] = useState<GameMode>(GameMode.SETUP);
  const [selectedPersonality, setSelectedPersonality] = useState<Personality>(PERSONALITIES[0]);
  const [selectedTopic, setSelectedTopic] = useState<string>(TOPICS[0]);
  const [isLoading, setIsLoading] = useState(false);
  
  // Classic Mode State
  const [questions, setQuestions] = useState<TriviaQuestion[]>([]);
  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [showResult, setShowResult] = useState(false);
  const [lastSelectedOption, setLastSelectedOption] = useState<string | null>(null);
  const [isHostSpeaking, setIsHostSpeaking] = useState(false);

  // Live Mode State
  const [isLiveConnected, setIsLiveConnected] = useState(false);
  const [audioVisualData, setAudioVisualData] = useState<Uint8Array>(emptyAudioData);
  const liveClientRef = useRef<LiveClient | null>(null);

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
      const q = await generateQuestions(selectedTopic, selectedPersonality.prompt);
      setQuestions(q);
      setCurrentQIndex(0);
      setScore(0);
      setShowResult(false);
      setGameMode(GameMode.CLASSIC);
      
      // Intro TTS
      speak(`欢迎来到游戏！我是${selectedPersonality.name}，我们今天的话题是${selectedTopic}。准备好了吗？开始！`);
    } catch (e) {
      console.error(e);
      alert("无法开始游戏，请检查网络连接。");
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

    if (isCorrect) setScore(s => s + 10);
    
    // Show result after small delay
    setTimeout(() => {
        setShowResult(true);
        // Maybe read the explanation
        if (isCorrect) {
            speak("回答正确！" + currentQ.explanation);
        } else {
            speak(`回答错误！正确答案是 ${currentQ.answer}。` + currentQ.explanation);
        }
    }, 500);
  };

  const handleNextQuestion = () => {
    setLastSelectedOption(null);
    setShowResult(false);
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
    setCurrentQIndex(0);
  };

  // Render Helpers
  const renderSetup = () => (
    <div className="max-w-4xl mx-auto p-6 space-y-12 animate-float">
      <div className="text-center space-y-4">
        <h1 className="text-6xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-pink-600">
          TriviaAI: 智能问答
        </h1>
        <p className="text-xl text-gray-300">选择你的主持人，选择话题，开启你的智慧之旅。</p>
      </div>

      <div className="space-y-6">
        <h2 className="text-2xl font-bold text-white flex items-center gap-2">
          <SparklesIcon className="w-6 h-6 text-yellow-400" /> 选择主持风格
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {PERSONALITIES.map(p => (
            <div 
              key={p.id}
              onClick={() => setSelectedPersonality(p)}
              className={`p-4 rounded-2xl border-2 cursor-pointer transition-all duration-300 hover:scale-105 ${
                selectedPersonality.id === p.id 
                  ? `border-purple-500 bg-gray-800 shadow-[0_0_20px_rgba(168,85,247,0.4)]` 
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
          <BookOpenIcon className="w-6 h-6 text-blue-400" /> 选择话题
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
              {(topic.includes('Search') || topic.includes('搜')) && <GlobeAltIcon className="w-4 h-4 inline mr-1" />}
              {topic}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 justify-center pt-8">
        <Button 
            onClick={handleStartClassic} 
            isLoading={isLoading}
            className="w-full sm:w-auto"
        >
          开始经典模式 (文字 + 语音)
        </Button>
        <Button 
            onClick={handleStartLive} 
            variant="secondary"
            isLoading={isLoading}
            className="w-full sm:w-auto border-purple-500/50"
        >
            <MicrophoneIcon className="w-5 h-5 mr-2 text-purple-400" />
            开始语音对话 (Live)
        </Button>
      </div>
    </div>
  );

  const renderClassicGame = () => {
    if (questions.length === 0) return null;
    const q = questions[currentQIndex];

    return (
      <div className="max-w-2xl mx-auto p-4 flex flex-col h-screen justify-center">
        <div className="mb-6 flex justify-between items-center text-gray-400 uppercase tracking-widest text-sm font-bold">
            <span>问题 {currentQIndex + 1}/{questions.length}</span>
            <span className="text-purple-400">得分: {score}</span>
        </div>

        {/* AI Host Avatar */}
        <div className="flex justify-center mb-6">
            <div className={`relative w-24 h-24 rounded-full bg-gradient-to-br ${selectedPersonality.color} p-1 shadow-xl transition-all duration-300 ${isHostSpeaking ? 'scale-110 shadow-[0_0_40px_rgba(139,92,246,0.6)]' : ''}`}>
                {isHostSpeaking && (
                    <div className="absolute inset-0 rounded-full border-4 border-purple-400 animate-ping opacity-30" />
                )}
                <div className="w-full h-full rounded-full bg-gray-900 flex items-center justify-center overflow-hidden">
                    <SpeakerWaveIcon className={`w-12 h-12 text-white/90 transition-all ${isHostSpeaking ? 'animate-pulse' : ''}`} />
                </div>
            </div>
        </div>

        <div className="bg-gray-900/80 backdrop-blur-xl border border-gray-700 rounded-3xl p-8 shadow-2xl relative overflow-hidden">
            <div className={`absolute top-0 left-0 w-full h-1 bg-gradient-to-r ${selectedPersonality.color}`} />
            
            <h2 className="text-2xl font-bold mb-6 leading-relaxed flex gap-3">
              {q.question}
              <button 
                onClick={() => speak(q.question)}
                className="p-2 rounded-full hover:bg-gray-800 transition-colors self-start"
                title="朗读问题"
              >
                  <SpeakerWaveIcon className="w-5 h-5 text-purple-400" />
              </button>
            </h2>

            <div className="space-y-3">
                {q.options.map((option, idx) => {
                    let btnClass = "w-full text-left p-4 rounded-xl border border-gray-700 hover:bg-gray-800 transition-all font-medium";
                    if (showResult) {
                        if (option === q.answer) btnClass = "w-full text-left p-4 rounded-xl border border-green-500 bg-green-500/10 text-green-400 font-bold";
                        else if (option === lastSelectedOption) btnClass = "w-full text-left p-4 rounded-xl border border-red-500 bg-red-500/10 text-red-400";
                        else btnClass = "w-full text-left p-4 rounded-xl border border-gray-800 bg-gray-900/50 text-gray-500 opacity-50";
                    } else if (lastSelectedOption === option) {
                         btnClass = "w-full text-left p-4 rounded-xl border border-purple-500 bg-purple-500/20";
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
                        <span className="font-bold text-purple-400">{selectedPersonality.name}:</span> "{q.explanation}"
                    </p>
                    <Button onClick={handleNextQuestion} className="w-full">
                        {currentQIndex < questions.length - 1 ? "下一题" : "查看结果"}
                    </Button>
                </div>
            )}
        </div>
      </div>
    );
  };

  const renderLiveGame = () => (
    <div className="flex flex-col items-center justify-center h-screen p-6 relative overflow-hidden">
      {/* Background Ambience */}
      <div className="absolute inset-0 bg-gray-900 z-0">
         <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-purple-900/20 rounded-full blur-3xl animate-pulse"></div>
         <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-blue-900/20 rounded-full blur-3xl animate-pulse" style={{animationDelay: '1s'}}></div>
      </div>

      <div className="z-10 w-full max-w-md space-y-8 text-center">
         <div className="space-y-2">
            <h2 className="text-3xl font-bold text-white tracking-tight">正在连线：{selectedPersonality.name}</h2>
            <p className="text-purple-300 uppercase tracking-widest text-xs font-bold">语音对话进行中</p>
         </div>

         {/* Avatar / Visualizer Container */}
         <div className="relative w-64 h-64 mx-auto flex items-center justify-center">
             <div className={`absolute inset-0 rounded-full border-4 border-dashed border-gray-700 animate-[spin_10s_linear_infinite] opacity-30`} />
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
                请清晰说话，我在听！我会提问并计分。
                <br/>说完请说“停止”或点击结束。
            </p>
         </div>

         <Button variant="danger" onClick={handleDisconnectLive} className="w-full">
             结束会话
         </Button>
      </div>
    </div>
  );

  const renderGameOver = () => (
    <div className="max-w-md mx-auto p-8 text-center h-screen flex flex-col justify-center items-center space-y-8">
        <h1 className="text-5xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-green-400 to-blue-500">
            游戏结束!
        </h1>
        {score > 0 && (
             <div className="text-8xl font-black text-white drop-shadow-[0_0_15px_rgba(255,255,255,0.3)]">
                {score}
             </div>
        )}
        <p className="text-gray-400">
            {gameMode === GameMode.LIVE ? "精彩的对话！希望你玩得开心。" : "最终得分"}
        </p>
        <Button onClick={handleRestart} className="w-full">再玩一次</Button>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-950 text-white selection:bg-purple-500/30">
        {gameMode === GameMode.SETUP && renderSetup()}
        {gameMode === GameMode.CLASSIC && renderClassicGame()}
        {gameMode === GameMode.LIVE && renderLiveGame()}
        {gameMode === GameMode.GAME_OVER && renderGameOver()}
    </div>
  );
};

export default App;