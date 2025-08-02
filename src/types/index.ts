export interface TranscriptionResult {
  text: string;
  confidence: number;
  isPartial?: boolean;
  processingTime?: number;
}

export interface SynthesisResult {
  audioData: Float32Array;
  sampleRate: number;
  duration: number;
  format: string;
  processingTime?: number;
}

export interface PerformanceMetrics {
  sttTime: number;
  apiTime: number;
  ttsTime: number;
  playbackStartTime: number;
  totalTime: number;
}

export interface VoiceAssistantState {
  isRecording: boolean;
  isProcessing: boolean;
  isPlaying: boolean;
  currentTranscript: string;
  lastResponse: string;
  metrics: PerformanceMetrics | null;
  error: string | null;
}

export interface WorkerMessage {
  type: string;
  id?: string;
  data?: any;
  result?: any;
  error?: string;
  success?: boolean;
}

export interface AudioChunk {
  audioData: Float32Array;
  timestamp: number;
}