interface CandleData {
  open: number;
  high: number;
  low: number;
  close: number;
  timestamp: number;
}

interface ChartConfig {
  width: number;
  height: number;
  bullishColor: string;
  bearishColor: string;
  wickColor: string;
  backgroundColor?: string;
}

class CandlestickChart {
  private config: ChartConfig;
  private candles: CandleData[] = [];
  private minPrice: number = 0;
  private maxPrice: number = 0;
  private priceRange: number = 0;

  constructor(config: Partial<ChartConfig> = {}) {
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
    const maxCandles = Math.floor(this.config.width / 4);
    const candlesToShow = this.candles.slice(-maxCandles);
    return candlesToShow.length * 4;
  }

  private drawCandle(grid: string[][], candle: CandleData, x: number): void {
    const highY = this.priceToY(candle.high);
    const lowY = this.priceToY(candle.low);
    const openY = this.priceToY(candle.open);
    const closeY = this.priceToY(candle.close);

    const isBullish = candle.close > candle.open;
    const bodyColor = isBullish ? this.config.bullishColor : this.config.bearishColor;
    const resetColor = '\x1b[0m';

    
    const wickX = x + 1; 
    for (let y = Math.min(highY, lowY); y <= Math.max(highY, lowY); y++) {
      if (grid[y] && grid[y][wickX]) {
        grid[y][wickX] = `${this.config.wickColor}│${resetColor}`;
      }
    }

    
    const bodyTop = Math.min(openY, closeY);
    const bodyBottom = Math.max(openY, closeY);
    const bodyChar = '█';

    for (let y = bodyTop; y <= bodyBottom; y++) {
      
      for (let dx = 0; dx < 3; dx++) {
        const bodyX = x + dx;
        if (grid[y] && grid[y][bodyX]) {
          grid[y][bodyX] = `${bodyColor}${bodyChar}${resetColor}`;
        }
      }
    }

    
    
  }

  render(): string {
    if (this.candles.length === 0) return 'No data to display';

    const grid = this.createChartGrid();
    const maxCandles = Math.floor(this.config.width / 4); 
    const candlesToShow = this.candles.slice(-maxCandles); 

    candlesToShow.forEach((candle, i) => {
      const x = i * 4; 
      this.drawCandle(grid, candle, x);
    });

    
    const chartWidth = this.getChartWidth();
    return grid.map(row => row.slice(0, chartWidth).join('')).join('\n');
  }

  
  static createSampleData(count: number = 20): CandleData[] {
    const candles: CandleData[] = [];
    let basePrice = 50000;

    for (let i = 0; i < count; i++) {
      const volatility = 0.02; 
      const trend = Math.sin(i * 0.5) * 0.01; 

      const open = basePrice * (1 + trend + (Math.random() - 0.5) * volatility);
      const close = open * (1 + (Math.random() - 0.5) * volatility * 2);
      const high = Math.max(open, close) * (1 + Math.random() * volatility);
      const low = Math.min(open, close) * (1 - Math.random() * volatility);

      candles.push({
        open,
        high,
        low,
        close,
        timestamp: Date.now() + i * 60000 
      });

      basePrice = close; 
    }

    return candles;
  }
}


function demoCandlesticks(): void {
  console.log('🎯 Professional Candlestick Charts - First Pass\n');

  const chart = new CandlestickChart({
    width: 100,
    height: 25,
    bullishColor: '\x1b[32m', 
    bearishColor: '\x1b[31m', 
    wickColor: '\x1b[36m'      
  });

  
  const sampleData = CandlestickChart.createSampleData(30);
  chart.setCandles(sampleData);

  console.log('Sample Candlestick Chart:');
  console.log('█ = Bullish (Green) | ░ = Bearish (Red) | │ = Wicks (Cyan)');
  console.log('─'.repeat(60));
  console.log(chart.render());
  console.log('─'.repeat(60));
  console.log('\nLegend:');
  console.log('• Wicks (│) show high-low range');
  console.log('• Bodies (█/░) show open-close range');
  console.log('• Green = price went up (bullish)');
  console.log('• Red = price went down (bearish)');
  console.log('\nThis is our first pass at professional candlestick design!');
}


export { CandlestickChart, CandleData, ChartConfig };
export default CandlestickChart;


if (require.main === module) {
  demoCandlesticks();
}
