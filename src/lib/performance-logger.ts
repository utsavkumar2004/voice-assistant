import type { PerformanceMetrics } from '../types';

export class PerformanceLogger {
  private metrics: Partial<PerformanceMetrics> = {};
  private startTime: number = 0;
  
  startSession(): void {
    this.startTime = performance.now();
    this.metrics = {};
  }
  
  logSTT(duration: number): void {
    this.metrics.sttTime = duration;
    console.log(`🎤 STT: ${duration.toFixed(1)}ms`);
  }
  
  logAPI(duration: number): void {
    this.metrics.apiTime = duration;
    console.log(`🤖 API: ${duration.toFixed(1)}ms`);
  }
  
  logTTS(duration: number): void {
    this.metrics.ttsTime = duration;
    console.log(`🔊 TTS: ${duration.toFixed(1)}ms`);
  }
  
  logPlaybackStart(): void {
    this.metrics.playbackStartTime = performance.now() - this.startTime;
    this.metrics.totalTime = this.metrics.playbackStartTime;
    
    console.log(`⏱️ Total Response Time: ${this.metrics.totalTime.toFixed(1)}ms`);
    console.log('📊 Breakdown:', {
      STT: `${this.metrics.sttTime?.toFixed(1)}ms`,
      API: `${this.metrics.apiTime?.toFixed(1)}ms`, 
      TTS: `${this.metrics.ttsTime?.toFixed(1)}ms`,
      Total: `${this.metrics.totalTime.toFixed(1)}ms`
    });
  }
  
  getMetrics(): PerformanceMetrics | null {
    if (!this.metrics.totalTime) return null;
    
    return {
      sttTime: this.metrics.sttTime || 0,
      apiTime: this.metrics.apiTime || 0,
      ttsTime: this.metrics.ttsTime || 0,
      playbackStartTime: this.metrics.playbackStartTime || 0,
      totalTime: this.metrics.totalTime || 0
    };
  }
}