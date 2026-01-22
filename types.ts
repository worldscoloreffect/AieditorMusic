export interface LyricLine {
  timestamp: number;
  endTimestamp?: number; // Optional: when the line should stop displaying
  text: string;
}

export interface AnalysisResult {
  lyrics: LyricLine[];
  mood: string;
  title?: string;
}

export enum AppState {
  IDLE = 'IDLE',
  ANALYZING = 'ANALYZING',
  READY = 'READY',
  ERROR = 'ERROR'
}

export interface TransformState {
  x: number;
  y: number;
  scale: number;
  rotation: number; // in degrees
}

export interface BackgroundImage {
  id: string;
  file: File;
  url: string;
  duration: number; // seconds
  transform: TransformState;
}

export type AspectRatio = '16:9' | '9:16' | '1:1';

export type LyricEffect = 'NONE' | 'BOUNCE' | 'NEON' | 'TYPEWRITER' | 'KINETIC' | 'RAINBOW';

export interface LyricStyle {
  color: string;
  effect: LyricEffect;
  transform: TransformState;
}

export type WaveformType = 'NONE' | 'BARS' | 'CIRCLE' | 'SHOCKWAVE' | 'LINE';

export interface WaveformStyle {
  type: WaveformType;
  color: string;
  transform: TransformState;
}
