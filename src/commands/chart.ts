import axios from 'axios';
import chalk from 'chalk';
import ora from 'ora';
import asciichart from 'asciichart';
import { spawn } from 'child_process';
import { cdpClient } from '../services/cdpClient';

function parseInterval(intervalStr: string): number {
  const match = intervalStr.match(/^(\d+)([mh]?)$/);
  if (!match) return 5;

  const value = parseInt(match[1]);
  const unit = match[2];

  if (unit === 'h') {
    return value * 60;
  }
  return value;
}

interface CandleData {
  open: number;
  high: number;
  low: number;
  close: number;
  timestamp: number;
}

interface CandlestickChartConfig {
  width: number;
  height: number;
  bullishColor: string;
  bearishColor: string;
  wickColor: string;
  backgroundColor?: string;
}

class CandlestickChart {
  private config: CandlestickChartConfig;
  private candles: CandleData[] = [];
  private minPrice: number = 0;
  
  private maxPrice: number = 0;
  private priceRange: number = 0;

  constructor(config: Partial<CandlestickChartConfig> = {}) {
    this.config = {
      width: 80,
      height: 20,
      bullishColor: '\x1b[32m',
      bearishColor: '\x1b[31m',
      wickColor: '\x1b[36m',
      ...config
    };
  }

  setCandles(candles: CandleData[]): void {
    this.candles = candles;
    this.calculatePriceRange();
  }

  private calculatePriceRange(): void {
    if (this.candles.length === 0) return;
    const allPrices = this.candles.flatMap(c => [c.open, c.high, c.low, c.close]);
    this.minPrice = Math.min(...allPrices);
    this.maxPrice = Math.max(...allPrices);
    this.priceRange = this.maxPrice - this.minPrice;
  }

  private priceToY(price: number): number {
    if (this.priceRange === 0) return Math.floor(this.config.height / 2);
    return Math.round(((this.maxPrice - price) / this.priceRange) * (this.config.height - 1));
  }

  private createChartGrid(): string[][] {
    const grid: string[][] = [];
    for (let y = 0; y < this.config.height; y++) {
      grid[y] = new Array(this.config.width).fill(' ');
    }
    return grid;
  }

  private getChartWidth(): number {
    return this.config.width;
  }

  private drawCandle(grid: string[][], candle: CandleData, x: number, charsPerCandle: number): void {
    const highY = this.priceToY(candle.high);
    const lowY = this.priceToY(candle.low);
    const openY = this.priceToY(candle.open);
    const closeY = this.priceToY(candle.close);


    if (highY > lowY) {
      throw new Error(`Candle plotting ERROR: Y coordinates inverted - high Y (${highY}) > low Y (${lowY}) for candle at X=${x}`);
    }
    if (openY < 0 || openY >= this.config.height) {
      throw new Error(`Candle plotting ERROR: open Y (${openY}) out of bounds [0,${this.config.height}) for candle at X=${x}`);
    }
    if (closeY < 0 || closeY >= this.config.height) {
      throw new Error(`Candle plotting ERROR: close Y (${closeY}) out of bounds [0,${this.config.height}) for candle at X=${x}`);
    }
    if (highY < 0 || highY >= this.config.height) {
      throw new Error(`Candle plotting ERROR: high Y (${highY}) out of bounds [0,${this.config.height}) for candle at X=${x}`);
    }
    if (lowY < 0 || lowY >= this.config.height) {
      throw new Error(`Candle plotting ERROR: low Y (${lowY}) out of bounds [0,${this.config.height}) for candle at X=${x}`);
    }
    const wickMin = Math.min(highY, lowY);
    const wickMax = Math.max(highY, lowY);
    const bodyMin = Math.min(openY, closeY);
    const bodyMax = Math.max(openY, closeY);

    if (bodyMin < wickMin || bodyMax > wickMax) {
      throw new Error(`Candle plotting ERROR: body [${bodyMin},${bodyMax}] outside wick [${wickMin},${wickMax}] for candle at X=${x}`);
    }
    if (candle.high < Math.max(candle.open, candle.close) || candle.low > Math.min(candle.open, candle.close)) {
      throw new Error(`Candle plotting ERROR: invalid OHLC relationship O=${candle.open} H=${candle.high} L=${candle.low} C=${candle.close} at X=${x}`);
    }

    const isBullish = candle.close > candle.open;
    const bodyColor = isBullish ? this.config.bullishColor : this.config.bearishColor;
    const resetColor = '\x1b[0m';

    const candleX = x;
    for (let y = Math.min(highY, lowY); y <= Math.max(highY, lowY); y++) {
      if (grid[y] && grid[y][candleX]) {
        grid[y][candleX] = `${this.config.wickColor}│${resetColor}`;
      }
    }

    const bodyTop = Math.min(openY, closeY);
    const bodyBottom = Math.max(openY, closeY);
    const bodyChar = '█';

    for (let y = bodyTop; y <= bodyBottom; y++) {
      if (grid[y] && grid[y][candleX]) {
        grid[y][candleX] = `${bodyColor}${bodyChar}${resetColor}`;
      }
    }
  }

