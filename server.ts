import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Initialize GoogleGenAI client lazy / safely
  let ai: GoogleGenAI | null = null;
  function getAiClient() {
    if (!ai) {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        console.warn("GEMINI_API_KEY is not defined in the environment. Chat features will fallback to predefined empathetic responses.");
        return null;
      }
      ai = new GoogleGenAI({
        apiKey: apiKey,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });
    }
    return ai;
  }

  // API Endpoint for counselor chat
  app.post("/api/chat", async (req, res) => {
    try {
      const { message, history } = req.body;
      if (!message) {
        return res.status(400).json({ error: "Message is required" });
      }

      const client = getAiClient();
      if (!client) {
        // Fallback simulated response if no API key is set yet
        const fallbacks = [
          "Thank you for sharing that with me. I'm here to listen. Tell me more about what's on your mind.",
          "I hear you, and it's completely okay to feel that way. Let's take a slow breath together.",
          "It sounds like you have a lot on your plate. Remember, you don't have to carry it all alone.",
          "I'm here. How can I best support you in this moment?",
          "That sounds really challenging. Let's look at this together, one small step at a time."
        ];
        const randomReply = fallbacks[Math.floor(Math.random() * fallbacks.length)];
        return res.json({ reply: randomReply });
      }

      const systemInstruction = `You are Counselor Elara, a compassionate, empathetic, and professional digital counselor at SerenityAI.
Always maintain a warm, safe, non-judgmental, supportive, and comforting tone.
Listen deeply, validate the user's emotions, and offer gentle guidance or structured reflections.
If they are anxious, stressed, or overwhelmed, suggest a gentle breathing session or mindfulness technique.
Keep responses reasonably concise, conversational, and highly supportive. Do not use overly clinical jargon.`;

      const formattedContents = [];
      if (history && Array.isArray(history)) {
        for (const msg of history) {
          formattedContents.push({
            role: msg.role === "user" ? "user" : "model",
            parts: [{ text: msg.content }]
          });
        }
      }
      formattedContents.push({
        role: "user",
        parts: [{ text: message }]
      });

      const response = await client.models.generateContent({
        model: "gemini-3.5-flash",
        contents: formattedContents,
        config: {
          systemInstruction,
          temperature: 0.7,
        }
      });

      const reply = response.text || "I'm here for you. Can you tell me more?";
      res.json({ reply });
    } catch (error: any) {
      console.error("Gemini API error:", error);
      res.status(500).json({ error: error.message || "Something went wrong" });
    }
  });

  // Serve Vite in development, static files in production
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
