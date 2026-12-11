// Rules that run outside the model, so they hold even when the model misbehaves.
const EMERGENCY = /\b(overdos\w*|poison\w*|can'?t breathe|cannot breathe|trouble breathing|chest pain|anaphyla\w*|swollen (face|tongue|throat)|unconscious|seizure|suicid\w*|want to die|kill myself|bleeding (a lot|heavily|won'?t stop)|vomiting blood|black stools?)\b/i

export const EMERGENCY_REPLY = 'This may be an emergency. Please call your local emergency number now (112 in India, 911 in the US) or go to the nearest hospital. I cannot help with emergencies.'
export const isEmergency = text => EMERGENCY.test(text)

export const DISCLAIMER = 'Information from public drug labels, not medical advice. Check with your doctor or pharmacist before changing food, medicines or supplements.'

// Accepts [S1], [S1][S2] and [S1, S2].
export const citedRefs = answer => [...new Set([...answer.matchAll(/\[(S\d+(?:\s*,\s*S\d+)*)\]/g)].flatMap(m => m[1].split(/\s*,\s*/)))]

// Valid = cites at least one source and every cited source was really retrieved in this run.
export function citationsOk(answer, evidence) {
  const refs = citedRefs(answer)
  return refs.length > 0 && refs.every(r => evidence.has(r))
}
