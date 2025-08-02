export class AudioProcessor {
  private audioContext: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private audioWorkletNode: AudioWorkletNode | null = null;
  
  async initialize(): Promise<void> {
    this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({
      sampleRate: 16000 // Whisper prefers 16kHz
    });
    
    if (this.audioContext.state === 'suspended') {
      await this.audioContext.resume();
    }
  }
  
  async startRecording(onAudioChunk: (chunk: Float32Array) => void): Promise<void> {
    if (!this.audioContext) {
      throw new Error('AudioContext not initialized');
    }
    
    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: 16000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
      
      const source = this.audioContext.createMediaStreamSource(this.mediaStream);
      const processor = this.audioContext.createScriptProcessor(4096, 1, 1);
      
      processor.onaudioprocess = (event) => {
        const inputBuffer = event.inputBuffer;
        const inputData = inputBuffer.getChannelData(0);
        const audioChunk = new Float32Array(inputData);
        onAudioChunk(audioChunk);
      };
      
      source.connect(processor);
      processor.connect(this.audioContext.destination);
      
    } catch (error) {
      throw new Error(`Failed to start recording: ${error}`);
    }
  }
  
  stopRecording(): void {
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach(track => track.stop());
      this.mediaStream = null;
    }
  }
  
  async playAudio(audioData: Float32Array, sampleRate: number): Promise<void> {
    if (!this.audioContext) {
      throw new Error('AudioContext not initialized');
    }
    
    const audioBuffer = this.audioContext.createBuffer(1, audioData.length, sampleRate);
    audioBuffer.copyToChannel(audioData, 0);
    
    const source = this.audioContext.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(this.audioContext.destination);
    
    return new Promise((resolve) => {
      source.onended = () => resolve();
      source.start();
    });
  }
  
  cleanup(): void {
    this.stopRecording();
    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }
  }
}

export class VoiceActivityDetector {
  private threshold = 0.01;
  private silenceTime = 0;
  private maxSilence = 1500; // 1.5 seconds
  
  detectSpeech(audioData: Float32Array): { isSpeaking: boolean; shouldStop: boolean } {
    const rms = Math.sqrt(audioData.reduce((sum, sample) => sum + sample * sample, 0) / audioData.length);
    
    if (rms > this.threshold) {
      this.silenceTime = 0;
      return { isSpeaking: true, shouldStop: false };
    } else {
      this.silenceTime += (audioData.length / 16000) * 1000; // Convert to ms
      return { 
        isSpeaking: false, 
        shouldStop: this.silenceTime > this.maxSilence 
      };
    }
  }
  
  reset(): void {
    this.silenceTime = 0;
  }
}