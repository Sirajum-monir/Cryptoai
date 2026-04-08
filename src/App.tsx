/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useCallback, useEffect, Fragment } from "react";
import { useDropzone } from "react-dropzone";
import { motion, AnimatePresence } from "motion/react";
import { 
  Upload, 
  TrendingUp, 
  ShieldAlert, 
  BarChart3, 
  CandlestickChart, 
  Target, 
  Lightbulb, 
  RefreshCcw,
  ChevronRight,
  Info,
  Send,
  ExternalLink,
  DollarSign,
  Cpu,
  Activity
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import axios from "axios";

import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { 
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  Tooltip, 
  ResponsiveContainer,
  AreaChart,
  Area
} from "recharts";
import { Stage, Layer, Line as KonvaLine, Text as KonvaText, Rect } from "react-konva";
import { analyzeChart } from "@/src/services/geminiService";
import { cn } from "@/lib/utils";

type DrawingTool = "none" | "trendline" | "annotation" | "measure";

interface Drawing {
  id: string;
  type: DrawingTool;
  points: number[];
  text?: string;
  color: string;
}

export default function App() {
  const [image, setImage] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [analysis, setAnalysis] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [selectedPair, setSelectedPair] = useState<string>("BTC");
  const [telegramChatId, setTelegramChatId] = useState<string>(localStorage.getItem("telegramChatId") || "");
  const [isSendingSignal, setIsSendingSignal] = useState(false);
  const [marketData, setMarketData] = useState<{
    price: string | null;
    change: string | null;
    changePercent: string | null;
    high: string | null;
    low: string | null;
    volume: string | null;
    history: any[];
    minPrice: number;
    maxPrice: number;
  }>({
    price: null,
    change: null,
    changePercent: null,
    high: null,
    low: null,
    volume: null,
    history: [],
    minPrice: 0,
    maxPrice: 0
  });

  const [tool, setTool] = useState<DrawingTool>("none");
  const [drawings, setDrawings] = useState<Drawing[]>([]);
  const [currentDrawing, setCurrentDrawing] = useState<Drawing | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });
  const [settings, setSettings] = useState({
    showTicker: true,
    glowIntensity: 1,
    showScanline: true,
    themeColor: "blue"
  });

  useEffect(() => {
    const fetchMarketData = async () => {
      try {
        // Fetch Quote
        const quoteRes = await axios.get(`/api/crypto/quote/${selectedPair}`);
        const quote = quoteRes.data;
        
        // Fetch Time Series
        const tsRes = await axios.get(`/api/crypto/timeseries/${selectedPair}`);
        const values = tsRes.data.values || [];
        const history = values.reverse().map((v: any) => ({
          time: v.datetime.split(" ")[1].substring(0, 5),
          price: parseFloat(v.close)
        }));

        const pricesList = history.map((h: any) => h.price);
        const minPrice = Math.min(...pricesList);
        const maxPrice = Math.max(...pricesList);

        setMarketData({
          price: quote.close ? parseFloat(quote.close).toLocaleString() : null,
          change: quote.change || null,
          changePercent: quote.percent_change || null,
          high: quote.high ? parseFloat(quote.high).toLocaleString() : null,
          low: quote.low ? parseFloat(quote.low).toLocaleString() : null,
          volume: quote.volume ? parseInt(quote.volume).toLocaleString() : null,
          history,
          minPrice,
          maxPrice
        });

        // Update global prices list for ticker
        if (quote.close) {
          setPrices(prev => ({ ...prev, [selectedPair]: parseFloat(quote.close).toLocaleString() }));
        }
      } catch (e) {
        console.error(`Error fetching market data for ${selectedPair}:`, e);
      }
    };

    fetchMarketData();
    const interval = setInterval(fetchMarketData, 60000);
    return () => clearInterval(interval);
  }, [selectedPair]);

  const handleMouseDown = (e: any) => {
    if (tool === "none") return;

    const stage = e.target.getStage();
    const pos = stage.getPointerPosition();
    
    const newDrawing: Drawing = {
      id: Date.now().toString(),
      type: tool,
      points: [pos.x, pos.y, pos.x, pos.y],
      color: tool === "measure" ? "#facc15" : "#3b82f6",
      text: tool === "annotation" ? "Add Label" : undefined
    };

    setCurrentDrawing(newDrawing);
  };

  const handleMouseMove = (e: any) => {
    if (!currentDrawing) return;

    const stage = e.target.getStage();
    const pos = stage.getPointerPosition();
    
    const updated = { ...currentDrawing };
    updated.points = [updated.points[0], updated.points[1], pos.x, pos.y];
    
    if (tool === "measure") {
      const dy = Math.abs(pos.y - updated.points[1]);
      const height = canvasSize.height;
      const priceRange = marketData.maxPrice - marketData.minPrice;
      const priceDiff = (dy / height) * priceRange;
      const percentDiff = (priceDiff / marketData.minPrice) * 100;
      updated.text = `${percentDiff.toFixed(2)}%`;
    }

    setCurrentDrawing(updated);
  };

  const handleMouseUp = () => {
    if (currentDrawing) {
      if (tool === "annotation") {
        const text = window.prompt("Enter annotation:", "Note");
        if (text) {
          setDrawings([...drawings, { ...currentDrawing, text }]);
        }
      } else {
        setDrawings([...drawings, currentDrawing]);
      }
      setCurrentDrawing(null);
    }
  };

  const clearDrawings = () => setDrawings([]);

  useEffect(() => {
    const fetchTickerPrices = async () => {
      const symbols = ["BTC", "ETH", "SOL", "BNB"];
      const newPrices: Record<string, string> = { ...prices };
      for (const symbol of symbols) {
        if (symbol === selectedPair) continue; // Already handled by main fetch
        try {
          const res = await axios.get(`/api/crypto/price/${symbol}`);
          if (res.data.price) {
            newPrices[symbol] = parseFloat(res.data.price).toLocaleString();
          }
        } catch (e) {
          console.error(`Error fetching ticker ${symbol}:`, e);
        }
      }
      setPrices(newPrices);
    };

    fetchTickerPrices();
    const interval = setInterval(fetchTickerPrices, 60000);
    return () => clearInterval(interval);
  }, [selectedPair]);

  const onDrop = useCallback((acceptedFiles: File[]) => {
    const selectedFile = acceptedFiles[0];
    if (selectedFile) {
      setFile(selectedFile);
      const reader = new FileReader();
      reader.onload = () => {
        setImage(reader.result as string);
        setAnalysis(null);
        setError(null);
      };
      reader.readAsDataURL(selectedFile);
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      "image/*": [".jpeg", ".jpg", ".png", ".webp"],
    },
    multiple: false,
  });

  const handleAnalyze = async () => {
    if (!image || !file) return;

    setIsAnalyzing(true);
    setError(null);
    try {
      const result = await analyzeChart(image, file.type);
      setAnalysis(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "An unexpected error occurred.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const reset = () => {
    setImage(null);
    setFile(null);
    setAnalysis(null);
    setError(null);
  };

  const handleSendToTelegram = async () => {
    if (!analysis || !telegramChatId) return;

    setIsSendingSignal(true);
    try {
      await axios.post("/api/telegram/send-signal", {
        chatId: telegramChatId,
        signal: analysis
      });
      localStorage.setItem("telegramChatId", telegramChatId);
      alert("Signal sent to Telegram successfully!");
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to send signal to Telegram.");
    } finally {
      setIsSendingSignal(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col relative overflow-hidden text-white">
      {/* 3D Background Elements */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <div className="absolute top-0 left-0 w-full h-full crypto-mesh opacity-30" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(59,130,246,0.05),transparent_70%)]" />
        
        <motion.div 
          animate={{ 
            y: [0, -20, 0],
            rotate: [0, 5, 0]
          }}
          transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
          className="absolute top-1/4 -left-20 w-64 h-64 bg-blue-500/10 rounded-full blur-[100px] neon-border-blue" 
        />
        <motion.div 
          animate={{ 
            y: [0, 20, 0],
            rotate: [0, -5, 0]
          }}
          transition={{ duration: 12, repeat: Infinity, ease: "easeInOut" }}
          className="absolute bottom-1/4 -right-20 w-80 h-80 bg-red-500/10 rounded-full blur-[120px] neon-border-red" 
        />
      </div>

      {/* Header */}
      <header className="border-b border-white/5 bg-black/40 backdrop-blur-xl sticky top-0 z-50">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-primary/10 p-2 rounded-lg border border-primary/20 neon-border-blue">
              <Cpu className="w-6 h-6 text-primary animate-pulse" />
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tighter neon-text-blue glitch-text" data-text="CRYPTOCHART AI">
                CRYPTOCHART AI
              </h1>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono text-primary/70 uppercase tracking-widest text-white">Stock Market Intelligence v3.0</span>
                <span className="w-1 h-1 rounded-full bg-primary/50" />
                <span className="text-[10px] font-mono text-destructive/70 uppercase tracking-widest text-white">HODL Mode Active</span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-4">
            {settings.showTicker && (
              <div className="hidden md:flex items-center gap-4 mr-4">
                {Object.entries(prices).map(([symbol, price]) => (
                  <div key={symbol} className="flex flex-col items-end">
                    <span className="text-[10px] font-mono text-white/70">{symbol}</span>
                    <span className="text-xs font-bold text-primary">${price}</span>
                  </div>
                ))}
              </div>
            )}
            <Badge variant="outline" className="font-mono text-[10px] border-primary/20 text-primary animate-pulse">
              LIVE MARKET FEED
            </Badge>
          </div>
        </div>
      </header>

      <main className="flex-1 container mx-auto px-4 py-8 max-w-6xl relative z-10 perspective-container">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Left Column: Upload & Preview */}
          <div className="lg:col-span-5 space-y-6">
            <motion.div
              whileHover={{ rotateX: -2, rotateY: 2, translateZ: 10 }}
              transition={{ type: "spring", stiffness: 400, damping: 30 }}
            >
              <Card className="glass-3d border-primary/20 neon-border-blue relative overflow-hidden">
                {settings.showScanline && <div className="scanline" />}
                <CardHeader className="pb-2 border-b border-white/5 bg-primary/5">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-sm font-bold flex items-center gap-2 text-white">
                      <Activity className="w-4 h-4 text-primary" />
                      Live Exchange Ticker
                    </CardTitle>
                    <div className="flex items-center gap-2">
                      <Button 
                        variant="ghost" 
                        size="xs" 
                        onClick={handleAnalyze}
                        className="h-6 px-2 text-[9px] border border-primary/30 text-primary hover:bg-primary/10"
                      >
                        ANALYZE PAIR
                      </Button>
                      <div className="px-2 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-[9px] font-mono text-primary animate-pulse">
                        REAL-TIME
                      </div>
                    </div>
                  </div>
                  <CardDescription className="text-xs text-white/60">
                    Select a pair to view real-time price data
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center gap-4">
                    <Select value={selectedPair} onValueChange={setSelectedPair}>
                      <SelectTrigger className="w-full bg-white/5 border-white/10">
                        <SelectValue placeholder="Select Pair" />
                      </SelectTrigger>
                      <SelectContent className="bg-zinc-900 border-white/10">
                        <SelectItem value="BTC">BTC/USDT</SelectItem>
                        <SelectItem value="ETH">ETH/USDT</SelectItem>
                        <SelectItem value="SOL">SOL/USDT</SelectItem>
                        <SelectItem value="BNB">BNB/USDT</SelectItem>
                        <SelectItem value="XRP">XRP/USDT</SelectItem>
                        <SelectItem value="ADA">ADA/USDT</SelectItem>
                        <SelectItem value="DOT">DOT/USDT</SelectItem>
                        <SelectItem value="LINK">LINK/USDT</SelectItem>
                      </SelectContent>
                    </Select>
                    <div className="flex flex-col items-end justify-center min-w-[120px] p-2 rounded-lg bg-primary/10 border border-primary/20">
                      <span className="text-[10px] font-mono text-muted-foreground uppercase">{selectedPair}/USDT</span>
                      <span className={cn(
                        "text-lg font-bold",
                        marketData.change && parseFloat(marketData.change) >= 0 ? "text-primary" : "text-destructive"
                      )}>
                        {marketData.price ? `$${marketData.price}` : <Skeleton className="h-6 w-20 bg-white/5" />}
                      </span>
                    </div>
                  </div>

                  {/* Drawing Toolbar */}
                  <div className="flex items-center gap-1 p-1 bg-white/5 rounded-md border border-white/10">
                    <Button 
                      variant={tool === "none" ? "secondary" : "ghost"} 
                      size="xs" 
                      onClick={() => setTool("none")}
                      className="h-7 w-7 p-0"
                      title="Cursor"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </Button>
                    <Button 
                      variant={tool === "trendline" ? "secondary" : "ghost"} 
                      size="xs" 
                      onClick={() => setTool("trendline")}
                      className="h-7 w-7 p-0"
                      title="Trendline"
                    >
                      <TrendingUp className="w-3.5 h-3.5" />
                    </Button>
                    <Button 
                      variant={tool === "annotation" ? "secondary" : "ghost"} 
                      size="xs" 
                      onClick={() => setTool("annotation")}
                      className="h-7 w-7 p-0"
                      title="Annotation"
                    >
                      <Info className="w-3.5 h-3.5" />
                    </Button>
                    <Button 
                      variant={tool === "measure" ? "secondary" : "ghost"} 
                      size="xs" 
                      onClick={() => setTool("measure")}
                      className="h-7 w-7 p-0"
                      title="Measure"
                    >
                      <Target className="w-3.5 h-3.5" />
                    </Button>
                    <Separator orientation="vertical" className="h-4 mx-1 bg-white/10" />
                    <Button 
                      variant="ghost" 
                      size="xs" 
                      onClick={clearDrawings}
                      className="h-7 px-2 text-[10px] font-mono"
                    >
                      CLEAR
                    </Button>
                  </div>

                  {/* Mini Chart with Drawing Layer */}
                  <div 
                    className="relative h-[180px] w-full bg-black/40 rounded-lg border border-white/10 p-2 overflow-hidden"
                    ref={(el) => {
                      if (el && (canvasSize.width !== el.clientWidth || canvasSize.height !== el.clientHeight)) {
                        setCanvasSize({ width: el.clientWidth, height: el.clientHeight });
                      }
                    }}
                  >
                    <div className="absolute inset-0 p-2">
                      {marketData.history.length > 0 ? (
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={marketData.history}>
                            <defs>
                              <linearGradient id="colorPrice" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3}/>
                                <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                              </linearGradient>
                            </defs>
                            <Area 
                              type="monotone" 
                              dataKey="price" 
                              stroke="hsl(var(--primary))" 
                              fillOpacity={1} 
                              fill="url(#colorPrice)" 
                              strokeWidth={2}
                              isAnimationActive={false}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      ) : (
                        <div className="h-full w-full flex items-center justify-center">
                          <Skeleton className="h-full w-full bg-white/5" />
                        </div>
                      )}
                    </div>

                    {/* Konva Drawing Layer */}
                    <div className="absolute inset-0 z-10">
                      <Stage 
                        width={canvasSize.width} 
                        height={canvasSize.height}
                        onMouseDown={handleMouseDown}
                        onMouseMove={handleMouseMove}
                        onMouseUp={handleMouseUp}
                        className={cn(tool !== "none" && "cursor-crosshair")}
                      >
                        <Layer>
                          {drawings.map((draw) => (
                            <Fragment key={draw.id}>
                              {(draw.type === "trendline" || draw.type === "measure") && (
                                <KonvaLine
                                  points={draw.points}
                                  stroke={draw.color}
                                  strokeWidth={2}
                                  dash={draw.type === "measure" ? [5, 5] : []}
                                />
                              )}
                              {draw.text && (
                                <KonvaText
                                  x={draw.points[2]}
                                  y={draw.points[3] - 15}
                                  text={draw.text}
                                  fill={draw.color}
                                  fontSize={10}
                                  fontStyle="bold"
                                />
                              )}
                            </Fragment>
                          ))}
                          {currentDrawing && (
                            <Fragment>
                              {(currentDrawing.type === "trendline" || currentDrawing.type === "measure") && (
                                <KonvaLine
                                  points={currentDrawing.points}
                                  stroke={currentDrawing.color}
                                  strokeWidth={2}
                                  dash={currentDrawing.type === "measure" ? [5, 5] : []}
                                />
                              )}
                              {currentDrawing.text && (
                                <KonvaText
                                  x={currentDrawing.points[2]}
                                  y={currentDrawing.points[3] - 15}
                                  text={currentDrawing.text}
                                  fill={currentDrawing.color}
                                  fontSize={10}
                                  fontStyle="bold"
                                />
                              )}
                            </Fragment>
                          )}
                        </Layer>
                      </Stage>
                    </div>
                  </div>

                  {/* Metrics Grid */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-2 rounded-lg bg-white/5 border border-white/10">
                      <p className="text-[10px] text-white/70 uppercase font-mono">24h High</p>
                      <p className="text-xs font-bold text-white">{marketData.high ? `$${marketData.high}` : "---"}</p>
                    </div>
                    <div className="p-2 rounded-lg bg-white/5 border border-white/10">
                      <p className="text-[10px] text-white/70 uppercase font-mono">24h Low</p>
                      <p className="text-xs font-bold text-white">{marketData.low ? `$${marketData.low}` : "---"}</p>
                    </div>
                    <div className="p-2 rounded-lg bg-white/5 border border-white/10">
                      <p className="text-[10px] text-white/70 uppercase font-mono">24h Volume</p>
                      <p className="text-xs font-bold text-white">{marketData.volume || "---"}</p>
                    </div>
                    <div className="p-2 rounded-lg bg-white/5 border border-white/10">
                      <p className="text-[10px] text-white/70 uppercase font-mono">24h Change</p>
                      <p className={cn(
                        "text-xs font-bold",
                        marketData.changePercent && parseFloat(marketData.changePercent) >= 0 ? "text-primary" : "text-destructive"
                      )}>
                        {marketData.changePercent ? `${parseFloat(marketData.changePercent).toFixed(2)}%` : "---"}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            <motion.div
              whileHover={{ rotateX: -2, rotateY: 2, translateZ: 10 }}
              transition={{ type: "spring", stiffness: 400, damping: 30 }}
            >
              <Card className="glass-3d border-white/10 overflow-hidden">
                <CardHeader className="pb-4">
                  <CardTitle className="text-sm font-medium flex items-center gap-2 text-white">
                    <Upload className="w-4 h-4 text-primary" />
                    Chart Upload
                  </CardTitle>
                  <CardDescription className="text-xs text-white/60">
                    Upload a screenshot of any crypto chart (TradingView, Binance, etc.)
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {!image ? (
                    <div
                      {...getRootProps()}
                      className={`
                        border-2 border-dashed rounded-xl p-12 transition-all cursor-pointer
                        flex flex-col items-center justify-center text-center gap-4
                        ${isDragActive ? "border-primary bg-primary/5" : "border-white/10 hover:border-primary/50 hover:bg-primary/5"}
                      `}
                    >
                      <input {...getInputProps()} />
                      <div className="bg-white/5 p-4 rounded-full">
                        <Upload className="w-8 h-8 text-muted-foreground" />
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm font-medium">Click or drag chart here</p>
                        <p className="text-xs text-muted-foreground">PNG, JPG, WEBP up to 10MB</p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="relative rounded-xl overflow-hidden border border-white/10 group">
                        <img 
                          src={image} 
                          alt="Chart Preview" 
                          className="w-full h-auto object-contain max-h-[400px]"
                          referrerPolicy="no-referrer"
                        />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <Button variant="secondary" size="sm" onClick={reset} className="gap-2">
                            <RefreshCcw className="w-4 h-4" />
                            Change Image
                          </Button>
                        </div>
                      </div>
                      <Button 
                        className="w-full py-6 text-base font-bold shadow-lg shadow-primary/20" 
                        onClick={handleAnalyze}
                        disabled={isAnalyzing}
                      >
                        {isAnalyzing ? (
                          <span className="flex items-center gap-2">
                            <RefreshCcw className="w-4 h-4 animate-spin" />
                            Analyzing Market Data...
                          </span>
                        ) : (
                          <span className="flex items-center gap-2">
                            <TrendingUp className="w-5 h-5" />
                            Run Deep-Dive Analysis
                          </span>
                        )}
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </motion.div>

            <motion.div
              whileHover={{ rotateX: -2, rotateY: 2, translateZ: 10 }}
              transition={{ type: "spring", stiffness: 400, damping: 30 }}
            >
              <Card className="glass-3d border-white/10">
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-mono uppercase tracking-wider text-white flex items-center gap-2">
                    <Activity className="w-3 h-3 text-primary" />
                    Widget Customization
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-white uppercase font-mono">Show Ticker</span>
                    <Button 
                      variant="ghost" 
                      size="xs" 
                      onClick={() => setSettings(s => ({ ...s, showTicker: !s.showTicker }))}
                      className={cn("h-6 px-2 text-[9px]", settings.showTicker ? "text-primary" : "text-muted-foreground")}
                    >
                      {settings.showTicker ? "ON" : "OFF"}
                    </Button>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-white uppercase font-mono">Scanline Effect</span>
                    <Button 
                      variant="ghost" 
                      size="xs" 
                      onClick={() => setSettings(s => ({ ...s, showScanline: !s.showScanline }))}
                      className={cn("h-6 px-2 text-[9px]", settings.showScanline ? "text-primary" : "text-muted-foreground")}
                    >
                      {settings.showScanline ? "ON" : "OFF"}
                    </Button>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-white uppercase font-mono">Glow Intensity</span>
                    <div className="flex gap-1">
                      {[0.5, 1, 1.5].map(v => (
                        <Button 
                          key={v}
                          variant="ghost" 
                          size="xs" 
                          onClick={() => setSettings(s => ({ ...s, glowIntensity: v }))}
                          className={cn("h-6 w-6 p-0 text-[9px]", settings.glowIntensity === v ? "text-primary bg-primary/10" : "text-muted-foreground")}
                        >
                          {v}x
                        </Button>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            <motion.div
              whileHover={{ rotateX: -2, rotateY: 2, translateZ: 10 }}
              transition={{ type: "spring", stiffness: 400, damping: 30 }}
            >
              <Card className="glass-3d border-white/10">
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-mono uppercase tracking-wider text-white flex items-center gap-2">
                    <Info className="w-3 h-3" />
                    Analysis Methodology
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="mt-1 bg-primary/20 p-1 rounded pulse-blue">
                      <CandlestickChart className="w-3 h-3 text-primary" />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-white">Candlestick Patterns</p>
                      <p className="text-[10px] text-white/60">Nison-style pattern recognition for reversal and continuation signals.</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="mt-1 bg-primary/20 p-1 rounded pulse-blue">
                      <Target className="w-3 h-3 text-primary" />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-white">Support & Resistance</p>
                      <p className="text-[10px] text-white/60">Identification of key liquidity zones and psychological price levels.</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="mt-1 bg-primary/20 p-1 rounded pulse-blue">
                      <BarChart3 className="w-3 h-3 text-primary" />
                    </div>
                    <div>
                      <p className="text-xs font-medium text-white">Indicator Confluence</p>
                      <p className="text-[10px] text-white/60">Cross-referencing RSI, MACD, and Volume for high-probability setups.</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            <motion.div
              whileHover={{ rotateX: -2, rotateY: 2, translateZ: 10 }}
              transition={{ type: "spring", stiffness: 400, damping: 30 }}
            >
              <Card className="border-primary/40 bg-primary/5 border-dashed">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-bold flex items-center gap-2 text-white">
                    <Send className="w-4 h-4 text-primary" />
                    Telegram Bot Integration
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-xs text-white/70">
                    Access professional analysis directly from Telegram. Send photos, get signals, and chat with the AI analyst.
                  </p>
                  <div className="space-y-2">
                    <label className="text-[10px] text-muted-foreground uppercase font-mono">Your Telegram Chat ID</label>
                    <div className="flex gap-2">
                      <input 
                        type="text" 
                        placeholder="Enter Chat ID" 
                        value={telegramChatId}
                        onChange={(e) => setTelegramChatId(e.target.value)}
                        className="flex-1 bg-black/40 border border-white/10 rounded-md px-3 py-1 text-xs focus:outline-none focus:border-primary/50"
                      />
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        className="h-8 px-2"
                        onClick={() => window.open("https://t.me/userinfobot", "_blank")}
                      >
                        <Info className="w-3 h-3" />
                      </Button>
                    </div>
                    <p className="text-[9px] text-muted-foreground italic">
                      Use @userinfobot to find your ID.
                    </p>
                  </div>
                  <div className="bg-black/40 p-3 rounded-lg border border-white/10 flex items-center justify-between">
                    <div className="flex flex-col">
                      <span className="text-[10px] text-muted-foreground uppercase font-mono">Bot Username</span>
                      <span className="text-xs font-bold text-white">@Crypto_signalvip1_bot</span>
                    </div>
                    <a 
                      href="https://t.me/Crypto_signalvip1_bot" 
                      target="_blank" 
                      rel="noreferrer"
                      className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-8 gap-2 border-white/10 text-white")}
                    >
                      Open Bot
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-primary font-mono">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary pulse-blue" />
                    TELEGRAM WEBHOOK ACTIVE
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </div>

          {/* Right Column: Results */}
          <div className="lg:col-span-7">
            <AnimatePresence mode="wait">
              {!analysis && !isAnalyzing ? (
                <motion.div
                  key="empty"
                  initial={{ opacity: 0, scale: 0.95, translateZ: -20 }}
                  animate={{ opacity: 1, scale: 1, translateZ: 0 }}
                  exit={{ opacity: 0, scale: 0.95, translateZ: -20 }}
                  className="h-full flex flex-col items-center justify-center text-center p-12 border border-dashed border-white/10 rounded-2xl bg-white/5"
                >
                  <BarChart3 className="w-12 h-12 text-muted-foreground/20 mb-4" />
                  <h3 className="text-lg font-medium text-muted-foreground">Awaiting Input</h3>
                  <p className="text-sm text-muted-foreground/60 max-w-xs">
                    Upload a chart screenshot to begin the technical analysis process.
                  </p>
                </motion.div>
              ) : isAnalyzing ? (
                <motion.div
                  key="loading"
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  className="space-y-6"
                >
                  <Card className="glass-3d border-white/10">
                    <CardHeader>
                      <Skeleton className="h-6 w-48 mb-2 bg-white/5" />
                      <Skeleton className="h-4 w-full bg-white/5" />
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <Skeleton className="h-32 w-full bg-white/5" />
                      <Separator className="bg-white/10" />
                      <div className="grid grid-cols-2 gap-4">
                        <Skeleton className="h-20 w-full bg-white/5" />
                        <Skeleton className="h-20 w-full bg-white/5" />
                      </div>
                      <Skeleton className="h-24 w-full bg-white/5" />
                    </CardContent>
                  </Card>
                </motion.div>
              ) : (
                <motion.div
                  key="analysis"
                  initial={{ opacity: 0, x: 20, rotateY: -5 }}
                  animate={{ opacity: 1, x: 0, rotateY: 0 }}
                  className="space-y-6"
                >
                  {error ? (
                    <Card className="border-destructive/50 bg-destructive/5">
                      <CardContent className="pt-6 flex items-center gap-4">
                        <ShieldAlert className="w-8 h-8 text-destructive" />
                        <div>
                          <p className="font-bold text-destructive">Analysis Failed</p>
                          <p className="text-sm text-muted-foreground">{error}</p>
                        </div>
                        <Button variant="outline" size="sm" onClick={handleAnalyze} className="ml-auto">
                          Retry
                        </Button>
                      </CardContent>
                    </Card>
                  ) : (
                    <Card className="glass-3d border-primary/20 shadow-2xl shadow-primary/5 relative overflow-hidden">
                      <div className="scanline" />
                      <CardHeader className="border-b border-white/10 bg-primary/5">
                        <div className="flex items-center justify-between">
                          <CardTitle className="text-lg flex items-center gap-2">
                            <CandlestickChart className="w-5 h-5 text-primary" />
                            Technical Deep-Dive
                          </CardTitle>
                          <div className="flex items-center gap-2">
                            <Button 
                              variant="outline" 
                              size="sm" 
                              onClick={handleSendToTelegram} 
                              disabled={isSendingSignal || !telegramChatId}
                              className="text-xs h-8 gap-2 border-primary/30 hover:bg-primary/10"
                            >
                              {isSendingSignal ? (
                                <RefreshCcw className="w-3 h-3 animate-spin" />
                              ) : (
                                <Send className="w-3 h-3" />
                              )}
                              Send to Telegram
                            </Button>
                            <Button variant="ghost" size="sm" onClick={reset} className="text-xs h-8">
                              <RefreshCcw className="w-3 h-3 mr-2" />
                              New Analysis
                            </Button>
                          </div>
                        </div>
                      </CardHeader>
                      <ScrollArea className="h-[calc(100vh-280px)]">
                        <CardContent className="pt-6 pb-12">
                          <div className="markdown-body">
                            <ReactMarkdown>{analysis || ""}</ReactMarkdown>
                          </div>
                        </CardContent>
                      </ScrollArea>
                    </Card>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </main>

      {/* Floating Analysis Button */}
      {image && !isAnalyzing && (
        <motion.div 
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="fixed bottom-8 right-8 z-[100]"
        >
          <Button 
            onClick={handleAnalyze}
            className="rounded-full w-16 h-16 shadow-2xl shadow-primary/40 neon-border-blue p-0"
          >
            <TrendingUp className="w-8 h-8" />
          </Button>
        </motion.div>
      )}

      {/* Footer */}
      <footer className="border-t border-border/40 py-6 bg-card/30">
        <div className="container mx-auto px-4 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <p className="text-[10px] text-white font-mono uppercase tracking-widest">
              © 2026 CryptoChart AI • Dev: sirajum monir
            </p>
            <p className="text-[9px] text-muted-foreground font-mono uppercase">
              Powered by Stock Market
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5">
              <div className="w-1.5 h-1.5 rounded-full bg-primary pulse-blue" />
              <span className="text-[10px] text-muted-foreground font-mono uppercase neon-text-blue">Node Status: Syncing</span>
            </div>
            <Separator orientation="vertical" className="h-3" />
            <div className="flex items-center gap-1.5">
              <div className="w-1.5 h-1.5 rounded-full bg-destructive pulse-red" />
              <span className="text-[10px] text-muted-foreground font-mono uppercase neon-text-red">Block Height: 842,912</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
