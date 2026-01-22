import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { AnalysisResult, LyricLine, BackgroundImage, AspectRatio, LyricStyle, LyricEffect, WaveformStyle } from '../types';
import { Play, Pause, Video, Music2, Plus, Trash2, Layout, Image as ImageIcon, Type, RotateCcw, Monitor, Smartphone, Square as SquareIcon, Move, ZoomIn, Wand2, Sparkles, Activity, Keyboard, List, Clock, Palette, AudioLines, Waves } from 'lucide-react';

interface VisualizerProps {
  audioFile: File | null;
  analysisData: AnalysisResult;
  onReset: () => void;
}

const COLORS = [
  '#FFFFFF', // White
  '#FCD34D', // Amber (Gold)
  '#4ADE80', // Green (Neon)
  '#2DD4BF', // Teal
  '#38BDF8', // Sky Blue
  '#818CF8', // Indigo
  '#C084FC', // Purple
  '#F472B6', // Pink
  '#FB7185', // Rose
  '#000000', // Black
];

const Visualizer: React.FC<VisualizerProps> = ({ audioFile, analysisData, onReset }) => {
  const audioRef = useRef<HTMLAudioElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  
  // -- State: Audio & Playback --
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isRecording, setIsRecording] = useState(false);

  // -- State: Configuration --
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [localLyrics, setLocalLyrics] = useState<LyricLine[]>(analysisData.lyrics);
  const [backgroundImages, setBackgroundImages] = useState<BackgroundImage[]>([]);
  
  // -- State: Styling & Transforms --
  const [lyricStyle, setLyricStyle] = useState<LyricStyle>({
    color: '#FFFFFF',
    effect: 'NONE',
    transform: { x: 0, y: 0, scale: 1, rotation: 0 }
  });

  const [waveformStyle, setWaveformStyle] = useState<WaveformStyle>({
    type: 'NONE',
    color: '#4f46e5',
    transform: { x: 0, y: 0, scale: 1, rotation: 0 }
  });

  // -- State: Interaction --
  const [activeTab, setActiveTab] = useState<'layout' | 'bg' | 'style' | 'waves' | 'lyrics'>('layout');
  const [selectedElement, setSelectedElement] = useState<'lyric' | 'waveform' | string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editText, setEditText] = useState("");

  // -- Refs --
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const animationFrameRef = useRef<number>(0);
  
  // Audio Graph Refs
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioSourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const destNodeRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const dataArrayRef = useRef<Uint8Array | null>(null);

  // -- Constants --
  const canvasSize = useMemo(() => {
    if (aspectRatio === '16:9') return { width: 1920, height: 1080 };
    if (aspectRatio === '9:16') return { width: 1080, height: 1920 };
    return { width: 1080, height: 1080 }; // 1:1
  }, [aspectRatio]);

  // Center Point
  const center = { x: canvasSize.width / 2, y: canvasSize.height / 2 };

  // Initialize: Set Effect based on Mood and Reset Transforms
  useEffect(() => {
    setLyricStyle(prev => ({
      ...prev,
      transform: { ...prev.transform, x: canvasSize.width / 2, y: canvasSize.height / 2 }
    }));
    setWaveformStyle(prev => ({
      ...prev,
      transform: { ...prev.transform, x: canvasSize.width / 2, y: canvasSize.height / 2 }
    }));
  }, [canvasSize]);

  // Analyze mood and set default effect on mount
  useEffect(() => {
    if (analysisData.mood) {
      const mood = analysisData.mood.toLowerCase();
      let suggestedEffect: LyricEffect = 'NONE';
      let suggestedWave: WaveformStyle['type'] = 'BARS';

      if (mood.includes('happy') || mood.includes('upbeat') || mood.includes('fun')) {
        suggestedEffect = 'BOUNCE';
        suggestedWave = 'CIRCLE';
      } else if (mood.includes('sad') || mood.includes('chill') || mood.includes('dream')) {
        suggestedEffect = 'NEON';
        suggestedWave = 'LINE';
      } else if (mood.includes('rap') || mood.includes('fast') || mood.includes('energetic')) {
        suggestedEffect = 'TYPEWRITER';
        suggestedWave = 'BARS';
      } else if (mood.includes('rock') || mood.includes('intense') || mood.includes('power')) {
        suggestedEffect = 'KINETIC';
        suggestedWave = 'SHOCKWAVE';
      }

      setLyricStyle(prev => ({ ...prev, effect: suggestedEffect }));
      setWaveformStyle(prev => ({ ...prev, type: 'NONE' })); // Default off, let user enable
    }
  }, [analysisData.mood]);

  // Load Audio
  useEffect(() => {
    if (audioFile && audioRef.current) {
      const url = URL.createObjectURL(audioFile);
      audioRef.current.src = url;
      audioRef.current.load();
      return () => URL.revokeObjectURL(url);
    }
  }, [audioFile]);

  // Initialize Audio Context
  const setupAudioContext = () => {
    if (!audioContextRef.current && audioRef.current) {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      audioContextRef.current = new AudioContextClass();
      analyserRef.current = audioContextRef.current.createAnalyser();
      analyserRef.current.fftSize = 256;
      
      const bufferLength = analyserRef.current.frequencyBinCount;
      dataArrayRef.current = new Uint8Array(bufferLength);

      audioSourceNodeRef.current = audioContextRef.current.createMediaElementSource(audioRef.current);
      audioSourceNodeRef.current.connect(analyserRef.current);
      analyserRef.current.connect(audioContextRef.current.destination);
    }
    if (audioContextRef.current?.state === 'suspended') {
      audioContextRef.current.resume();
    }
  };

  // --- Helpers ---
  const getActiveLyricIndex = useCallback((time: number) => {
    return localLyrics.findLastIndex(l => l.timestamp <= time);
  }, [localLyrics]);

  // Auto-scroll logic for lyrics tab
  useEffect(() => {
      if (activeTab === 'lyrics' && isPlaying) {
          const idx = getActiveLyricIndex(currentTime);
          if (idx !== -1 && scrollContainerRef.current) {
             const row = scrollContainerRef.current.children[idx] as HTMLElement;
             if (row) {
                 row.scrollIntoView({ behavior: 'smooth', block: 'center' });
             }
          }
      }
  }, [currentTime, activeTab, isPlaying, getActiveLyricIndex]);

  const getCurrentImage = useCallback((time: number) => {
    if (backgroundImages.length === 0) return null;
    const totalDuration = backgroundImages.reduce((acc, img) => acc + img.duration, 0);
    if (totalDuration === 0) return backgroundImages[0];
    let timeInCycle = time % totalDuration;
    for (const img of backgroundImages) {
      if (timeInCycle < img.duration) return img;
      timeInCycle -= img.duration;
    }
    return backgroundImages[0];
  }, [backgroundImages]);

  // Helper to measure text lines
  const getWrappedLines = (ctx: CanvasRenderingContext2D, text: string, maxWidth: number) => {
    const words = text.split(' ');
    let line = '';
    const lines = [];
    for (let n = 0; n < words.length; n++) {
        const testLine = line + words[n] + ' ';
        const metrics = ctx.measureText(testLine);
        if (metrics.width > maxWidth && n > 0) {
            lines.push(line);
            line = words[n] + ' ';
        } else {
            line = testLine;
        }
    }
    lines.push(line);
    return lines;
  };

  // --- Rendering ---
  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    // Retrieve Audio Data
    if (analyserRef.current && dataArrayRef.current) {
      analyserRef.current.getByteFrequencyData(dataArrayRef.current);
    }

    // Clear
    ctx.clearRect(0, 0, canvasSize.width, canvasSize.height);

    // 1. Draw Background
    const currentImgData = getCurrentImage(currentTime);
    if (currentImgData) {
        const img = new Image();
        img.src = currentImgData.url;
        ctx.save();
        const tx = currentImgData.transform.x || canvasSize.width / 2;
        const ty = currentImgData.transform.y || canvasSize.height / 2;
        ctx.translate(tx, ty);
        ctx.rotate((currentImgData.transform.rotation * Math.PI) / 180);
        ctx.scale(currentImgData.transform.scale, currentImgData.transform.scale);
        if (img.width > 0) ctx.drawImage(img, -img.width / 2, -img.height / 2);
        ctx.restore();

        if (selectedElement === currentImgData.id) {
            ctx.save();
            ctx.translate(tx, ty);
            ctx.rotate((currentImgData.transform.rotation * Math.PI) / 180);
            ctx.scale(currentImgData.transform.scale, currentImgData.transform.scale);
            ctx.strokeStyle = '#4f46e5';
            ctx.lineWidth = 10;
            ctx.strokeRect(-img.width / 2, -img.height / 2, img.width, img.height);
            ctx.restore();
        }
    } else {
        const gradient = ctx.createLinearGradient(0, 0, canvasSize.width, canvasSize.height);
        gradient.addColorStop(0, '#1e1b4b'); 
        gradient.addColorStop(1, '#000000');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, canvasSize.width, canvasSize.height);
    }

    // 2. Draw Waveform (Behind lyrics usually)
    if (waveformStyle.type !== 'NONE' && dataArrayRef.current) {
      ctx.save();
      const wx = waveformStyle.transform.x;
      const wy = waveformStyle.transform.y;
      ctx.translate(wx, wy);
      ctx.scale(waveformStyle.transform.scale, waveformStyle.transform.scale);
      ctx.rotate((waveformStyle.transform.rotation * Math.PI) / 180);
      
      ctx.fillStyle = waveformStyle.color;
      ctx.strokeStyle = waveformStyle.color;
      
      const bufferLength = dataArrayRef.current.length;
      const data = dataArrayRef.current;
      
      // Hit Area Box for visual debugging selection
      if (selectedElement === 'waveform') {
          ctx.save();
          ctx.strokeStyle = '#4f46e5';
          ctx.lineWidth = 2 / waveformStyle.transform.scale;
          ctx.setLineDash([10, 5]);
          ctx.strokeRect(-200, -100, 400, 200); // Approximate bounding box
          ctx.restore();
      }

      if (waveformStyle.type === 'BARS') {
        const barWidth = 12;
        const gap = 4;
        const totalWidth = (bufferLength / 2) * (barWidth + gap);
        // Center the bars
        ctx.translate(-totalWidth / 2, 0);

        for (let i = 0; i < bufferLength / 2; i++) {
          const barHeight = Math.max(4, data[i] * 1.5);
          // Draw symmetric bars
          ctx.fillRect(i * (barWidth + gap), -barHeight / 2, barWidth, barHeight);
        }
      } 
      else if (waveformStyle.type === 'CIRCLE') {
        const radius = 150;
        const bars = 64; // Limit bars for circle
        const step = (Math.PI * 2) / bars;

        for (let i = 0; i < bars; i++) {
           // Map limited bars to full frequency spectrum roughly
           const dataIndex = Math.floor((i / bars) * (bufferLength / 2));
           const val = data[dataIndex];
           const barHeight = Math.max(0, val * 0.8);
           
           ctx.save();
           ctx.rotate(i * step);
           ctx.translate(0, radius);
           ctx.fillRect(-4, 0, 8, barHeight);
           ctx.restore();
        }
      }
      else if (waveformStyle.type === 'SHOCKWAVE') {
         // Use average of low freqs for bass kick
         let sum = 0;
         for (let i = 0; i < 20; i++) sum += data[i];
         const avg = sum / 20;
         
         const baseRadius = 100;
         const pulse = avg * 1.5;
         
         ctx.beginPath();
         ctx.arc(0, 0, baseRadius + pulse, 0, Math.PI * 2);
         ctx.lineWidth = 5;
         ctx.stroke();

         ctx.beginPath();
         ctx.arc(0, 0, baseRadius + pulse * 0.6, 0, Math.PI * 2);
         ctx.lineWidth = 2;
         ctx.globalAlpha = 0.5;
         ctx.stroke();
         ctx.globalAlpha = 1.0;
      }
      else if (waveformStyle.type === 'LINE') {
         const width = 800;
         ctx.beginPath();
         ctx.moveTo(-width/2, 0);
         const sliceWidth = width / (bufferLength/2);
         let x = -width/2;
         for (let i = 0; i < bufferLength/2; i++) {
             const v = data[i] / 128.0; 
             const y = (v * 100) - 50; // Center around 0
             // Mirror effect for line
             if (i === 0) ctx.moveTo(x, y);
             else ctx.lineTo(x, y);
             x += sliceWidth;
         }
         ctx.lineWidth = 4;
         ctx.stroke();
         
         // Mirror reflection
         ctx.save();
         ctx.scale(1, -1);
         ctx.globalAlpha = 0.3;
         ctx.stroke();
         ctx.restore();
      }

      ctx.restore();
    }

    // 3. Draw Lyrics with Effects
    const activeIndex = getActiveLyricIndex(currentTime);
    if (activeIndex !== -1) {
        const activeLine = localLyrics[activeIndex];
        
        // Determine the effective end time for this line
        // If explicit endTimestamp exists, use it.
        // Otherwise, default to the start of the next line, or 5 seconds if last line.
        const defaultEndTime = localLyrics[activeIndex + 1]?.timestamp || (duration > 0 ? duration : activeLine.timestamp + 5);
        const actualEndTime = activeLine.endTimestamp ?? defaultEndTime;

        // If current time is past the end time, stop rendering the text
        if (currentTime <= actualEndTime) {
            const lineDuration = actualEndTime - activeLine.timestamp;
            const lineElapsed = currentTime - activeLine.timestamp;
            const lineProgress = Math.min(1, Math.max(0, lineElapsed / lineDuration));

            ctx.save();
            ctx.translate(lyricStyle.transform.x, lyricStyle.transform.y);
            ctx.rotate((lyricStyle.transform.rotation * Math.PI) / 180);
            ctx.scale(lyricStyle.transform.scale, lyricStyle.transform.scale);

            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = 'bold 80px Inter';
            
            const maxWidth = canvasSize.width * 0.8;
            const lines = getWrappedLines(ctx, activeLine.text, maxWidth);
            const lineHeight = 100;
            const totalHeight = lines.length * lineHeight;

            // --- EFFECT LOGIC ---
            
            // Setup base styles
            ctx.fillStyle = lyricStyle.color;
            ctx.shadowBlur = 0;

            lines.forEach((lineText, lineIdx) => {
                const yOffset = (lineIdx - (lines.length - 1) / 2) * lineHeight;

                // KINETIC: Shake/Move entrance
                if (lyricStyle.effect === 'KINETIC') {
                    const shakeIntensity = Math.max(0, 1 - lineProgress * 3) * 20; // High shake at start
                    const offsetX = (Math.random() - 0.5) * shakeIntensity;
                    const offsetY = (Math.random() - 0.5) * shakeIntensity;
                    
                    // Entrance Slide
                    const slideIn = Math.max(0, 1 - lineProgress * 5) * 200; // Slide from bottom
                    
                    ctx.save();
                    ctx.translate(offsetX, offsetY + slideIn);
                    
                    // Color glitch
                    if (Math.random() > 0.95) ctx.fillStyle = '#ff00ff';
                    else ctx.fillStyle = lyricStyle.color;

                    ctx.fillText(lineText, 0, yOffset);
                    ctx.strokeStyle = 'white';
                    ctx.lineWidth = 1;
                    ctx.strokeText(lineText, 0, yOffset);
                    ctx.restore();
                }
                
                // NEON: Glow Intensity
                else if (lyricStyle.effect === 'NEON') {
                    // Pulse glow
                    const pulse = (Math.sin(currentTime * 4) + 1) / 2; // 0 to 1
                    ctx.shadowColor = lyricStyle.color;
                    ctx.shadowBlur = 20 + (pulse * 30);
                    ctx.fillStyle = '#ffffff'; // Core is white
                    ctx.fillText(lineText, 0, yOffset);
                    // Double draw for intensity
                    ctx.globalAlpha = 0.5;
                    ctx.fillText(lineText, 0, yOffset);
                    ctx.globalAlpha = 1.0;
                }

                // BOUNCE: Word by Word pop
                else if (lyricStyle.effect === 'BOUNCE') {
                    const words = lineText.split(' ');
                    // Estimate word timing by distributing evenly across line duration
                    const wordsInPreviousLines = lines.slice(0, lineIdx).reduce((acc, l) => acc + l.split(' ').length, 0);
                    const totalWordsInActiveLyric = activeLine.text.split(' ').length;
                    
                    // Calculate which word index (globally in the phrase) is active
                    const activeWordIndex = Math.floor(lineProgress * totalWordsInActiveLyric);
                    
                    let currentLineX = -ctx.measureText(lineText).width / 2;
                    
                    words.forEach((word, wordIdxInLine) => {
                        const globalWordIdx = wordsInPreviousLines + wordIdxInLine;
                        const isWordActive = globalWordIdx === activeWordIndex;
                        
                        ctx.save();
                        const wordWidth = ctx.measureText(word + ' ').width;
                        
                        // Positioning
                        ctx.translate(currentLineX + wordWidth/2, yOffset);
                        
                        if (isWordActive) {
                            const popScale = 1.3;
                            ctx.scale(popScale, popScale);
                            ctx.fillStyle = lyricStyle.color; // Highlight color
                        } else {
                            ctx.fillStyle = 'rgba(255,255,255,0.7)'; // Dim others
                        }

                        ctx.fillText(word, 0, 0);
                        ctx.restore();
                        currentLineX += wordWidth;
                    });
                }

                // TYPEWRITER: Character by Character
                else if (lyricStyle.effect === 'TYPEWRITER') {
                    const totalChars = activeLine.text.length;
                    const visibleChars = Math.floor(lineProgress * totalChars);
                    
                    const charsInPrevLines = lines.slice(0, lineIdx).join(' ').length;
                    const charsInThisLine = lineText.length;
                    
                    const startShow = Math.max(0, visibleChars - charsInPrevLines);
                    const charCountToShow = Math.min(charsInThisLine, startShow);
                    
                    if (charCountToShow > 0) {
                        const subString = lineText.substring(0, charCountToShow);
                        ctx.fillText(subString, 0, yOffset);
                        
                        // Cursor effect
                        if (charCountToShow < charsInThisLine && (currentTime * 10) % 2 > 1) {
                            const width = ctx.measureText(subString).width;
                            ctx.fillRect(width/2 + 5, yOffset - 40, 5, 80);
                        }
                    }
                }

                // RAINBOW: Moving Hue Gradient
                else if (lyricStyle.effect === 'RAINBOW') {
                    // Create a horizontal gradient that spans the text area
                    const gradient = ctx.createLinearGradient(-300, 0, 300, 0);
                    
                    // Speed factor
                    const timeHue = (currentTime * 100) % 360; 

                    // Create cycling color stops
                    for (let i = 0; i <= 1; i += 0.2) {
                    const hue = (timeHue + (i * 360)) % 360;
                    gradient.addColorStop(i, `hsl(${hue}, 100%, 50%)`);
                    }

                    ctx.fillStyle = gradient;
                    
                    // Add a glow for extra "rainbow neon" feel
                    ctx.shadowColor = `hsl(${timeHue}, 100%, 50%)`;
                    ctx.shadowBlur = 10;
                    
                    ctx.fillText(lineText, 0, yOffset);
                    
                    // Add white outline to make it readable against any background
                    ctx.strokeStyle = 'white';
                    ctx.lineWidth = 2;
                    ctx.strokeText(lineText, 0, yOffset);
                }

                // NONE / Default
                else {
                    ctx.shadowColor = 'rgba(0,0,0,0.8)';
                    ctx.shadowBlur = 10;
                    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
                    ctx.lineWidth = 4;
                    ctx.strokeText(lineText, 0, yOffset);
                    ctx.fillText(lineText, 0, yOffset);
                }
            });

            // Hit Area Lyric
            if (selectedElement === 'lyric') {
                ctx.strokeStyle = '#4f46e5'; 
                ctx.lineWidth = 4;
                ctx.setLineDash([10, 10]);
                ctx.strokeRect(-maxWidth/2 - 20, -totalHeight/2 - 20, maxWidth + 40, totalHeight + 40);
            }
            
            ctx.restore();
        }
    }

    // 4. Progress Overlay
    const progress = duration > 0 ? currentTime / duration : 0;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.fillRect(0, canvasSize.height - 20, canvasSize.width, 20);
    ctx.fillStyle = '#4f46e5';
    ctx.fillRect(0, canvasSize.height - 20, canvasSize.width * progress, 20);

  }, [canvasSize, currentTime, backgroundImages, localLyrics, lyricStyle, waveformStyle, selectedElement, duration, getActiveLyricIndex, getCurrentImage]);

  // --- Animation Loop ---
  useEffect(() => {
    const loop = () => {
      if (audioRef.current && !audioRef.current.paused) {
         setCurrentTime(audioRef.current.currentTime);
      }
      renderCanvas();
      animationFrameRef.current = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(animationFrameRef.current);
  }, [renderCanvas]);

  // --- Handlers ---
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
        const files = Array.from(e.target.files) as File[];
        const newImages: BackgroundImage[] = files.map(file => ({
            id: Math.random().toString(36).substr(2, 9),
            file,
            url: URL.createObjectURL(file),
            duration: 5,
            transform: { x: canvasSize.width / 2, y: canvasSize.height / 2, scale: 1, rotation: 0 }
        }));
        setBackgroundImages(prev => [...prev, ...newImages]);
    }
  };

  const removeImage = (id: string) => {
      setBackgroundImages(prev => prev.filter(img => img.id !== id));
      if (selectedElement === id) setSelectedElement(null);
  };

  const updateImageDuration = (id: string, duration: number) => {
      setBackgroundImages(prev => prev.map(img => img.id === id ? { ...img, duration } : img));
  };

  const getCanvasCoords = (e: React.MouseEvent) => {
    if (!canvasRef.current) return { x: 0, y: 0 };
    const rect = canvasRef.current.getBoundingClientRect();
    const scaleX = canvasSize.width / rect.width;
    const scaleY = canvasSize.height / rect.height;
    return {
        x: (e.clientX - rect.left) * scaleX,
        y: (e.clientY - rect.top) * scaleY
    };
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    const { x, y } = getCanvasCoords(e);
    setDragStart({ x, y });
    setIsDragging(true);

    const distToLyric = Math.hypot(x - lyricStyle.transform.x, y - lyricStyle.transform.y);
    if (distToLyric < 200) {
        setSelectedElement('lyric');
        setActiveTab('style'); 
        return;
    }

    if (waveformStyle.type !== 'NONE') {
        const distToWave = Math.hypot(x - waveformStyle.transform.x, y - waveformStyle.transform.y);
        // Approx hit radius
        if (distToWave < 200 * waveformStyle.transform.scale) {
             setSelectedElement('waveform');
             setActiveTab('waves');
             return;
        }
    }

    const currentImg = getCurrentImage(currentTime);
    if (currentImg) {
        const tx = currentImg.transform.x;
        const ty = currentImg.transform.y;
        const distToImg = Math.hypot(x - tx, y - ty);
        if (distToImg < 300) {
            setSelectedElement(currentImg.id);
            setActiveTab('bg');
            return;
        }
    }
    setSelectedElement(null);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || !selectedElement) return;
    const { x, y } = getCanvasCoords(e);
    const dx = x - dragStart.x;
    const dy = y - dragStart.y;

    if (selectedElement === 'lyric') {
        setLyricStyle(prev => ({
            ...prev,
            transform: { ...prev.transform, x: prev.transform.x + dx, y: prev.transform.y + dy }
        }));
    } else if (selectedElement === 'waveform') {
        setWaveformStyle(prev => ({
            ...prev,
            transform: { ...prev.transform, x: prev.transform.x + dx, y: prev.transform.y + dy }
        }));
    } else {
        setBackgroundImages(prev => prev.map(img => {
            if (img.id === selectedElement) {
                return {
                    ...img,
                    transform: { ...img.transform, x: img.transform.x + dx, y: img.transform.y + dy }
                };
            }
            return img;
        }));
    }
    setDragStart({ x, y });
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (!selectedElement) return;
    const delta = e.deltaY > 0 ? 0.95 : 1.05;

    if (e.shiftKey) {
        const rotationDelta = e.deltaY > 0 ? 5 : -5;
        if (selectedElement === 'lyric') {
             setLyricStyle(prev => ({ ...prev, transform: { ...prev.transform, rotation: prev.transform.rotation + rotationDelta }}));
        } else if (selectedElement === 'waveform') {
             setWaveformStyle(prev => ({ ...prev, transform: { ...prev.transform, rotation: prev.transform.rotation + rotationDelta }}));
        } else {
             setBackgroundImages(prev => prev.map(img => img.id === selectedElement ? { ...img, transform: { ...img.transform, rotation: img.transform.rotation + rotationDelta } } : img));
        }
    } else {
        if (selectedElement === 'lyric') {
            setLyricStyle(prev => ({ ...prev, transform: { ...prev.transform, scale: prev.transform.scale * delta }}));
        } else if (selectedElement === 'waveform') {
            setWaveformStyle(prev => ({ ...prev, transform: { ...prev.transform, scale: prev.transform.scale * delta }}));
        } else {
            setBackgroundImages(prev => prev.map(img => img.id === selectedElement ? { ...img, transform: { ...img.transform, scale: img.transform.scale * delta } } : img));
        }
    }
  };

  const handleMouseUp = () => setIsDragging(false);

  // Update a lyric line from list
  const handleLyricUpdate = (index: number, field: 'timestamp' | 'text' | 'endTimestamp', value: string | number) => {
      setLocalLyrics(prev => {
          const updated = [...prev];
          updated[index] = { ...updated[index], [field]: value };
          return updated;
      });
  };

  // NEW: Handle Enter key to split lyric line
  const handleLyricKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, index: number) => {
      if (e.key === 'Enter') {
          e.preventDefault();
          const target = e.target as HTMLInputElement;
          const cursorPosition = target.selectionStart || 0;
          const currentText = localLyrics[index].text;
          
          const firstPart = currentText.slice(0, cursorPosition).trim();
          const secondPart = currentText.slice(cursorPosition).trim();

          const currentLine = localLyrics[index];
          const start = currentLine.timestamp;
          // Calculate a smart midpoint
          // If explicit endTimestamp exists, split that range
          // If not, assume it ends at next line start
          // If no next line, add 4 seconds default
          const nextLine = localLyrics[index + 1];
          const explicitEnd = currentLine.endTimestamp;
          
          // Logic: 
          // 1. Determine effective end of current line block
          const effectiveEnd = explicitEnd ?? (nextLine ? nextLine.timestamp : start + 4);
          const duration = effectiveEnd - start;
          
          // 2. Split point (halfway)
          const splitPoint = parseFloat((start + duration / 2).toFixed(2));

          setLocalLyrics(prev => {
              const newLyrics = [...prev];
              
              // Update current line to have first part text and end at split point
              newLyrics[index] = {
                  ...newLyrics[index],
                  text: firstPart,
                  endTimestamp: splitPoint
              };

              // Insert new line with second part text, starting at split point, ending at effective end
              newLyrics.splice(index + 1, 0, {
                  timestamp: splitPoint,
                  endTimestamp: effectiveEnd,
                  text: secondPart
              });

              return newLyrics;
          });
      }
  };

  const sortLyrics = () => {
      setLocalLyrics(prev => [...prev].sort((a, b) => a.timestamp - b.timestamp));
  };

  const handleRecordToggle = () => {
    if (isRecording) {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
        }
    } else {
        if (!canvasRef.current || !audioRef.current) return;
        
        setupAudioContext(); // Ensure Audio Graph exists
        
        if (!destNodeRef.current && audioContextRef.current && audioSourceNodeRef.current) {
            destNodeRef.current = audioContextRef.current.createMediaStreamDestination();
            // Connect existing graph to recording destination
            // Note: MediaElementSource can be connected to multiple outputs
            audioSourceNodeRef.current.connect(destNodeRef.current);
        }

        const canvasStream = canvasRef.current.captureStream(30);
        const combinedStream = new MediaStream([
            ...canvasStream.getVideoTracks(),
            ...destNodeRef.current!.stream.getAudioTracks()
        ]);

        const recorder = new MediaRecorder(combinedStream, { mimeType: 'video/webm;codecs=vp9,opus' });
        mediaRecorderRef.current = recorder;
        
        recorder.ondataavailable = (e) => {
            if (e.data.size > 0) recordedChunksRef.current.push(e.data);
        };
        recorder.onstop = () => {
            const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
            recordedChunksRef.current = [];
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `lyric-video-${aspectRatio}.webm`;
            a.click();
            setIsRecording(false);
        };

        recorder.start();
        setIsRecording(true);
        if (audioRef.current.paused) {
            setupAudioContext();
            audioRef.current.play();
            setIsPlaying(true);
        }
        
        audioRef.current.onended = () => {
            if (recorder.state === 'recording') recorder.stop();
            setIsPlaying(false);
        };
    }
  };

  const togglePlay = () => {
      setupAudioContext();
      if (audioRef.current?.paused) {
          audioRef.current.play();
          setIsPlaying(true);
      } else {
          audioRef.current?.pause();
          setIsPlaying(false);
      }
  };

  // Helper to jump to timestamp
  const jumpToTime = (time: number) => {
      if (audioRef.current) {
          audioRef.current.currentTime = time;
          setCurrentTime(time);
      }
  };

  return (
    <div className="flex flex-col lg:flex-row h-[calc(100vh-80px)] overflow-hidden bg-[#09090b]">
      
      {/* LEFT: Canvas Area */}
      <div className="flex-1 flex flex-col items-center justify-center p-4 bg-[#121215] relative overflow-hidden">
        
        {/* Canvas Container */}
        <div 
            className="relative shadow-2xl bg-black"
            style={{
                aspectRatio: aspectRatio.replace(':', '/'),
                maxHeight: '80vh',
                maxWidth: '100%'
            }}
        >
            <canvas
                ref={canvasRef}
                width={canvasSize.width}
                height={canvasSize.height}
                className="w-full h-full object-contain cursor-move"
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
                onWheel={handleWheel}
                onDoubleClick={() => {
                    const idx = getActiveLyricIndex(currentTime);
                    if (idx !== -1) {
                        setEditingIndex(idx);
                        setEditText(localLyrics[idx].text);
                        setIsPlaying(false);
                        audioRef.current?.pause();
                    }
                }}
            />
            
            {/* Edit Overlay */}
            {editingIndex !== null && (
                <div className="absolute inset-0 bg-black/80 flex items-center justify-center z-20">
                    <div className="bg-zinc-800 p-4 rounded-xl w-3/4">
                        <textarea 
                            value={editText} 
                            onChange={e => setEditText(e.target.value)}
                            className="w-full bg-black text-white p-2 rounded mb-2 text-center text-xl"
                            rows={3}
                        />
                        <div className="flex justify-end gap-2">
                            <button onClick={() => setEditingIndex(null)} className="px-3 py-1 bg-zinc-600 rounded">Cancel</button>
                            <button onClick={() => {
                                const newL = [...localLyrics];
                                newL[editingIndex].text = editText;
                                setLocalLyrics(newL);
                                setEditingIndex(null);
                            }} className="px-3 py-1 bg-indigo-600 rounded">Save</button>
                        </div>
                    </div>
                </div>
            )}
        </div>

        {/* Transport Controls */}
        <div className="absolute bottom-6 flex items-center gap-4 bg-black/60 backdrop-blur-md px-6 py-3 rounded-full border border-white/10">
            <button onClick={togglePlay} className="text-white hover:text-indigo-400">
                {isPlaying ? <Pause /> : <Play />}
            </button>
            <div className="text-sm font-mono text-zinc-300">
                {Math.floor(currentTime / 60)}:{(currentTime % 60).toFixed(0).padStart(2, '0')} / 
                {Math.floor(duration / 60)}:{(duration % 60).toFixed(0).padStart(2, '0')}
            </div>
            <button 
                onClick={handleRecordToggle}
                className={`ml-4 px-4 py-1.5 rounded-full text-sm font-bold flex items-center gap-2 ${isRecording ? 'bg-red-500 text-white' : 'bg-white text-black'}`}
            >
                {isRecording ? <span className="animate-pulse">Recording...</span> : <>Record <Video size={14}/></>}
            </button>
        </div>

        <audio 
            ref={audioRef} 
            onLoadedMetadata={() => setDuration(audioRef.current?.duration || 0)}
            onEnded={() => setIsPlaying(false)}
            crossOrigin="anonymous" 
        />
      </div>

      {/* RIGHT: Sidebar Controls */}
      <div className="w-full lg:w-96 bg-[#09090b] border-l border-zinc-800 flex flex-col h-full z-10">
          
          {/* Tabs */}
          <div className="flex border-b border-zinc-800">
              <button onClick={() => setActiveTab('layout')} className={`flex-1 py-4 text-xs font-medium flex justify-center items-center gap-2 ${activeTab === 'layout' ? 'text-indigo-400 border-b-2 border-indigo-400' : 'text-zinc-500 hover:text-zinc-300'}`}>
                  <Layout size={14} /> Layout
              </button>
              <button onClick={() => setActiveTab('bg')} className={`flex-1 py-4 text-xs font-medium flex justify-center items-center gap-2 ${activeTab === 'bg' ? 'text-indigo-400 border-b-2 border-indigo-400' : 'text-zinc-500 hover:text-zinc-300'}`}>
                  <ImageIcon size={14} /> BG
              </button>
              <button onClick={() => setActiveTab('style')} className={`flex-1 py-4 text-xs font-medium flex justify-center items-center gap-2 ${activeTab === 'style' ? 'text-indigo-400 border-b-2 border-indigo-400' : 'text-zinc-500 hover:text-zinc-300'}`}>
                  <Wand2 size={14} /> Style
              </button>
              <button onClick={() => setActiveTab('waves')} className={`flex-1 py-4 text-xs font-medium flex justify-center items-center gap-2 ${activeTab === 'waves' ? 'text-indigo-400 border-b-2 border-indigo-400' : 'text-zinc-500 hover:text-zinc-300'}`}>
                  <Activity size={14} /> Waves
              </button>
              <button onClick={() => setActiveTab('lyrics')} className={`flex-1 py-4 text-xs font-medium flex justify-center items-center gap-2 ${activeTab === 'lyrics' ? 'text-indigo-400 border-b-2 border-indigo-400' : 'text-zinc-500 hover:text-zinc-300'}`}>
                  <List size={14} /> Lyrics
              </button>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6" ref={activeTab === 'lyrics' ? scrollContainerRef : null}>
              
              {/* LAYOUT TAB */}
              {activeTab === 'layout' && (
                  <div className="space-y-6">
                      <h3 className="text-zinc-400 text-sm uppercase tracking-wider font-bold">Screen Ratio</h3>
                      <div className="grid grid-cols-3 gap-3">
                          <button onClick={() => setAspectRatio('16:9')} className={`p-4 rounded-xl border-2 flex flex-col items-center gap-2 transition-all ${aspectRatio === '16:9' ? 'border-indigo-500 bg-indigo-500/10 text-white' : 'border-zinc-700 text-zinc-500 hover:border-zinc-500'}`}>
                              <Monitor size={24} />
                              <span className="text-xs">16:9</span>
                          </button>
                          <button onClick={() => setAspectRatio('9:16')} className={`p-4 rounded-xl border-2 flex flex-col items-center gap-2 transition-all ${aspectRatio === '9:16' ? 'border-indigo-500 bg-indigo-500/10 text-white' : 'border-zinc-700 text-zinc-500 hover:border-zinc-500'}`}>
                              <Smartphone size={24} />
                              <span className="text-xs">9:16</span>
                          </button>
                          <button onClick={() => setAspectRatio('1:1')} className={`p-4 rounded-xl border-2 flex flex-col items-center gap-2 transition-all ${aspectRatio === '1:1' ? 'border-indigo-500 bg-indigo-500/10 text-white' : 'border-zinc-700 text-zinc-500 hover:border-zinc-500'}`}>
                              <SquareIcon size={24} />
                              <span className="text-xs">1:1</span>
                          </button>
                      </div>

                      <div className="pt-6 border-t border-zinc-800">
                          <button onClick={onReset} className="w-full py-3 rounded-lg border border-red-900/50 text-red-500 hover:bg-red-900/20 text-sm font-medium">
                              Reset All & Start Over
                          </button>
                      </div>
                  </div>
              )}

              {/* BG TAB */}
              {activeTab === 'bg' && (
                  <div className="space-y-6">
                      <div className="flex justify-between items-center">
                        <h3 className="text-zinc-400 text-sm uppercase tracking-wider font-bold">Background Images</h3>
                        <label className="cursor-pointer bg-zinc-800 hover:bg-zinc-700 text-white px-3 py-1.5 rounded-lg text-xs flex items-center gap-2">
                            <Plus size={14} /> Add
                            <input type="file" multiple accept="image/*" className="hidden" onChange={handleFileUpload} />
                        </label>
                      </div>

                      {backgroundImages.length === 0 ? (
                          <div className="text-center py-10 border-2 border-dashed border-zinc-800 rounded-xl">
                              <p className="text-zinc-500 text-sm">No images added.<br/>Using gradient default.</p>
                          </div>
                      ) : (
                          <div className="space-y-4">
                              {backgroundImages.map((img, i) => (
                                  <div key={img.id} className={`bg-zinc-900 p-3 rounded-xl border ${selectedElement === img.id ? 'border-indigo-500' : 'border-zinc-800'} relative`}>
                                      <div className="flex gap-3">
                                          <img src={img.url} className="w-16 h-16 object-cover rounded-md bg-zinc-950" alt="" onClick={() => setSelectedElement(img.id)}/>
                                          <div className="flex-1 space-y-2">
                                              <div className="flex items-center justify-between">
                                                  <span className="text-xs font-mono text-zinc-400">IMG_{i+1}</span>
                                                  <button onClick={() => removeImage(img.id)} className="text-zinc-600 hover:text-red-400"><Trash2 size={14}/></button>
                                              </div>
                                              <div className="flex items-center gap-2">
                                                  <span className="text-xs text-zinc-500">Duration (s):</span>
                                                  <input 
                                                    type="number" 
                                                    value={img.duration} 
                                                    onChange={(e) => updateImageDuration(img.id, parseFloat(e.target.value))}
                                                    className="w-16 bg-zinc-950 border border-zinc-700 rounded px-2 py-1 text-xs text-white"
                                                  />
                                              </div>
                                          </div>
                                      </div>
                                      {selectedElement === img.id && (
                                          <div className="mt-3 pt-3 border-t border-zinc-800 grid grid-cols-2 gap-2">
                                               <div>
                                                   <label className="text-[10px] text-zinc-500 block mb-1">Scale</label>
                                                   <input 
                                                      type="range" min="0.1" max="5" step="0.1" 
                                                      value={img.transform.scale}
                                                      onChange={(e) => setBackgroundImages(prev => prev.map(im => im.id === img.id ? {...im, transform: {...im.transform, scale: parseFloat(e.target.value)}} : im))}
                                                      className="w-full accent-indigo-500 h-1 bg-zinc-700 rounded-lg appearance-none"
                                                   />
                                               </div>
                                               <div>
                                                   <label className="text-[10px] text-zinc-500 block mb-1">Rotate</label>
                                                   <input 
                                                      type="range" min="0" max="360" 
                                                      value={img.transform.rotation}
                                                      onChange={(e) => setBackgroundImages(prev => prev.map(im => im.id === img.id ? {...im, transform: {...im.transform, rotation: parseFloat(e.target.value)}} : im))}
                                                      className="w-full accent-indigo-500 h-1 bg-zinc-700 rounded-lg appearance-none"
                                                   />
                                               </div>
                                          </div>
                                      )}
                                  </div>
                              ))}
                              <p className="text-xs text-zinc-500 text-center mt-2">Images loop automatically based on duration.</p>
                          </div>
                      )}
                  </div>
              )}

              {/* STYLE TAB */}
              {activeTab === 'style' && (
                  <div className="space-y-6">
                       
                       {/* Animation Selector */}
                       <div className="space-y-3">
                           <h3 className="text-zinc-400 text-sm uppercase tracking-wider font-bold">Animation Effect</h3>
                           <div className="grid grid-cols-2 gap-2">
                               <button 
                                 onClick={() => setLyricStyle(prev => ({ ...prev, effect: 'NONE' }))}
                                 className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${lyricStyle.effect === 'NONE' ? 'border-indigo-500 bg-indigo-500/10 text-white' : 'border-zinc-700 text-zinc-400 hover:border-zinc-500'}`}
                               >
                                 <Type size={14} /> None
                               </button>
                               <button 
                                 onClick={() => setLyricStyle(prev => ({ ...prev, effect: 'BOUNCE' }))}
                                 className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${lyricStyle.effect === 'BOUNCE' ? 'border-indigo-500 bg-indigo-500/10 text-white' : 'border-zinc-700 text-zinc-400 hover:border-zinc-500'}`}
                               >
                                 <Activity size={14} /> Bounce
                               </button>
                               <button 
                                 onClick={() => setLyricStyle(prev => ({ ...prev, effect: 'NEON' }))}
                                 className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${lyricStyle.effect === 'NEON' ? 'border-indigo-500 bg-indigo-500/10 text-white' : 'border-zinc-700 text-zinc-400 hover:border-zinc-500'}`}
                               >
                                 <Sparkles size={14} /> Neon Glow
                               </button>
                               <button 
                                 onClick={() => setLyricStyle(prev => ({ ...prev, effect: 'TYPEWRITER' }))}
                                 className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${lyricStyle.effect === 'TYPEWRITER' ? 'border-indigo-500 bg-indigo-500/10 text-white' : 'border-zinc-700 text-zinc-400 hover:border-zinc-500'}`}
                               >
                                 <Keyboard size={14} /> Typewriter
                               </button>
                               <button 
                                 onClick={() => setLyricStyle(prev => ({ ...prev, effect: 'KINETIC' }))}
                                 className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${lyricStyle.effect === 'KINETIC' ? 'border-indigo-500 bg-indigo-500/10 text-white' : 'border-zinc-700 text-zinc-400 hover:border-zinc-500'}`}
                               >
                                 <Wand2 size={14} /> Kinetic
                               </button>
                               <button 
                                 onClick={() => setLyricStyle(prev => ({ ...prev, effect: 'RAINBOW' }))}
                                 className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${lyricStyle.effect === 'RAINBOW' ? 'border-indigo-500 bg-indigo-500/10 text-white' : 'border-zinc-700 text-zinc-400 hover:border-zinc-500'}`}
                               >
                                 <Palette size={14} /> Rainbow
                               </button>
                           </div>
                           <p className="text-[10px] text-zinc-500 mt-1">
                               Suggested effect based on mood: <span className="text-indigo-400 uppercase">{analysisData.mood}</span>
                           </p>
                       </div>

                       <div className="space-y-2 pt-4 border-t border-zinc-800">
                           <label className="text-xs text-zinc-500">Color Palette</label>
                           <div className="grid grid-cols-5 gap-2">
                               {COLORS.map(c => (
                                   <button 
                                      key={c}
                                      onClick={() => setLyricStyle(prev => ({ ...prev, color: c }))}
                                      className={`w-8 h-8 rounded-full border-2 ${lyricStyle.color === c ? 'border-white scale-110' : 'border-transparent'}`}
                                      style={{ backgroundColor: c }}
                                   />
                               ))}
                           </div>
                       </div>

                       <div className="space-y-4 pt-4 border-t border-zinc-800">
                           <div className="flex items-center justify-between">
                               <label className="text-xs text-zinc-500">Transform</label>
                               <button 
                                  onClick={() => setLyricStyle(prev => ({...prev, transform: { x: canvasSize.width/2, y: canvasSize.height/2, scale: 1, rotation: 0 }}))}
                                  className="text-[10px] text-indigo-400 flex items-center gap-1 hover:text-indigo-300"
                               >
                                   <RotateCcw size={10} /> Reset
                               </button>
                           </div>
                           
                           <div className="space-y-1">
                                <div className="flex justify-between text-xs text-zinc-400"><span>Scale</span> <span>{lyricStyle.transform.scale.toFixed(1)}x</span></div>
                                <input 
                                    type="range" min="0.5" max="3" step="0.1"
                                    value={lyricStyle.transform.scale}
                                    onChange={(e) => setLyricStyle(prev => ({ ...prev, transform: { ...prev.transform, scale: parseFloat(e.target.value) } }))}
                                    className="w-full accent-indigo-500 h-1 bg-zinc-700 rounded-lg appearance-none"
                                />
                           </div>

                           <div className="space-y-1">
                                <div className="flex justify-between text-xs text-zinc-400"><span>Rotation</span> <span>{lyricStyle.transform.rotation.toFixed(0)}°</span></div>
                                <input 
                                    type="range" min="0" max="360"
                                    value={lyricStyle.transform.rotation}
                                    onChange={(e) => setLyricStyle(prev => ({ ...prev, transform: { ...prev.transform, rotation: parseFloat(e.target.value) } }))}
                                    className="w-full accent-indigo-500 h-1 bg-zinc-700 rounded-lg appearance-none"
                                />
                           </div>
                       </div>
                       
                       <div className="p-4 bg-zinc-900 rounded-lg border border-zinc-800">
                           <p className="text-xs text-zinc-400 flex items-start gap-2">
                               <Move size={14} className="mt-0.5 shrink-0"/>
                               Drag text on canvas to move.
                           </p>
                           <p className="text-xs text-zinc-400 flex items-start gap-2 mt-2">
                               <ZoomIn size={14} className="mt-0.5 shrink-0"/>
                               Mouse wheel to zoom/scale.
                           </p>
                       </div>
                  </div>
              )}

              {/* WAVES TAB (New) */}
              {activeTab === 'waves' && (
                  <div className="space-y-6">
                       <h3 className="text-zinc-400 text-sm uppercase tracking-wider font-bold">Waveform Effect</h3>
                       
                       <div className="grid grid-cols-2 gap-2">
                            <button onClick={() => setWaveformStyle(prev => ({ ...prev, type: 'NONE' }))} className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${waveformStyle.type === 'NONE' ? 'border-indigo-500 bg-indigo-500/10 text-white' : 'border-zinc-700 text-zinc-400 hover:border-zinc-500'}`}>
                                None
                            </button>
                            <button onClick={() => setWaveformStyle(prev => ({ ...prev, type: 'BARS' }))} className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${waveformStyle.type === 'BARS' ? 'border-indigo-500 bg-indigo-500/10 text-white' : 'border-zinc-700 text-zinc-400 hover:border-zinc-500'}`}>
                                <AudioLines size={14} /> Classic Bars
                            </button>
                            <button onClick={() => setWaveformStyle(prev => ({ ...prev, type: 'CIRCLE' }))} className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${waveformStyle.type === 'CIRCLE' ? 'border-indigo-500 bg-indigo-500/10 text-white' : 'border-zinc-700 text-zinc-400 hover:border-zinc-500'}`}>
                                <Waves size={14} /> Circle
                            </button>
                            <button onClick={() => setWaveformStyle(prev => ({ ...prev, type: 'SHOCKWAVE' }))} className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${waveformStyle.type === 'SHOCKWAVE' ? 'border-indigo-500 bg-indigo-500/10 text-white' : 'border-zinc-700 text-zinc-400 hover:border-zinc-500'}`}>
                                <Activity size={14} /> Shockwave
                            </button>
                            <button onClick={() => setWaveformStyle(prev => ({ ...prev, type: 'LINE' }))} className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${waveformStyle.type === 'LINE' ? 'border-indigo-500 bg-indigo-500/10 text-white' : 'border-zinc-700 text-zinc-400 hover:border-zinc-500'}`}>
                                <Activity size={14} /> Mirror Line
                            </button>
                       </div>

                       <div className="space-y-2 pt-4 border-t border-zinc-800">
                           <label className="text-xs text-zinc-500">Wave Color</label>
                           <div className="grid grid-cols-5 gap-2">
                               {COLORS.map(c => (
                                   <button 
                                      key={c}
                                      onClick={() => setWaveformStyle(prev => ({ ...prev, color: c }))}
                                      className={`w-8 h-8 rounded-full border-2 ${waveformStyle.color === c ? 'border-white scale-110' : 'border-transparent'}`}
                                      style={{ backgroundColor: c }}
                                   />
                               ))}
                           </div>
                       </div>

                       <div className="space-y-4 pt-4 border-t border-zinc-800">
                           <div className="flex items-center justify-between">
                               <label className="text-xs text-zinc-500">Transform</label>
                               <button 
                                  onClick={() => setWaveformStyle(prev => ({...prev, transform: { x: canvasSize.width/2, y: canvasSize.height/2, scale: 1, rotation: 0 }}))}
                                  className="text-[10px] text-indigo-400 flex items-center gap-1 hover:text-indigo-300"
                               >
                                   <RotateCcw size={10} /> Reset
                               </button>
                           </div>
                           
                           <div className="space-y-1">
                                <div className="flex justify-between text-xs text-zinc-400"><span>Scale</span> <span>{waveformStyle.transform.scale.toFixed(1)}x</span></div>
                                <input 
                                    type="range" min="0.5" max="3" step="0.1"
                                    value={waveformStyle.transform.scale}
                                    onChange={(e) => setWaveformStyle(prev => ({ ...prev, transform: { ...prev.transform, scale: parseFloat(e.target.value) } }))}
                                    className="w-full accent-indigo-500 h-1 bg-zinc-700 rounded-lg appearance-none"
                                />
                           </div>
                       </div>

                       <div className="p-4 bg-zinc-900 rounded-lg border border-zinc-800">
                           <p className="text-xs text-zinc-400 flex items-start gap-2">
                               <Move size={14} className="mt-0.5 shrink-0"/>
                               Drag wave on canvas to move.
                           </p>
                       </div>
                  </div>
              )}

              {/* LYRICS DATA TAB */}
              {activeTab === 'lyrics' && (
                  <div className="space-y-4">
                      <div className="flex items-center justify-between">
                         <h3 className="text-zinc-400 text-sm uppercase tracking-wider font-bold">Lyrics Timeline</h3>
                         <button onClick={sortLyrics} className="text-[10px] bg-zinc-800 hover:bg-zinc-700 px-2 py-1 rounded border border-zinc-700">Sort by Time</button>
                      </div>

                      <div className="space-y-2">
                          {localLyrics.map((line, idx) => {
                             const isActive = getActiveLyricIndex(currentTime) === idx;
                             return (
                               <div 
                                  key={idx} 
                                  className={`group flex items-center gap-2 p-2 rounded-lg border transition-colors ${isActive ? 'bg-indigo-900/30 border-indigo-500' : 'bg-zinc-900 border-zinc-800 hover:border-zinc-700'}`}
                               >
                                  <div className="flex flex-col gap-1 w-12 shrink-0">
                                      <label className="text-[10px] text-zinc-500">Start</label>
                                      <input 
                                        type="number" 
                                        step="0.1"
                                        value={line.timestamp}
                                        onChange={(e) => handleLyricUpdate(idx, 'timestamp', parseFloat(e.target.value))}
                                        className="w-full bg-zinc-950 border border-zinc-700 rounded px-1 py-1 text-xs text-white text-center"
                                      />
                                  </div>

                                  <div className="flex flex-col gap-1 w-12 shrink-0">
                                      <label className="text-[10px] text-zinc-500">End</label>
                                      <input 
                                        type="number" 
                                        step="0.1"
                                        placeholder={(localLyrics[idx + 1]?.timestamp || '').toString()}
                                        value={line.endTimestamp ?? ''}
                                        onChange={(e) => handleLyricUpdate(idx, 'endTimestamp', e.target.value === '' ? '' : parseFloat(e.target.value))}
                                        className="w-full bg-zinc-950 border border-zinc-700 rounded px-1 py-1 text-xs text-white text-center placeholder-zinc-700"
                                      />
                                  </div>

                                  <div className="flex-1 flex flex-col gap-1 min-w-0">
                                      <label className="text-[10px] text-zinc-500">Lyric</label>
                                      <input 
                                        type="text" 
                                        value={line.text}
                                        onChange={(e) => handleLyricUpdate(idx, 'text', e.target.value)}
                                        onKeyDown={(e) => handleLyricKeyDown(e, idx)}
                                        className="w-full bg-transparent border-b border-zinc-700 focus:border-indigo-500 outline-none py-1 text-sm text-white"
                                      />
                                  </div>

                                  <button 
                                      onClick={() => jumpToTime(line.timestamp)}
                                      className="p-2 text-zinc-600 hover:text-indigo-400 opacity-0 group-hover:opacity-100 transition-opacity"
                                      title="Jump to this line"
                                  >
                                      <Play size={12} fill="currentColor"/>
                                  </button>
                               </div>
                             );
                          })}
                      </div>

                      <div className="pt-4 flex justify-center">
                          <button 
                            onClick={() => {
                                setLocalLyrics(prev => [...prev, { timestamp: Math.floor(currentTime), endTimestamp: Math.floor(currentTime) + 3, text: "New Lyric Line" }]);
                            }}
                            className="flex items-center gap-2 text-xs bg-zinc-800 hover:bg-zinc-700 px-4 py-2 rounded-lg transition-colors"
                          >
                              <Plus size={14} /> Add Line at Current Time
                          </button>
                      </div>
                  </div>
              )}

          </div>
      </div>
    </div>
  );
};

export default Visualizer;