  render(): string {
    if (this.candles.length === 0) return 'No data to display';

    const charsPerCandle = 2;

    const labelWidth = 10;
    const maxCandlesVisible = Math.floor((this.config.width - labelWidth) / charsPerCandle);
    const candlesToShow = this.candles.slice(-maxCandlesVisible);

    const grid = this.createChartGrid();

    candlesToShow.forEach((candle, i) => {
      const x = i * charsPerCandle;
      this.drawCandle(grid, candle, x, charsPerCandle);
    });

    const candlesToDisplay = candlesToShow.length;

    const labeledGrid: string[][] = [];

    for (let y = 0; y < this.config.height; y++) {
      const price = this.minPrice + ((this.config.height - 1 - y) / (this.config.height - 1)) * (this.maxPrice - this.minPrice);

      const priceLabel = price.toFixed(2).padStart(8) + ' ';
      const chartRow = grid[y].slice(0, candlesToDisplay * charsPerCandle).join('');

      labeledGrid[y] = (priceLabel + chartRow).split('');
    }

    let output = labeledGrid.map(row => row.join('')).join('\n');

    const chartWidth = candlesToDisplay * charsPerCandle;

    const dateLabels: Array<{ label: string; position: number }> = [];
    const numLabels = Math.min(5, candlesToDisplay);
    const labelSpacing = Math.max(1, Math.floor(candlesToDisplay / (numLabels - 1)));

    for (let i = 0; i < numLabels - 1; i++) {
      const candleIndex = i * labelSpacing;
      if (candleIndex >= candlesToDisplay) break;

      const candle = candlesToShow[candleIndex];
      const date = new Date(candle.timestamp * 1000);

      let dateStr: string;
      const hoursAgo = (Date.now() / 1000 - candle.timestamp) / 3600;
      if (hoursAgo < 24) {
        dateStr = date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
      } else {
        dateStr = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      }

      dateLabels.push({ label: dateStr, position: candleIndex });
    }

    const currentTime = new Date();
    const currentLabel = currentTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    dateLabels.push({ label: currentLabel, position: candlesToDisplay - 1 });

    let xAxisOutput = '\n' + ' '.repeat(10);
    let currentPos = 0;

    for (let i = 0; i < dateLabels.length; i++) {
      const { label, position } = dateLabels[i];
      const targetPos = position * charsPerCandle;

      while (currentPos < targetPos && currentPos < chartWidth) {
        xAxisOutput += ' ';
        currentPos++;
      }

      xAxisOutput += label;
      currentPos += label.length;
    }

    while (currentPos < chartWidth) {
      xAxisOutput += ' ';
      currentPos++;
    }

    return output + xAxisOutput;
  }
}

interface PricePoint {
  timestamp: number;
  price: number;
}

const SYMBOL_TO_ID: { [key: string]: string } = {
  'BTC': 'bitcoin',
  'ETH': 'ethereum',
  'USDT': 'tether',
  'BNB': 'binancecoin',
  'ADA': 'cardano',
  'XRP': 'ripple',
  'SOL': 'solana',
  'ZEC': 'zcash',
  'DOT': 'polkadot',
  'DOGE': 'dogecoin',
  'AVAX': 'avalanche-2',
  'LTC': 'litecoin',
  'MATIC': 'matic-network',
  'LINK': 'chainlink',
  'ALGO': 'algorand',
  'VET': 'vechain',
  'ICP': 'internet-computer',
  'FIL': 'filecoin',
  'TRX': 'tron',
  'ETC': 'ethereum-classic',
  'XLM': 'stellar',
  'THETA': 'theta-token',
  'FTM': 'fantom',
  'HBAR': 'hedera-hashgraph',
  'NEAR': 'near',
  'FLOW': 'flow',
  'MANA': 'decentraland',
  'SAND': 'the-sandbox',
  'AXS': 'axie-infinity',
  'CHZ': 'chiliz',
  'ENJ': 'enjincoin',
  'BAT': 'basic-attention-token',
  'GRT': 'the-graph',
  'LRC': 'loopring'
};

