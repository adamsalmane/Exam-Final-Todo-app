
const { onRequest } = require("firebase-functions/v2/https");
const logger = require("firebase-functions/logger");
const express = require("express");
const cors = require("cors");
const OpenAI = require("openai");

const app = express();

app.use(cors({ origin: true }));
app.use(express.json());

const getOpenAI = () => {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("La clé API OpenAI est manquante dans les variables d'environnement (.env).");
  }
  return new OpenAI({ apiKey: apiKey });
};

app.post("/chatWithAssistant", async (req, res) => {
  try {
    const { message } = req.body;
    if (!message) return res.status(400).json({ error: "Message manquant" });

    const openai = getOpenAI();
    const completion = await openai.chat.completions.create({
      model: "gpt-3.5-turbo",
      messages: [
        { role: "system", content: "Tu es l'assistant SmartDo." },
        { role: "user", content: message },
      ],
    });

    res.json({ reply: completion.choices[0].message.content });
  } catch (error) {
    logger.error("Erreur Chat:", error);
    res.status(500).json({ error: "Erreur lors de la communication avec l'IA." });
  }
});

app.post("/breakdownTask", async (req, res) => {
  try {
    const { task } = req.body;
    if (!task) return res.status(400).json({ error: "Tâche manquante" });

    const openai = getOpenAI();
    const completion = await openai.chat.completions.create({
      model: "gpt-3.5-turbo",
      messages: [
        { role: "system", content: "Décompose cette tâche en sous-tâches (réponds uniquement avec un JSON array de strings)." },
        { role: "user", content: task },
      ],
    });

    const rawContent = completion.choices[0].message.content;
    const cleanContent = rawContent.replace(/```json|```/g, "").trim();
    
    res.json({ subtasks: JSON.parse(cleanContent) });
  } catch (error) {
    logger.error("Erreur Breakdown:", error);
    res.status(500).json({ error: "Impossible de découper la tâche." });
  }
});

app.post("/analyzeAnswer", async (req, res) => {
  try {
    const { questionText, rule, answerText } = req.body;

    if (!questionText || !rule || !answerText) {
      return res.status(400).json({ error: "Données manquantes." });
    }

    const openai = getOpenAI();

    const responseSchema = {
      type: "object",
      properties: {
        status: { type: "string", enum: ["CONFORME", "A_AMELIORER", "NON_CONFORME"] },
        pointsPositifs: { type: "array", items: { type: "string" } },
        pointsAmeliorer: { type: "array", items: { type: "string" } },
        suggestionCorrection: { type: "string" },
      },
      required: ["status", "pointsPositifs", "pointsAmeliorer", "suggestionCorrection"],
    };

    const userPrompt = `
      Question: "${questionText}"
      Règle: "${rule}"
      Réponse étudiant: "${answerText}"
      Analyse cette réponse strictement selon la règle.
    `;

    const completion = await openai.chat.completions.create({
      model: "gpt-3.5-turbo",
      messages: [
        { role: "system", content: `Réponds uniquement avec un JSON valide respectant ce format : ${JSON.stringify(responseSchema)}` },
        { role: "user", content: userPrompt },
      ],
    });

    const rawContent = completion.choices[0].message.content;
    const cleanContent = rawContent.replace(/```json|```/g, "").trim();

    res.json(JSON.parse(cleanContent));
  } catch (error) {
    logger.error("Erreur Analyze:", error);
    res.status(500).json({ error: "Erreur d'analyse." });
  }
});

exports.api = onRequest({ 
  cors: true,
  timeoutSeconds: 60
}, app);