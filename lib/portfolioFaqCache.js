const answers = new Map([
  [
    "what technologies does ranjit work with",
    "Ranjit works with HTML, CSS, JavaScript, React, Tailwind CSS, Bootstrap, Node.js, Express, PHP, Laravel, REST APIs, MySQL, MongoDB, and WordPress. Agentic AI is an emerging learning area. Firebase use on the School Application is unverified.",
  ],
  [
    "tell me about ranjits projects",
    "Ranjit's portfolio lists projects in travel planning, school information, fitness tracking, interactive design, inventory management, construction booking, and a PHP/Laravel portal. The portfolio includes demos and source links for the projects where those links are available.",
  ],
  [
    "what is ranjits current role and where is he based",
    "Ranjit is a full-time Full Stack Developer at VQ Codes Software Solutions Private Limited in Mohali, Punjab, India. He is based in Mohali, Punjab, India.",
  ],
  [
    "where did ranjit study",
    "Ranjit is pursuing a B.Tech in Computer Science Engineering at APIIT SD India, Panipat.",
  ],
]);

function normalizeQuestion(question) {
  return question
    .normalize("NFKC")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getCachedPortfolioAnswer(question, history) {
  if (history.length > 0) return null;
  return answers.get(normalizeQuestion(question)) || null;
}

module.exports = { getCachedPortfolioAnswer };
