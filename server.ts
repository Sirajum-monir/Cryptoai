import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import TelegramBot from "node-telegram-bot-api";
import axios from "axios";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

// Initialize Gemini for Telegram Bot
// Note: We use Gemini on the server here because the Telegram Bot is a server-side integration.
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

// Initialize Telegram Bot
const token = process.env.TELEGRAM_BOT_TOKEN;
let bot: TelegramBot | null = null;

if (token) {
  bot = new TelegramBot(token, { polling: true });
  console.log("Telegram Bot initialized");

  bot.onText(/\/start/, (msg) => {
    const chatId = msg.chat.id;
    const welcomeMessage = `📊 **Welcome to CryptoChart AI Analyst Bot!**

Send me a screenshot of a crypto chart, and I'll perform a deep-dive technical analysis for you.

**Available Markets for Signals/Prices:**
• BTC/USDT
• ETH/USDT
• SOL/USDT
• BNB/USDT

You can also use \`/price <symbol>\` (e.g., \`/price BTC\`) to get real-time market data.

Select a market below for an instant price check:`;

    bot?.sendMessage(chatId, welcomeMessage, {
      parse_mode: "Markdown",
      reply_markup: {
        inline_keyboard: [
          [
            { text: "BTC/USDT", callback_data: "price_BTC" },
            { text: "ETH/USDT", callback_data: "price_ETH" }
          ],
          [
            { text: "SOL/USDT", callback_data: "price_SOL" },
            { text: "BNB/USDT", callback_data: "price_BNB" }
          ]
        ]
      }
    });
  });

  // Handle button clicks
  bot.on("callback_query", async (callbackQuery) => {
    const message = callbackQuery.message;
    const data = callbackQuery.data;
    const chatId = message?.chat.id;

    if (!chatId || !data) return;

    if (data.startsWith("price_")) {
      const symbol = data.replace("price_", "");
      try {
        const apiKey = process.env.CRYPTO_DATA_API_KEY;
        const response = await axios.get(`https://api.twelvedata.com/price?symbol=${symbol}&apikey=${apiKey}`);
        
        if (response.data.price) {
          bot?.sendMessage(chatId, `💰 **${symbol} Current Price**: $${parseFloat(response.data.price).toLocaleString()}\n\nPowered by Twelve Data`);
        } else {
          bot?.sendMessage(chatId, `❌ Could not find price for ${symbol}.`);
        }
      } catch (error) {
        bot?.sendMessage(chatId, "❌ Error fetching market data.");
      }
    }

    // Answer the callback query to remove the loading state on the button
    bot?.answerCallbackQuery(callbackQuery.id);
  });

  bot.onText(/\/price (.+)/, async (msg, match) => {
    const chatId = msg.chat.id;
    const symbol = match?.[1].toUpperCase();
    if (!symbol) return;

    try {
      // Using Twelve Data API (likely the user's key)
      const apiKey = process.env.CRYPTO_DATA_API_KEY;
      const response = await axios.get(`https://api.twelvedata.com/price?symbol=${symbol}&apikey=${apiKey}`);
      
      if (response.data.price) {
        bot?.sendMessage(chatId, `💰 **${symbol} Current Price**: $${parseFloat(response.data.price).toLocaleString()}\n\nPowered by Twelve Data`);
      } else {
        bot?.sendMessage(chatId, `❌ Could not find price for ${symbol}. Please check the symbol and try again.`);
      }
    } catch (error) {
      console.error("Price Fetch Error:", error);
      bot?.sendMessage(chatId, "❌ Error fetching market data. Please try again later.");
    }
  });

  bot.on("photo", async (msg) => {
    const chatId = msg.chat.id;
    const photo = msg.photo?.[msg.photo.length - 1]; // Get highest resolution photo

    if (!photo) return;

    bot?.sendMessage(chatId, "🔍 Analyzing your chart... Please wait a moment.");

    try {
      const fileId = photo.file_id;
      const fileUrl = await bot?.getFileLink(fileId);
      
      if (!fileUrl) throw new Error("Could not get file link");

      const response = await axios.get(fileUrl, { responseType: "arraybuffer" });
      const base64Image = Buffer.from(response.data, "binary").toString("base64");

      const model = "gemini-3-flash-preview";
      const prompt = `
Role: You are an expert Crypto Trading Assistant and Senior Technical Analyst. Perform a deep-dive analysis of this chart.

Analysis Criteria:
1. Candlestick Analysis: Identify patterns (Engulfing, Hammer, Doji, etc.).
2. Trend Identification: Uptrend, Downtrend, or Sideways.
3. Support & Resistance: Key zones.
4. Indicator Interpretation: RSI, MACD, etc. if visible.

Output Format:
- 📊 **Chart Analysis**: Description.
- 🕯️ **Candlestick Pattern**: Patterns found.
- 🎯 **Support/Resistance**: Levels.
- 📈 **Market Sentiment**: Bullish/Bearish/Neutral.
- 💡 **Strategic Advice**: Suggest approach (Not financial advice).
- ⚠️ **Disclaimer**: Educational purpose only.
`;

      const result = await ai.models.generateContent({
        model,
        contents: {
          parts: [
            { inlineData: { mimeType: "image/jpeg", data: base64Image } },
            { text: prompt }
          ]
        }
      });

      bot?.sendMessage(chatId, result.text || "No analysis generated.", { parse_mode: "Markdown" });
    } catch (error) {
      console.error("Telegram Analysis Error:", error);
      bot?.sendMessage(chatId, "❌ Failed to analyze the chart. Please ensure the image is clear and try again.");
    }
  });
}

// API Routes
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", botActive: !!bot });
});

app.get("/api/crypto/price/:symbol", async (req, res) => {
  const { symbol } = req.params;
  const apiKey = process.env.CRYPTO_DATA_API_KEY;
  try {
    const response = await axios.get(`https://api.twelvedata.com/price?symbol=${symbol.toUpperCase()}&apikey=${apiKey}`);
    res.json(response.data);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch price" });
  }
});

app.get("/api/crypto/quote/:symbol", async (req, res) => {
  const { symbol } = req.params;
  const apiKey = process.env.CRYPTO_DATA_API_KEY;
  try {
    const response = await axios.get(`https://api.twelvedata.com/quote?symbol=${symbol.toUpperCase()}&apikey=${apiKey}`);
    res.json(response.data);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch quote" });
  }
});

app.get("/api/crypto/timeseries/:symbol", async (req, res) => {
  const { symbol } = req.params;
  const apiKey = process.env.CRYPTO_DATA_API_KEY;
  try {
    const response = await axios.get(`https://api.twelvedata.com/time_series?symbol=${symbol.toUpperCase()}&interval=5min&outputsize=24&apikey=${apiKey}`);
    res.json(response.data);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch time series" });
  }
});

app.post("/api/telegram/send-signal", express.json(), async (req, res) => {
  const { chatId, signal } = req.body;
  
  if (!bot) {
    return res.status(500).json({ error: "Telegram bot is not initialized" });
  }

  if (!chatId || !signal) {
    return res.status(400).json({ error: "Missing chatId or signal" });
  }

  try {
    await bot.sendMessage(chatId, `🚀 **NEW TRADING SIGNAL**\n\n${signal}`, { parse_mode: "Markdown" });
    res.json({ success: true });
  } catch (error) {
    console.error("Telegram Send Error:", error);
    res.status(500).json({ error: "Failed to send message to Telegram. Ensure the Chat ID is correct and you have started the bot." });
  }
});

async function startServer() {
  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
