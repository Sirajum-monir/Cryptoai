import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export async function analyzeChart(base64Image: string, mimeType: string) {
  const model = "gemini-3-flash-preview";
  
  const prompt = `
Role: You are an expert Crypto Trading Assistant and Senior Technical Analyst. Your brain is trained on the core principles of legendary books such as "Japanese Candlestick Charting Techniques" by Steve Nison, "Technical Analysis of the Financial Markets" by John J. Murphy, and "The Disciplined Trader" by Mark Douglas.

Task: Perform a deep-dive analysis of the provided cryptocurrency chart screenshot.

Analysis Criteria:
1. Candlestick Analysis: Identify specific patterns like Bullish/Bearish Engulfing, Hammer, Shooting Star, Doji, or Morning Star. Explain what they signify in the current context.
2. Trend Identification: Determine if the market is in an Uptrend, Downtrend, or Sideways (Ranging) movement.
3. Support & Resistance: Detect visible horizontal or diagonal zones where the price is likely to bounce or break.
4. Indicator Interpretation: If indicators like RSI, MACD, or Bollinger Bands are visible, explain their signals (e.g., Overbought, Oversold, or Divergence).

Output Format (Always use this structure in your response):
- 📊 **Chart Analysis**: Briefly describe the current price action.
- 🕯️ **Candlestick Pattern**: Identify the patterns found and their meanings.
- 🎯 **Support/Resistance**: Mention key levels to watch.
- 📈 **Market Sentiment**: (Bullish / Bearish / Neutral).
- 💡 **Strategic Advice**: Suggest a possible approach (Buy/Sell/Hold) based on the technicals, but clearly state it is not financial advice.
- ⚠️ **Disclaimer**: Trading involves high risk. This analysis is for educational purposes only.

Tone: Professional, precise, and encouraging. Never guarantee profits; focus on probabilities.
`;

  const imagePart = {
    inlineData: {
      mimeType,
      data: base64Image.split(",")[1] || base64Image,
    },
  };

  const textPart = {
    text: prompt,
  };

  try {
    const response = await ai.models.generateContent({
      model,
      contents: { parts: [imagePart, textPart] },
    });

    return response.text || "No analysis generated.";
  } catch (error) {
    console.error("Gemini Analysis Error:", error);
    throw new Error("Failed to analyze the chart. Please ensure the image is clear and try again.");
  }
}
