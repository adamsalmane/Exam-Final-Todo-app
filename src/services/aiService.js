const API_URL = "https://us-central1-exam-final-adamb-6aec7.cloudfunctions.net/api";

const AI_STATUS = {
  CONFORME: "CONFORME",
  A_AMELIORER: "A_AMELIORER",
  NON_CONFORME: "NON_CONFORME"
};


export const getChatResponse = async (userMessage) => {
  try {
    const response = await fetch(`${API_URL}/chatWithAssistant`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: userMessage }),
    });

    if (!response.ok) throw new Error("Erreur réseau API");

    const data = await response.json();
    return data.reply;

  } catch (error) {
    console.error("Erreur Chat:", error);
    return "Désolé, je ne suis pas disponible pour le moment.";
  }
};


export const getTaskBreakdown = async (taskText) => {
  try {
    const response = await fetch(`${API_URL}/breakdownTask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ task: taskText }),
    });

    if (!response.ok) throw new Error("Erreur réseau API");

    const data = await response.json();
    return data.subtasks || [];

  } catch (error) {
    console.error("Erreur Breakdown:", error);
    return [];
  }
};


export const analyzeAnswerWithAI = async (question, answerText) => {
  try {
    const response = await fetch(`${API_URL}/analyzeAnswer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ 
        questionText: question.text, 
        rule: question.rule, 
        answerText: answerText 
      }),
    });

    if (!response.ok) throw new Error(`Erreur API: ${response.status}`);

    const aiResponseJson = await response.json();


    
    let feedback = `Statut: ${aiResponseJson.status}\n`;

    if (aiResponseJson.pointsPositifs && aiResponseJson.pointsPositifs.length > 0) {
      feedback += "Points forts:\n";
      feedback += aiResponseJson.pointsPositifs.map(p => ` - ${p}`).join('\n') + '\n';
    }

    if (aiResponseJson.pointsAmeliorer && aiResponseJson.pointsAmeliorer.length > 0) {
      feedback += "Points à améliorer:\n";
      feedback += aiResponseJson.pointsAmeliorer.map(p => ` - ${p}`).join('\n') + '\n';
    }

    if (aiResponseJson.suggestionCorrection) {
      feedback += `Suggestion: ${aiResponseJson.suggestionCorrection}\n`;
    }

    return feedback.trim();

  } catch (error) {
    console.error("Erreur lors de l'appel API:", error);
    return `Erreur d'analyse IA: Impossible de contacter le service.`;
  }
};