import { aiResponse } from '../lib/groq-handler.mjs';

export async function POST(request) {
  return aiResponse(request);
}
