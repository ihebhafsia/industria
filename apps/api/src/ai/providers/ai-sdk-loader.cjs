'use strict'

let loaded

exports.loadAiSdk = function loadAiSdk() {
  loaded ??= Promise.all([import('ai'), import('@ai-sdk/openai-compatible')]).then(
    ([ai, compatible]) => ({ ai, compatible }),
  )
  return loaded
}