function getCoinGeckoId(symbol: string): string {
  const upperSymbol = symbol.toUpperCase();
  const coinId = SYMBOL_TO_ID[upperSymbol] || upperSymbol.toLowerCase();

  console.log(`Using CoinGecko ID: ${coinId} for symbol: ${upperSymbol}`);

  return coinId;
}

async function redrawChart(priceData: PricePoint[], symbol: string, period: string, terminalWidth: number, terminalHeight: number, minPrice?: number, maxPrice?: number, currentPrice?: number, changePercent?: number, useCandles: boolean = false, candleInterval: number = 5, marketData?: any): Promise<string> {
  let prices = priceData.map(point => point.price);

  const maxDataPoints = Math.max(15, Math.floor(terminalWidth / 1.5));
  if (prices.length > maxDataPoints) {
    const step = Math.floor(prices.length / maxDataPoints);
    prices = prices.filter((_, index) => index % step === 0).slice(0, maxDataPoints);
  }

  const config = {
    height: 15,
    format: (x: number, i: number) => x.toFixed(2),
    colors: [(asciichart as any).blue]
  };

  let chart: string;
  if (useCandles) {
    const candles: CandleData[] = [];

    const intervalSeconds = candleInterval * 60;
    let currentCandleStart = Math.floor(priceData[0].timestamp / intervalSeconds) * intervalSeconds;
    let currentPrices: number[] = [];

    for (const point of priceData) {
      const candleTime = Math.floor(point.timestamp / intervalSeconds) * intervalSeconds;

      if (candleTime !== currentCandleStart && currentPrices.length > 0) {
        candles.push({
          open: currentPrices[0],
          high: Math.max(...currentPrices),
          low: Math.min(...currentPrices),
          close: currentPrices[currentPrices.length - 1],
          timestamp: currentCandleStart
        });

        currentCandleStart = candleTime;
        currentPrices = [point.price];
      } else {
        currentPrices.push(point.price);
      }
    }

    if (currentPrices.length > 0) {
      candles.push({
        open: currentPrices[0],
        high: Math.max(...currentPrices),
        low: Math.min(...currentPrices),
        close: currentPrices[currentPrices.length - 1],
        timestamp: currentCandleStart
      });
    }

    const candleChart = new CandlestickChart({
      width: terminalWidth,
      height: Math.max(10, terminalHeight - 8),
      bullishColor: '\x1b[32m',
      bearishColor: '\x1b[31m',
      wickColor: '\x1b[36m'
    });
    candleChart.setCandles(candles);
    chart = candleChart.render();
  } else {
    chart = (asciichart as any).plot(prices, config);
  }

  const finalMinPrice = minPrice ?? Math.min(...prices);
  const finalMaxPrice = maxPrice ?? Math.max(...prices);
  const finalCurrentPrice = currentPrice ?? prices[prices.length - 1];
  const finalChangePercent = changePercent ?? ((prices[prices.length - 1] - prices[0]) / prices[0]) * 100;

  let output = '';
  output += chalk.bold(`${symbol.toUpperCase()} Statistics`) + '\n';
  output += chalk.gray(`Range: $${finalMinPrice.toFixed(2)} - $${finalMaxPrice.toFixed(2)}`) + '\n';
  output += chalk.yellow(`Current: $${finalCurrentPrice.toFixed(2)}`) + '\n';
  const changeColor = finalChangePercent >= 0 ? chalk.green : chalk.red;
  output += changeColor(`Change: ${finalChangePercent >= 0 ? '+' : ''}${finalChangePercent.toFixed(2)}%`) + '\n';

  if (marketData) {
    output += '\n';
    if (marketData.market_cap) {
      const marketCap = (marketData.market_cap / 1e9).toFixed(2) + 'B';
      output += chalk.gray(`Market Cap: $${marketCap}`) + '\n';
    }
    if (marketData.total_volume) {
      const volume = (marketData.total_volume / 1e6).toFixed(2) + 'M';
      output += chalk.gray(`24h Volume: $${volume}`) + '\n';
    }
    if (marketData.market_cap_rank) {
      output += chalk.gray(`Rank: #${marketData.market_cap_rank}`) + '\n';
    }
  }

  output += '\n';

  output += chart;

  return output;
}


