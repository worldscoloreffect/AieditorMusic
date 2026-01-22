import React, { useState, useEffect } from 'react';
import { Upload, Music, AlertCircle, Settings, X, KeyRound } from 'lucide-react';
import { analyzeAudioLyrics } from './services/geminiService';
import Visualizer from './components/Visualizer';
import NoteWidget from './components/NoteWidget';
import { AnalysisResult, AppState } from './types';

function App() {
  const [appState, setAppState] = useState<AppState>(AppState.IDLE);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [analysisData, setAnalysisData] = useState<AnalysisResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  
  // API Key State
  const [apiKey, setApiKey] = useState<string>('');
  const [showSettings, setShowSettings] = useState(false);
  const [tempKey, setTempKey] = useState('');

  // Load API Key on Mount
  useEffect(() => {
      const storedKey = localStorage.getItem('GEMINI_API_KEY');
      if (storedKey) {
          setApiKey(storedKey);
          setTempKey(storedKey);
      } else {
          // If no key, show settings immediately
          setShowSettings(true);
      }
  }, []);

  const handleSaveKey = () => {
      if (tempKey.trim()) {
          localStorage.setItem('GEMINI_API_KEY', tempKey.trim());
          setApiKey(tempKey.trim());
          setShowSettings(false);
          setErrorMsg(null);
      }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!apiKey) {
        setShowSettings(true);
        setErrorMsg("Please enter your Gemini API Key first.");
        return;
    }

    // Basic validation
    if (!file.type.startsWith('audio/')) {
      setErrorMsg("Please upload a valid audio file.");
      return;
    }
    
    // Size check
    if (file.size > 20 * 1024 * 1024) { 
        setErrorMsg("File is too large for this browser-based demo (Max 20MB).");
        return;
    }

    setAudioFile(file);
    setAppState(AppState.ANALYZING);
    setErrorMsg(null);

    try {
      const result = await analyzeAudioLyrics(file, apiKey);
      setAnalysisData(result);
      setAppState(AppState.READY);
    } catch (err: any) {
      console.error(err);
      setAppState(AppState.ERROR);
      // Clean error message
      let msg = "Failed to analyze audio.";
      if (err.message && err.message.includes('API Key')) {
          msg = "Invalid API Key or API Error. Please check your settings.";
          setShowSettings(true);
      }
      setErrorMsg(msg);
    }
  };

  const resetApp = () => {
    setAppState(AppState.IDLE);
    setAudioFile(null);
    setAnalysisData(null);
    setErrorMsg(null);
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-white flex flex-col relative">
      
      {/* Floating Note Widget - Always Visible */}
      <NoteWidget />

      {/* Settings Modal */}
      {showSettings && (
          <div className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-zinc-900 border border-zinc-700 rounded-2xl p-6 w-full max-w-md shadow-2xl animate-fade-in-up">
                  <div className="flex justify-between items-center mb-6">
                      <div className="flex items-center gap-2 text-indigo-400">
                          <Settings size={24} />
                          <h2 className="text-xl font-bold text-white">Settings</h2>
                      </div>
                      <button onClick={() => setShowSettings(false)} className="text-zinc-500 hover:text-white">
                          <X size={24} />
                      </button>
                  </div>

                  <div className="space-y-4">
                      <div>
                          <label className="block text-sm font-medium text-zinc-300 mb-2">Gemini API Key</label>
                          <div className="relative">
                              <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" size={16} />
                              <input 
                                  type="password" 
                                  value={tempKey}
                                  onChange={(e) => setTempKey(e.target.value)}
                                  placeholder="AIzaSy..."
                                  className="w-full bg-zinc-950 border border-zinc-700 rounded-lg pl-10 pr-4 py-3 text-white focus:outline-none focus:border-indigo-500 transition-colors"
                              />
                          </div>
                          <p className="mt-2 text-xs text-zinc-500">
                              Your key is stored locally in your browser. Get a free key at{' '}
                              <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer" className="text-indigo-400 hover:underline">
                                  aistudio.google.com
                              </a>
                          </p>
                      </div>

                      <button 
                          onClick={handleSaveKey}
                          className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium py-3 rounded-lg transition-all active:scale-95"
                      >
                          Save API Key
                      </button>
                  </div>
              </div>
          </div>
      )}

      {/* Header */}
      <header className="w-full p-6 border-b border-zinc-800 flex justify-between items-center bg-[#09090b]/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-lg flex items-center justify-center">
            <Music className="text-white w-5 h-5" />
          </div>
          <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-zinc-400">
            Gemini Lyric Video
          </h1>
        </div>
        
        <div className="flex items-center gap-4">
            <div className="text-xs text-zinc-500 font-mono hidden sm:block">
                Powered by Gemini 2.0 Flash
            </div>
            <button 
                onClick={() => setShowSettings(true)}
                className="p-2 text-zinc-400 hover:text-white hover:bg-zinc-800 rounded-lg transition-colors"
                title="API Key Settings"
            >
                <Settings size={20} />
            </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col items-center justify-center p-4 sm:p-8">
        
        {appState === AppState.IDLE && (
          <div className="w-full max-w-xl text-center space-y-8 animate-fade-in-up">
            <div className="space-y-2">
              <h2 className="text-4xl font-bold tracking-tight text-white">
                Turn Audio into <span className="text-indigo-400">Visuals</span>
              </h2>
              <p className="text-zinc-400 text-lg">
                Upload a song. Gemini will listen, transcribe the lyrics with exact timing, and generate a music video for you.
              </p>
            </div>

            <div className="relative group cursor-pointer">
              <div className="absolute -inset-1 bg-gradient-to-r from-indigo-600 to-purple-600 rounded-2xl blur opacity-25 group-hover:opacity-75 transition duration-1000 group-hover:duration-200"></div>
              <label className="relative flex flex-col items-center justify-center w-full h-64 border-2 border-zinc-700 border-dashed rounded-xl bg-zinc-900/50 hover:bg-zinc-800/50 transition-colors cursor-pointer">
                <div className="flex flex-col items-center justify-center pt-5 pb-6">
                  <Upload className="w-12 h-12 text-zinc-400 mb-4 group-hover:text-indigo-400 transition-colors" />
                  <p className="mb-2 text-sm text-zinc-300">
                    <span className="font-semibold">Click to upload</span> or drag and drop
                  </p>
                  <p className="text-xs text-zinc-500">MP3, WAV, AAC (Max 20MB)</p>
                </div>
                <input 
                  type="file" 
                  className="hidden" 
                  accept="audio/*" 
                  onChange={handleFileUpload}
                />
              </label>
            </div>

            {errorMsg && (
              <div className="flex items-center gap-2 text-red-400 bg-red-400/10 p-4 rounded-lg text-sm justify-center">
                <AlertCircle size={16} />
                {errorMsg}
              </div>
            )}
          </div>
        )}

        {appState === AppState.ANALYZING && (
          <div className="flex flex-col items-center gap-6 animate-pulse">
            <div className="relative w-24 h-24">
               <div className="absolute inset-0 border-4 border-indigo-500/30 rounded-full"></div>
               <div className="absolute inset-0 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
               <Music className="absolute inset-0 m-auto text-indigo-400 w-8 h-8 animate-bounce" />
            </div>
            <div className="text-center space-y-2">
              <h3 className="text-xl font-semibold text-white">Analyzing Audio...</h3>
              <p className="text-zinc-400 max-w-sm">
                Gemini is listening to your track, extracting lyrics, and calculating timestamps. This might take a minute.
              </p>
            </div>
          </div>
        )}

        {appState === AppState.ERROR && (
           <div className="text-center space-y-6">
             <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mx-auto text-red-500">
                <AlertCircle size={32} />
             </div>
             <div className="space-y-2">
                <h3 className="text-xl font-semibold text-white">Something went wrong</h3>
                <p className="text-zinc-400 max-w-md mx-auto">{errorMsg || "An unknown error occurred."}</p>
             </div>
             <button 
                onClick={resetApp}
                className="px-6 py-2 bg-zinc-800 hover:bg-zinc-700 rounded-lg text-white transition-colors"
             >
                Try Again
             </button>
           </div>
        )}

        {appState === AppState.READY && analysisData && (
          <Visualizer 
            audioFile={audioFile}
            analysisData={analysisData}
            onReset={resetApp}
          />
        )}

      </main>
    </div>
  );
}

export default App;