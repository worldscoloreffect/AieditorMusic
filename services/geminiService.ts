import { GoogleGenAI, Type } from "@google/genai";
import { AnalysisResult } from "../types";

// Helper to convert File to Base64
export const fileToGenerativePart = async (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;
      // Remove the data URL prefix (e.g., "data:audio/mp3;base64,")
      const base64Data = base64String.split(',')[1];
      resolve(base64Data);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

export const analyzeAudioLyrics = async (file: File, apiKey: string): Promise<AnalysisResult> => {
  if (!apiKey) {
    throw new Error("API Key is missing. Please provide a valid Gemini API Key.");
  }

  const ai = new GoogleGenAI({ apiKey });
  const base64Audio = await fileToGenerativePart(file);

  // Use Gemini 3 Flash for fast, multimodal analysis with large context window
  const modelId = "gemini-3-flash-preview"; 

  const prompt = `
    Listen to this audio file carefully. 
    1. Transcribe the lyrics.
    2. Provide a precise timestamp (in seconds) for the start of each line.
    3. Provide a precise timestamp (in seconds) for the end of each line (when silence happens or before the next line).
    4. Determine the overall mood of the song (e.g., "Upbeat", "Melancholic", "Energetic").
    5. Guess a title based on the lyrics if not obvious.
    
    Return the data in a strict JSON structure.
  `;

  try {
    const response = await ai.models.generateContent({
      model: modelId,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: file.type, // e.g. "audio/mp3"
              data: base64Audio
            }
          },
          { text: prompt }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            lyrics: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  timestamp: { type: Type.NUMBER, description: "Start time in seconds" },
                  endTimestamp: { type: Type.NUMBER, description: "End time in seconds" },
                  text: { type: Type.STRING, description: "The lyric text" }
                },
                required: ["timestamp", "text"]
              }
            },
            mood: { type: Type.STRING },
            title: { type: Type.STRING }
          },
          required: ["lyrics", "mood"]
        }
      }
    });

    const text = response.text;
    if (!text) {
      throw new Error("No response from Gemini.");
    }

    return JSON.parse(text) as AnalysisResult;

  } catch (error) {
    console.error("Gemini Analysis Error:", error);
    throw error;
  }
};