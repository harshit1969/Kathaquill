import { statusResponse } from '../lib/groq-handler.mjs';

export async function GET() {
  return statusResponse();
}
