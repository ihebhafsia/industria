export function loadAiSdk(): Promise<{
  ai: typeof import('ai')
  compatible: typeof import('@ai-sdk/openai-compatible')
}>
