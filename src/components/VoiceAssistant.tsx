'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import type { VoiceAssistantState, TranscriptionResult, SynthesisResult, WorkerMessage } from '../types';
import { AudioProcessor, VoiceActivityDetector } from '../lib/audio-utils';
import { OpenAIClient } from '../lib/openai-client';
import { PerformanceLogger } from '../lib/performance-logger';

const VoiceAssistant: React.FC = () => {
  const [state, setState] = useState<VoiceAssistantState>({
    isRecording: false,
    isProcessing: false,
    isPlaying: false,
    currentTranscript: '',
    lastResponse: '',
    metrics: null,
    error: null
  });
  
  const [apiKey, setApiKey] = useState('');
  const [isSetup, setIsSetup] = useState(false);
  
  // Refs
  const whisperWorkerRef = useRef<Worker | null>(null);
  const ttsWorkerRef = useRef<Worker | null>(null);
  const audioProcessorRef = useRef<AudioProcessor | null>(null);
  const vadRef = useRef<VoiceActivityDetector | null>(null);
  const openaiClientRef = useRef<OpenAIClient | null>(null);
  const performanceLoggerRef = useRef<PerformanceLogger | null>(null);
  const conversationHistoryRef = useRef<Array<{role: string; content: string}>>([]);
  
  // Audio recording state
  const audioChunksRef = useRef<Float32Array[]>([]);
  const isRecordingRef = useRef(false);
  
  // Initialize workers and services
  useEffect(() => {
    const initializeServices = async () => {
      try {
        // Initialize performance logger
        performanceLoggerRef.current = new PerformanceLogger();
        
        // Initialize VAD
        vadRef.current = new VoiceActivityDetector();
        
        // Initialize audio processor
        audioProcessorRef.current = new AudioProcessor();
        await audioProcessorRef.current.initialize();
        
        // Initialize Whisper worker
        whisperWorkerRef.current = new Worker('/workers/whisper-worker.js');
        whisperWorkerRef.current.onmessage = handleWhisperMessage;
        whisperWorkerRef.current.postMessage({ type: 'init' });
        
        // Initialize TTS worker
        ttsWorkerRef.current = new Worker('/workers/tts-worker.js');
        ttsWorkerRef.current.onmessage = handleTTSMessage;
        ttsWorkerRef.current.postMessage({ type: 'init' });
        
        console.log('✅ All services initialized');
      } catch (error) {
        console.error('❌ Failed to initialize services:', error);
        setState(prev => ({ ...prev, error: `Initialization failed: ${error}` }));
      }
    };
    
    initializeServices();
    
    // Cleanup on unmount
    return () => {
      whisperWorkerRef.current?.terminate();
      ttsWorkerRef.current?.terminate();
      audioProcessorRef.current?.cleanup();
    };
  }, []);
  
  // Setup OpenAI client when API key is provided
  const handleSetup = useCallback(() => {
    if (!apiKey.trim()) {
      setState(prev => ({ ...prev, error: 'Please enter your OpenAI API key' }));
      return;
    }
    
    try {
      openaiClientRef.current = new OpenAIClient(apiKey);
      setIsSetup(true);
      setState(prev => ({ ...prev, error: null }));
      console.log('✅ OpenAI client initialized');
    } catch (error) {
      setState(prev => ({ ...prev, error: `Failed to setup OpenAI: ${error}` }));
    }
  }, [apiKey]);
  
  // Handle Whisper worker messages
  const handleWhisperMessage = useCallback((event: MessageEvent<WorkerMessage>) => {
    const { type, result, error } = event.data;
    
    switch (type) {
      case 'whisper-ready':
        console.log('🎤 Whisper ready');
        break;
        
      case 'transcription-result':
        if (error) {
          setState(prev => ({ ...prev, error: `Transcription failed: ${error}` }));
          return;
        }
        
        const transcription = result as TranscriptionResult;
        console.log('📝 Transcription:', transcription.text);
        
        setState(prev => ({ ...prev, currentTranscript: transcription.text }));
        
        // Log STT performance
        if (transcription.processingTime) {
          performanceLoggerRef.current?.logSTT(transcription.processingTime);
        }
        
        // Send to OpenAI
        handleOpenAIRequest(transcription.text);
        break;
        
      case 'partial-transcription':
        if (result && !result.error) {
          setState(prev => ({ ...prev, currentTranscript: result.text + '...' }));
        }
        break;
        
      case 'error':
        setState(prev => ({ ...prev, error: `Whisper error: ${error}` }));
        break;
    }
  }, []);
  
  // Handle TTS worker messages
  const handleTTSMessage = useCallback((event: MessageEvent<WorkerMessage>) => {
    const { type, result, error } = event.data;
    
    switch (type) {
      case 'tts-ready':
        console.log('🔊 TTS ready');
        break;
        
      case 'synthesis-result':
        if (error) {
          setState(prev => ({ ...prev, error: `TTS failed: ${error}`, isProcessing: false }));
          return;
        }
        
        const synthesis = result as SynthesisResult;
        console.log('🎵 Audio synthesized');
        
        // Log TTS performance
        if (synthesis.processingTime) {
          performanceLoggerRef.current?.logTTS(synthesis.processingTime);
        }
        
        // Play audio
        handleAudioPlayback(synthesis);
        break;
        
      case 'error':
        setState(prev => ({ ...prev, error: `TTS error: ${error}`, isProcessing: false }));
        break;
    }
  }, []);
  
  // Handle OpenAI API request
  const handleOpenAIRequest = useCallback(async (text: string) => {
    if (!openaiClientRef.current) {
      setState(prev => ({ ...prev, error: 'OpenAI client not initialized' }));
      return;
    }
    
    try {
      setState(prev => ({ ...prev, isProcessing: true }));
      
      const apiStartTime = performance.now();
      const { response } = await openaiClientRef.current.getChatCompletion(
        text,
        conversationHistoryRef.current
      );
      const apiEndTime = performance.now();
      
      // Log API performance
      performanceLoggerRef.current?.logAPI(apiEndTime - apiStartTime);
      
      // Update conversation history
      conversationHistoryRef.current.push(
        { role: 'user', content: text },
        { role: 'assistant', content: response }
      );
      
      // Keep only last 10 messages to manage memory
      if (conversationHistoryRef.current.length > 10) {
        conversationHistoryRef.current = conversationHistoryRef.current.slice(-10);
      }
      
      setState(prev => ({ ...prev, lastResponse: response }));
      
      // Send to TTS
      if (ttsWorkerRef.current) {
        ttsWorkerRef.current.postMessage({
          type: 'synthesize',
          id: `tts-${Date.now()}`,
          data: {
            text: response,
            options: { voice: 'default', speed: 1.0, pitch: 1.0 }
          }
        });
      }
      
    } catch (error) {
      console.error('OpenAI request failed:', error);
      setState(prev => ({ 
        ...prev, 
        error: `AI request failed: ${error}`,
        isProcessing: false 
      }));
    }
  }, []);
  
  // Handle audio playback
  const handleAudioPlayback = useCallback(async (synthesis: SynthesisResult) => {
    if (!audioProcessorRef.current) {
      setState(prev => ({ ...prev, error: 'Audio processor not available' }));
      return;
    }
    
    try {
      setState(prev => ({ ...prev, isPlaying: true, isProcessing: false }));
      
      // Log playback start time
      performanceLoggerRef.current?.logPlaybackStart();
      
      // Update metrics in state
      const metrics = performanceLoggerRef.current?.getMetrics();
      setState(prev => ({ ...prev, metrics }));
      
      await audioProcessorRef.current.playAudio(synthesis.audioData, synthesis.sampleRate);
      
      setState(prev => ({ ...prev, isPlaying: false }));
      
    } catch (error) {
      console.error('Audio playback failed:', error);
      setState(prev => ({ 
        ...prev, 
        error: `Audio playback failed: ${error}`,
        isPlaying: false,
        isProcessing: false 
      }));
    }
  }, []);
  
  // Handle audio chunks from recording
  const handleAudioChunk = useCallback((audioChunk: Float32Array) => {
    if (!isRecordingRef.current) return;
    
    audioChunksRef.current.push(audioChunk);
    
    // Voice activity detection
    if (vadRef.current) {
      const { isSpeaking, shouldStop } = vadRef.current.detectSpeech(audioChunk);
      
      if (shouldStop && audioChunksRef.current.length > 0) {
        // Auto-stop recording after silence
        handleStopRecording();
      }
    }
    
    // Send chunk for live transcription (optional)
    if (whisperWorkerRef.current && audioChunksRef.current.length % 10 === 0) {
      whisperWorkerRef.current.postMessage({
        type: 'stream-audio',
        data: { audioChunk }
      });
    }
  }, []);
  
  // Start recording
  const handleStartRecording = useCallback(async () => {
    if (!audioProcessorRef.current || !whisperWorkerRef.current) {
      setState(prev => ({ ...prev, error: 'Services not ready' }));
      return;
    }
    
    try {
      setState(prev => ({ 
        ...prev, 
        isRecording: true, 
        currentTranscript: '',
        error: null 
      }));
      
      // Reset state
      audioChunksRef.current = [];
      isRecordingRef.current = true;
      vadRef.current?.reset();
      performanceLoggerRef.current?.startSession();
      
      await audioProcessorRef.current.startRecording(handleAudioChunk);
      
      console.log('🎤 Recording started');
      
    } catch (error) {
      console.error('Failed to start recording:', error);
      setState(prev => ({ 
        ...prev, 
        error: `Recording failed: ${error}`,
        isRecording: false 
      }));
    }
  }, [handleAudioChunk]);
  
  // Stop recording
  const handleStopRecording = useCallback(() => {
    if (!audioProcessorRef.current || !whisperWorkerRef.current) return;
    
    isRecordingRef.current = false;
    audioProcessorRef.current.stopRecording();
    
    setState(prev => ({ ...prev, isRecording: false }));
    
    // Combine all audio chunks
    if (audioChunksRef.current.length > 0) {
      const totalLength = audioChunksRef.current.reduce((sum, chunk) => sum + chunk.length, 0);
      const combinedAudio = new Float32Array(totalLength);
      
      let offset = 0;
      for (const chunk of audioChunksRef.current) {
        combinedAudio.set(chunk, offset);
        offset += chunk.length;
      }
      
      // Send for transcription
      whisperWorkerRef.current.postMessage({
        type: 'transcribe',
        id: `whisper-${Date.now()}`,
        data: { audioData: combinedAudio }
      });
      
      console.log('🎤 Recording stopped, processing audio...');
    }
  }, []);
  
  // Toggle recording
  const toggleRecording = useCallback(() => {
    if (state.isRecording) {
      handleStopRecording();
    } else {
      handleStartRecording();
    }
  }, [state.isRecording, handleStartRecording, handleStopRecording]);
  
  if (!isSetup) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-900 via-purple-900 to-indigo-900 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white/10 backdrop-blur-lg rounded-3xl p-8 shadow-2xl border border-white/20">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-white mb-2">🎤 Voice AI Assistant</h1>
            <p className="text-white/70">Offline-capable voice assistant with local processing</p>
          </div>
          
          <div className="space-y-6">
            <div>
              <label className="block text-white/80 text-sm font-medium mb-2">
                OpenAI API Key
              </label>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="sk-..."
                className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent"
              />
            </div>
            
            <button
              onClick={handleSetup}
              disabled={!apiKey.trim()}
              className="w-full py-3 bg-gradient-to-r from-blue-500 to-purple-600 text-white font-semibold rounded-xl hover:from-blue-600 hover:to-purple-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 transform hover:scale-105"
            >
              Initialize Assistant
            </button>
            
            {state.error && (
              <div className="p-4 bg-red-500/20 border border-red-400/30 rounded-xl text-red-200 text-sm">
                {state.error}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }
  
  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-900 via-purple-900 to-indigo-900 p-4">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-white mb-2">🎤 Voice AI Assistant</h1>
          <p className="text-white/70">Speak naturally - I'll listen, think, and respond</p>
        </div>
        
        {/* Main Interface */}
        <div className="bg-white/10 backdrop-blur-lg rounded-3xl p-8 shadow-2xl border border-white/20 mb-6">
          {/* Status Indicators */}
          <div className="flex justify-center space-x-4 mb-8">
            <div className={`flex items-center space-x-2 px-4 py-2 rounded-full ${
              state.isRecording ? 'bg-red-500/20 text-red-200' : 'bg-gray-500/20 text-gray-300'
            }`}>
              <div className={`w-2 h-2 rounded-full ${state.isRecording ? 'bg-red-400 animate-pulse' : 'bg-gray-400'}`} />
              <span className="text-sm font-medium">
                {state.isRecording ? 'Recording' : 'Ready'}
              </span>
            </div>
            
            <div className={`flex items-center space-x-2 px-4 py-2 rounded-full ${
              state.isProcessing ? 'bg-yellow-500/20 text-yellow-200' : 'bg-gray-500/20 text-gray-300'
            }`}>
              <div className={`w-2 h-2 rounded-full ${state.isProcessing ? 'bg-yellow-400 animate-pulse' : 'bg-gray-400'}`} />
              <span className="text-sm font-medium">
                {state.isProcessing ? 'Processing' : 'Standby'}
              </span>
            </div>
            
            <div className={`flex items-center space-x-2 px-4 py-2 rounded-full ${
              state.isPlaying ? 'bg-green-500/20 text-green-200' : 'bg-gray-500/20 text-gray-300'
            }`}>
              <div className={`w-2 h-2 rounded-full ${state.isPlaying ? 'bg-green-400 animate-pulse' : 'bg-gray-400'}`} />
              <span className="text-sm font-medium">
                {state.isPlaying ? 'Speaking' : 'Silent'}
              </span>
            </div>
          </div>
          
          {/* Record Button */}
          <div className="text-center mb-8">
            <button
              onClick={toggleRecording}
              disabled={state.isProcessing || state.isPlaying}
              className={`w-32 h-32 rounded-full text-white font-bold text-lg transition-all duration-300 transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed ${
                state.isRecording
                  ? 'bg-gradient-to-br from-red-500 to-red-600 shadow-red-500/50 animate-pulse'
                  : 'bg-gradient-to-br from-blue-500 to-purple-600 shadow-blue-500/50 hover:shadow-blue-500/70'
              } shadow-2xl`}
            >
              {state.isRecording ? (
                <div className="flex flex-col items-center">
                  <div className="w-8 h-8 bg-white rounded mb-2"></div>
                  <span className="text-sm">Stop</span>
                </div>
              ) : (
                <div className="flex flex-col items-center">
                  <div className="w-8 h-8 bg-white rounded-full mb-2"></div>
                  <span className="text-sm">Speak</span>
                </div>
              )}
            </button>
          </div>
          
          {/* Transcript Display */}
          <div className="space-y-4">
            {state.currentTranscript && (
              <div className="bg-blue-500/20 border border-blue-400/30 rounded-xl p-4">
                <div className="text-blue-200 text-sm font-medium mb-2">You said:</div>
                <div className="text-white text-lg">{state.currentTranscript}</div>
              </div>
            )}
            
            {state.lastResponse && (
              <div className="bg-purple-500/20 border border-purple-400/30 rounded-xl p-4">
                <div className="text-purple-200 text-sm font-medium mb-2">AI Response:</div>
                <div className="text-white text-lg">{state.lastResponse}</div>
              </div>
            )}
          </div>
          
          {/* Error Display */}
          {state.error && (
            <div className="mt-6 p-4 bg-red-500/20 border border-red-400/30 rounded-xl text-red-200">
              <div className="font-medium mb-1">Error:</div>
              <div className="text-sm">{state.error}</div>
              <button
                onClick={() => setState(prev => ({ ...prev, error: null }))}
                className="mt-2 text-xs text-red-300 hover:text-red-100 underline"
              >
                Dismiss
              </button>
            </div>
          )}
        </div>
        
        {/* Performance Metrics */}
        {state.metrics && (
          <div className="bg-white/10 backdrop-blur-lg rounded-3xl p-6 shadow-2xl border border-white/20">
            <h3 className="text-white font-semibold mb-4">⚡ Performance Metrics</h3>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-300">{state.metrics.sttTime.toFixed(0)}ms</div>
                <div className="text-white/60 text-xs">Speech to Text</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-purple-300">{state.metrics.apiTime.toFixed(0)}ms</div>
                <div className="text-white/60 text-xs">AI Processing</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-green-300">{state.metrics.ttsTime.toFixed(0)}ms</div>
                <div className="text-white/60 text-xs">Text to Speech</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-yellow-300">{state.metrics.totalTime.toFixed(0)}ms</div>
                <div className="text-white/60 text-xs">Total Time</div>
              </div>
              <div className="text-center">
                <div className={`text-2xl font-bold ${
                  state.metrics.totalTime < 1200 ? 'text-green-300' : 
                  state.metrics.totalTime < 2000 ? 'text-yellow-300' : 'text-red-300'
                }`}>
                  {state.metrics.totalTime < 1200 ? '🚀' : state.metrics.totalTime < 2000 ? '⚡' : '🐌'}
                </div>
                <div className="text-white/60 text-xs">Performance</div>
              </div>
            </div>
          </div>
        )}
        
        {/* Instructions */}
        <div className="mt-6 bg-white/5 backdrop-blur-lg rounded-2xl p-6 border border-white/10">
          <h3 className="text-white/80 font-medium mb-3">💡 How to use:</h3>
          <ul className="text-white/60 text-sm space-y-2">
            <li>• Click the microphone button and speak your question</li>
            <li>• The assistant will automatically stop recording after you finish speaking</li>
            <li>• Your speech is processed locally using Whisper WASM</li>
            <li>• AI responses are generated via OpenAI API</li>
            <li>• Speech synthesis happens locally for offline playback</li>
            <li>• Target response time: under 1.2 seconds on good networks</li>
          </ul>
        </div>
      </div>
    </div>
  );
};

export default VoiceAssistant;