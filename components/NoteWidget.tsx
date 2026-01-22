import React, { useState, useEffect, useRef } from 'react';
import { Image as ImageIcon, Edit3, Trash2, StickyNote, Minimize2 } from 'lucide-react';

interface NoteData {
  text: string;
  imageData: string | null; // Base64 string
  isOpen: boolean;
}

const STORAGE_KEY = 'gemini_lyric_app_note_v1';
const DEFAULT_INSTRUCTION = "Để sử dụng, vui lòng nhập Gemini API Key của riêng bạn (Miễn phí tại aistudio.google.com)";

const NoteWidget: React.FC = () => {
  const [data, setData] = useState<NoteData>({
    text: '',
    imageData: null,
    isOpen: true
  });
  const [isMinimized, setIsMinimized] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load from LocalStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        // Ensure instruction is present if text was empty or user cleared it
        if (!parsed.text) {
             parsed.text = DEFAULT_INSTRUCTION;
        }
        setData(parsed);
      } catch (e) {
        console.error("Failed to parse saved note", e);
        setData(prev => ({ ...prev, text: DEFAULT_INSTRUCTION }));
      }
    } else {
        // First time load
        setData(prev => ({ ...prev, text: DEFAULT_INSTRUCTION }));
    }
  }, []);

  // Save to LocalStorage whenever data changes
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }, [data]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        // Simple quota check: prevent saving huge images that crash LS
        const res = reader.result as string;
        if (res.length > 3 * 1024 * 1024) { // 3MB limit check
            alert("Image is too large for local storage (Max ~3MB). Please try a smaller image.");
            return;
        }
        setData(prev => ({ ...prev, imageData: res }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRemoveImage = () => {
    setData(prev => ({ ...prev, imageData: null }));
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  if (isMinimized) {
      return (
          <div className="fixed top-4 right-4 z-[60]">
              <button 
                onClick={() => setIsMinimized(false)}
                className="bg-indigo-600 hover:bg-indigo-500 text-white p-3 rounded-full shadow-lg transition-all hover:scale-110"
                title="Open Note"
              >
                  <StickyNote size={20} />
              </button>
          </div>
      );
  }

  return (
    <div className="fixed top-20 right-4 z-[60] w-72 flex flex-col animate-fade-in-up">
        {/* Header / Handle */}
        <div className="bg-zinc-800 border border-zinc-700 rounded-t-xl p-3 flex items-center justify-between shadow-xl cursor-move select-none">
            <div className="flex items-center gap-2 text-zinc-300 font-semibold text-sm">
                <StickyNote size={14} className="text-indigo-400" />
                <span>Instructions / Notes</span>
            </div>
            <div className="flex items-center gap-1">
                <button 
                    onClick={() => setIsMinimized(true)}
                    className="text-zinc-500 hover:text-white p-1 rounded"
                >
                    <Minimize2 size={14} />
                </button>
            </div>
        </div>

        {/* Content */}
        <div className="bg-zinc-900/95 backdrop-blur-md border-x border-b border-zinc-700 rounded-b-xl p-4 shadow-2xl flex flex-col gap-3">
            
            {/* Image Area */}
            <div className="relative group min-h-[100px] bg-zinc-950/50 border-2 border-dashed border-zinc-800 rounded-lg flex items-center justify-center overflow-hidden transition-colors hover:border-zinc-600 hover:bg-zinc-900">
                {data.imageData ? (
                    <>
                        <img src={data.imageData} alt="Note Attachment" className="w-full h-auto max-h-[200px] object-contain" />
                        <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                             <button 
                                onClick={() => fileInputRef.current?.click()}
                                className="p-2 bg-white/10 hover:bg-white/20 rounded-full text-white"
                                title="Change Image"
                             >
                                 <Edit3 size={16} />
                             </button>
                             <button 
                                onClick={handleRemoveImage}
                                className="p-2 bg-red-500/20 hover:bg-red-500/50 rounded-full text-red-400"
                                title="Remove Image"
                             >
                                 <Trash2 size={16} />
                             </button>
                        </div>
                    </>
                ) : (
                    <div 
                        className="flex flex-col items-center justify-center p-4 cursor-pointer text-zinc-500 hover:text-zinc-300 w-full h-full"
                        onClick={() => fileInputRef.current?.click()}
                    >
                        <ImageIcon size={24} className="mb-2" />
                        <span className="text-xs text-center">Click to add image<br/>(Logo, Banner, etc.)</span>
                    </div>
                )}
                <input 
                    type="file" 
                    ref={fileInputRef} 
                    onChange={handleImageUpload} 
                    accept="image/*" 
                    className="hidden" 
                />
            </div>

            {/* Text Area */}
            <textarea
                className="w-full bg-zinc-950 border border-zinc-800 rounded-lg p-3 text-sm text-zinc-300 focus:outline-none focus:border-indigo-500/50 resize-y min-h-[100px] placeholder-zinc-600"
                placeholder="Write your notes here..."
                value={data.text}
                onChange={(e) => setData(prev => ({ ...prev, text: e.target.value }))}
            />

            <div className="text-[10px] text-zinc-600 text-center italic">
                Auto-saved to browser storage
            </div>
        </div>
    </div>
  );
};

export default NoteWidget;