export async function chartCommand(symbol: string, options: { period: string; currency: string; line?: boolean; interval?: string }) {
  const spinner = ora(`Fetching chart data for ${symbol.toUpperCase()}...`).start();

  try {
    const normalizedSymbol = symbol.toUpperCase();
    const { period } = options;
    const coingeckoApiKey = cdpClient.getCoinGeckoApiKey();

    const supportedPeriods = ['1h', '2h', '4h', '6h', '24h', '7d', '30d'];
    if (!supportedPeriods.includes(period)) {
      console.error(chalk.red(`Error: Unsupported period '${period}'. Supported periods: ${supportedPeriods.join(', ')}`));
      process.exit(1);
    }

    const coinId = getCoinGeckoId(normalizedSymbol);
    const headers: any = {};
    if (coingeckoApiKey) {
      headers['x-cg-demo-api-key'] = coingeckoApiKey;
    }

    let response;
    if (['1h', '2h', '4h', '6h'].includes(period)) {
      const now = Math.floor(Date.now() / 1000);
      const hours = parseInt(period.replace('h', ''));
      const hoursAgo = now - (hours * 60 * 60);
      response = await axios.get(
        `https://api.coingecko.com/api/v3/coins/${coinId}/market_chart/range?vs_currency=usd&from=${hoursAgo}&to=${now}`,
        { headers }
      );
    } else {
      let days: number;
      switch (period) {
        case '24h':
          days = 1;
          break;
        case '7d':
          days = 7;
          break;
        case '30d':
          days = 30;
          break;
        default:
          days = 1;
      }

      response = await axios.get(
        `https://api.coingecko.com/api/v3/coins/${coinId}/market_chart?vs_currency=usd&days=${days}`,
        { headers }
      );
    }

    const data = response.data.prices as [number, number][];
    const priceData = data.map(([timestamp, price]) => ({
      timestamp: Math.floor(timestamp / 1000),
      price
    }));

    if (priceData.length === 0) {
      throw new Error(`No chart data available for ${normalizedSymbol}.`);
    }

    if (priceData.length === 0) {
      throw new Error(`No chart data available for ${normalizedSymbol}`);
    }

    spinner.stop();

    const allPrices = priceData.map(point => point.price);
    const minPrice = Math.min(...allPrices);
    const maxPrice = Math.max(...allPrices);
    const currentPrice = allPrices[allPrices.length - 1];
    const changePercent = ((currentPrice - allPrices[0]) / allPrices[0]) * 100;

    const terminalWidth = process.stdout.columns || 100;
    const terminalHeight = process.stdout.rows || 20;
    const useCandles = !options.line;

    let defaultInterval = '5m';
    if (['24h', '7d', '30d'].includes(period)) {
      defaultInterval = '15m';
    }
    const candleInterval = parseInterval(options.interval || defaultInterval);

    let marketData = null;
    try {
      const marketResponse = await axios.get(
        `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${coinId}&order=market_cap_desc&per_page=1&page=1&sparkline=false&price_change_percentage=24h`,
        { headers }
      );
      marketData = marketResponse.data[0];
    } catch (error) {
    }

    console.clear();
    process.stdout.write('\x1b[?25l');

    const drawFullscreenChart = async () => {
      const chartOutput = await redrawChart(priceData, normalizedSymbol, period, process.stdout.columns || 100, process.stdout.rows || 20, minPrice, maxPrice, currentPrice, changePercent, useCandles, candleInterval, marketData);
      process.stdout.write('\x1b[H\x1b[2J');
      console.log(chartOutput);
    };

    await drawFullscreenChart();

    let lastWidth = process.stdout.columns || 100;
    let lastHeight = process.stdout.rows || 20;
    process.stdout.on('resize', async () => {
      const newWidth = process.stdout.columns || 100;
      const newHeight = process.stdout.rows || 20;

      if (newWidth !== lastWidth || newHeight !== lastHeight) {
        lastWidth = newWidth;
        lastHeight = newHeight;
        await drawFullscreenChart();
      }
    });

    const cleanup = () => {
      process.stdout.write('\x1b[?25h');
      console.clear();
      process.exit(0);
    };

    if (process.stdin.setRawMode && process.stdin.isTTY) {
      process.stdin.setRawMode(true);
      process.stdin.resume();
      process.stdin.on('data', (key) => {
        if (key[0] === 3 || key[0] === 113 || key[0] === 81 || key[0] === 27 || key[0] === 13) {
          cleanup();
        }
      });
    }

    process.on('SIGINT', cleanup);
    process.on('SIGTERM', cleanup);

  } catch (error) {
    spinner.stop();
    console.error(chalk.red('Error:'), error instanceof Error ? error.message : 'Unknown error occurred');
    process.exit(1);
  }
}

