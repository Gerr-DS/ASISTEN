const { askGemini } = require("./gemini");

async function main() {
  const result = await askGemini("Apa itu REST API?");
  console.log(result);
}

main();