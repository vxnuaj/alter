import axios from 'axios';
import chalk from 'chalk';
import ora from 'ora';
import Table from 'cli-table3';

interface PriceData {
  symbol: string;
  price: number;
  change24h?: number;
  changePercent24h?: number;
  volume24h?: number;
  marketCap?: number;
}

interface CoinbasePriceResponse {
  data: {
    rates: { [key: string]: string };
  };
}

interface CoinGeckoPriceResponse {
  [key: string]: {
    usd: number;
    usd_24h_change?: number;
    usd_24h_vol?: number;
    usd_market_cap?: number;
  };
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
  'LRC': 'loopring',
  'REP': 'augur',
  'ANT': 'aragon',
  'STORJ': 'storj'
};

function getCoinGeckoId(symbol: string): string {
  const upperSymbol = symbol.toUpperCase();
  return SYMBOL_TO_ID[upperSymbol] || symbol.toLowerCase();
}

import { cdpClient } from '../services/cdpClient';

export async function priceCommand(symbol: string, options: { currency: string }) {
  const spinner = ora(`Fetching price for ${symbol.toUpperCase()}...`).start();

  try {
    const normalizedSymbol = symbol.toUpperCase();
    const coingeckoApiKey = cdpClient.getCoinGeckoApiKey();

    const coinId = getCoinGeckoId(normalizedSymbol);
    const headers: any = {};
    if (coingeckoApiKey) {
      headers['x-cg-demo-api-key'] = coingeckoApiKey;
    }

    const response = await axios.get<CoinGeckoPriceResponse>(
      `https://api.coingecko.com/api/v3/simple/price?ids=${coinId}&vs_currencies=usd&include_24hr_change=true&include_24hr_vol=true&include_market_cap=true`,
      { headers }
    );

    const data = response.data[coinId];
    if (!data) {
      throw new Error(`Coin ${normalizedSymbol} not found. Please check the symbol.`);
    }

    const priceData = {
      symbol: normalizedSymbol,
      price: data.usd,
      changePercent24h: data.usd_24h_change,
      volume24h: data.usd_24h_vol,
      marketCap: data.usd_market_cap
    };

    if (!priceData) {
      throw new Error(`No price data available for ${normalizedSymbol}. Please check the symbol and try again.`);
    }

    spinner.stop();

    const table = new Table({
      head: [chalk.cyan('Symbol'), chalk.cyan('Price (USD)'), chalk.cyan('24h Change'), chalk.cyan('24h Volume'), chalk.cyan('Market Cap')],
      colWidths: [12, 15, 15, 15, 18]
    });

    const changeColor = priceData.changePercent24h && priceData.changePercent24h >= 0 ? chalk.green : chalk.red;
    const changeSymbol = priceData.changePercent24h && priceData.changePercent24h >= 0 ? '+' : '';

    table.push([
      chalk.bold(priceData.symbol),
      chalk.yellow(`$${priceData.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 8 })}`),
      priceData.changePercent24h !== undefined ? changeColor(`${changeSymbol}${priceData.changePercent24h.toFixed(2)}%`) : chalk.gray('N/A'),
      priceData.volume24h ? chalk.blue(`$${priceData.volume24h.toLocaleString()}`) : chalk.gray('N/A'),
      priceData.marketCap ? chalk.blue(`$${priceData.marketCap.toLocaleString()}`) : chalk.gray('N/A')
    ]);

    console.log(table.toString());

  } catch (error) {
    spinner.stop();
    console.error(chalk.red('Error:'), error instanceof Error ? error.message : 'Unknown error occurred');
    process.exit(1);
  }
}
