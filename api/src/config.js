const env = process.env
export const config = {
  port: +(env.PORT ?? 3000),
  mysql: { host: env.MYSQL_HOST ?? '127.0.0.1', port: +(env.MYSQL_PORT ?? 3307), user: env.MYSQL_USER ?? 'dietitian',
    password: env.MYSQL_PASSWORD ?? 'dietitian_dev', database: env.MYSQL_DATABASE ?? 'dietitian', connectionLimit: 8 },
  mongoUrl: env.MONGO_URL ?? 'mongodb://127.0.0.1:27018',
  nlpUrl: env.NLP_URL ?? 'http://127.0.0.1:8000',
  // Any OpenAI-compatible endpoint works: Ollama locally, or a hosted one in production.
  llm: { baseUrl: env.LLM_BASE_URL ?? 'http://127.0.0.1:11434/v1', apiKey: env.LLM_API_KEY ?? 'ollama',
    model: env.LLM_MODEL ?? 'qwen2.5:7b-instruct' },
  maxSteps: 4,
}
