import { GoogleGenAI, Type, GenerateContentParameters, GenerateContentResponse } from "@google/genai";
import { UIIssue, FixStep } from "../types";

async function callGeminiWithRetry(
  params: GenerateContentParameters,
  retries: number = 3,
  delay: number = 1000
): Promise<GenerateContentResponse> {
  const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });
  
  try {
    const response = await genAI.models.generateContent(params);
    return response;
  } catch (error: any) {
    if (retries > 0 && (error.status === 429 || error.message?.includes("429") || error.message?.includes("quota"))) {
      console.warn(`Gemini API rate limit hit. Retrying in ${delay}ms... (${retries} retries left)`);
      await new Promise(resolve => setTimeout(resolve, delay));
      return callGeminiWithRetry(params, retries - 1, delay * 2);
    }
    throw error;
  }
}

export async function analyzePrototype(mediaB64?: string, mimeType: string = "image/png", code?: string, goal?: string): Promise<UIIssue[]> {
  const params: GenerateContentParameters = {
    model: "gemini-3.1-pro-preview",
    contents: [
      {
        parts: [
          { text: `Analyze this UI prototype ${mimeType.startsWith('video') ? 'video' : 'image'}. Identify Visual, UX, and System issues. 
          User Goal: ${goal || "General improvement"}
          ${code ? `Code context: ${code}` : ""}
          Return a JSON array of issues.` },
          ...(mediaB64 ? [{ inlineData: { mimeType: mimeType, data: mediaB64.split(',')[1] } }] : [])
        ]
      }
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            category: { type: Type.STRING, enum: ["Visual", "UX", "System"] },
            title: { type: Type.STRING },
            description: { type: Type.STRING },
            severity: { type: Type.STRING, enum: ["Low", "Medium", "High"] }
          },
          required: ["id", "category", "title", "description", "severity"]
        }
      }
    }
  };

  const response = await callGeminiWithRetry(params);
  return JSON.parse(response.text || "[]");
}

export async function generateFixPlan(issues: UIIssue[]): Promise<FixStep[]> {
  const params: GenerateContentParameters = {
    model: "gemini-3.1-pro-preview",
    contents: [
      {
        parts: [
          { text: `Based on these UI issues, generate a prioritized step-by-step fix plan.
          Issues: ${JSON.stringify(issues)}
          For each step, provide:
          - title
          - description
          - rationale (why it matters)
          - uxPrinciple (the underlying principle)
          - promptFix (how to rewrite the AI prompt)
          - codeFix (suggested code changes)
          - designFix (specific UI adjustments)
          Return a JSON array of steps.` }
        ]
      }
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            title: { type: Type.STRING },
            description: { type: Type.STRING },
            rationale: { type: Type.STRING },
            uxPrinciple: { type: Type.STRING },
            promptFix: { type: Type.STRING },
            codeFix: { type: Type.STRING },
            designFix: { type: Type.STRING }
          },
          required: ["id", "title", "description", "rationale", "uxPrinciple"]
        }
      }
    }
  };

  const response = await callGeminiWithRetry(params);
  return JSON.parse(response.text || "[]").map((step: any) => ({ ...step, status: 'pending' }));
}
