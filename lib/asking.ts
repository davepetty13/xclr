// "Can I have 2 slices of pizza tonight?" names a food nobody ate. When every
// sentence of a message only asks, nothing in it may be logged. Anything that
// also tells what happened ("had 2 eggs, can I still...") is left to the parser.
const ASKS =
  /^(?:(?:hey|hi|hello|so|ok|okay|coach|xclr|and|but|also|um|btw)[\s,]+)*(?:can i|could i|may i|should i|do i|would|will|what|which|when|where|why|how|is|are|does|pwede|puwede|(?:ok|okay) (?:lang|ba)|ano|ilan|bakit|paano|magkano)\b/i;
const TELLS = /\b(ate|had|eaten|drank|drunk|finished|did|done|slept|weigh\w*|log(?:ged)?|add(?:ed)?|record|track|save|put|kumain|kinain|uminom|nakakain)\b/i;

export function onlyAsking(text: string): boolean {
  const parts = text
    .split(/[.!?]+(?:\s+|$)|\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length > 0 && parts.every((p) => ASKS.test(p) && !TELLS.test(p));
}
