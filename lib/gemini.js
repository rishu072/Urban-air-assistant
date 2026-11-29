import { HttpError } from "./errors.js";

export async function generate({ system, contents, json = false }) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new HttpError(500, "Server is missing GEMINI_API_KEY");
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  let res;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents,
        generationConfig: json ? { responseMimeType: "application/json", temperature: 0.4 } : { temperature: 0.5 }
      }),
      signal: AbortSignal.timeout(25000)
    });
  } catch (e) {
    console.error("gemini request failed:", e.message);
    throw new HttpError(504, "The AI service timed out. Try again.");
  }
  if (!res.ok) {
    console.error("gemini error:", res.status, (await res.text()).slice(0, 200));
    throw new HttpError(502, "The AI service is unavailable. Try again.");
  }
  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") ?? "";
}
