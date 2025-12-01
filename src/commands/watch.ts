import axios from 'axios';
import chalk from 'chalk';
import ora from 'ora';
import { cdpClient } from '../services/cdpClient';

interface PriceData {
  symbol: string;
  price: number;
  change24h?: number;
  changePercent24h?: number;
}

const SYMBOL_TO_ID: { [key: string]: string } = {
  'BTC': 'bitcoin',
  'ETH': 'ethereum',
  'USDT': 'tether',
  'BNB': 'binancecoin',
  'ADA': 'cardano',
  'XRP': 'ripple',
  'SOL': 'solana',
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
  return SYMBOL_TO_ID[upperSymbol] || symbol.toLowerCase();
}

export async function watchCommand(symbol: string, options: { currency: string; interval: string }) {
  const normalizedSymbol = symbol.toUpperCase();
  const interval = parseInt(options.interval) * 1000;

  console.log(chalk.cyan(`Watching ${normalizedSymbol} price (updates every ${options.interval}s)`));
  console.log(chalk.gray('Press Ctrl+C to stop\n'));

  let lastPrice: number | null = null;
  let lastChangePercent: number | undefined = undefined;

  const watch = async () => {
    try {
      const coingeckoApiKey = cdpClient.getCoinGeckoApiKey();

      let currentPrice: number;
      let changePercent24h: number | undefined;

      const coinId = getCoinGeckoId(normalizedSymbol);
      const headers: any = {};
      if (coingeckoApiKey) {
        headers['x-cg-demo-api-key'] = coingeckoApiKey;
      }

      const response = await axios.get(
        `https://api.coingecko.com/api/v3/simple/price?ids=${coinId}&vs_currencies=usd&include_24hr_change=true`,
        { headers }
      );

      const data = response.data[coinId];
      if (!data) {
        throw new Error(`No data available for ${normalizedSymbol}`);
      }

      currentPrice = data.usd;
      changePercent24h = data.usd_24h_change;

      process.stdout.write('\r\x1b[K');

      const timestamp = new Date().toLocaleTimeString();
      const dataSource = cdpClient.hasCredentials() ? '[CDP]' : '[Free API]';

      if (lastPrice !== null) {
        const priceChange = currentPrice - lastPrice;
        const priceColor = priceChange >= 0 ? chalk.green : chalk.red;
        const changeSymbol = priceChange >= 0 ? '+' : '-';

        process.stdout.write(
          chalk.gray(`[${timestamp}] ${dataSource} `) +
          chalk.bold(normalizedSymbol) + ' ' +
          chalk.yellow(`$${currentPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 8 })}`) + ' ' +
          priceColor(`${changeSymbol}$${Math.abs(priceChange).toFixed(8)}`) +
          (changePercent24h !== undefined ?
            ' ' + (changePercent24h >= 0 ? chalk.green : chalk.red)(`(${changePercent24h >= 0 ? '+' : ''}${changePercent24h.toFixed(2)}% 24h)`) :
            '')
        );
      } else {
        process.stdout.write(
          chalk.gray(`[${timestamp}] ${dataSource} `) +
          chalk.bold(normalizedSymbol) + ' ' +
          chalk.yellow(`$${currentPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 8 })}`) +
          (changePercent24h !== undefined ?
            ' ' + (changePercent24h >= 0 ? chalk.green : chalk.red)(`(${changePercent24h >= 0 ? '+' : ''}${changePercent24h.toFixed(2)}% 24h)`) :
            '')
        );
      }

      lastPrice = currentPrice;
      lastChangePercent = changePercent24h;

    } catch (error) {
      process.stdout.write('\r\x1b[K');
      process.stdout.write(chalk.red(`Error fetching price data for ${normalizedSymbol}`));
    }
  };

  await watch();

  const intervalId = setInterval(watch, interval);

  process.on('SIGINT', () => {
    console.log(chalk.cyan('\n\nStopped watching. Goodbye!'));
    clearInterval(intervalId);
    process.exit(0);
  });

  process.stdin.resume();
}
