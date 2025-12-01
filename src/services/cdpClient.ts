import axios, { AxiosInstance } from 'axios';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

interface CDPConfig {
  apiKey?: string;
  apiSecret?: string;
  coingeckoApiKey?: string;
  baseUrl: string;
}

class CDPClient {
  private client: AxiosInstance;
  private config: CDPConfig;

  constructor() {
    this.config = this.loadConfig();
    this.client = axios.create({
      baseURL: this.config.baseUrl,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.client.interceptors.request.use((config) => {
      if (this.config.apiKey && this.config.apiSecret) {
        const timestamp = Math.floor(Date.now() / 1000).toString();
        const method = config.method?.toUpperCase() || 'GET';
        const url = config.url || '';
        const body = config.data ? JSON.stringify(config.data) : '';

        const message = timestamp + method + url + body;
        const signature = crypto
          .createHmac('sha256', this.config.apiSecret)
          .update(message)
          .digest('hex');

        config.headers['CB-ACCESS-KEY'] = this.config.apiKey;
        config.headers['CB-ACCESS-SIGN'] = signature;
        config.headers['CB-ACCESS-TIMESTAMP'] = timestamp;
      }

      return config;
    });
  }

  private loadConfig(): CDPConfig {
    const config: CDPConfig = {
      baseUrl: 'https://api.developer.coinbase.com/v2',
    };

    config.apiKey = process.env.COINBASE_API_KEY;
    config.apiSecret = process.env.COINBASE_API_SECRET;
    config.coingeckoApiKey = process.env.COINGECKO_API_KEY;

    const configDir = path.join(os.homedir(), '.coin-viewer');
    const configFile = path.join(configDir, 'config.json');

    try {
      if (fs.existsSync(configFile)) {
        const fileConfig = JSON.parse(fs.readFileSync(configFile, 'utf8'));
        config.apiKey = config.apiKey || fileConfig.coinbaseApiKey;
        config.apiSecret = config.apiSecret || fileConfig.coinbaseApiSecret;
        config.coingeckoApiKey = config.coingeckoApiKey || fileConfig.coingeckoApiKey;
      }
    } catch (error) {
    }

    return config;
  }

  hasCredentials(): boolean {
    return !!(this.config.apiKey && this.config.apiSecret);
  }

  getCoinGeckoApiKey(): string | undefined {
    return this.config.coingeckoApiKey;
  }

  async query(sql: string): Promise<any> {
    if (!this.hasCredentials()) {
      throw new Error('CDP API credentials not found. Please set COINBASE_API_KEY and COINBASE_API_SECRET environment variables or use the config command.');
    }

    try {
      const response = await this.client.post('/sql', { query: sql });
      return response.data;
    } catch (error: any) {
      if (error.response?.status === 401) {
        throw new Error('CDP API authentication failed. Please check your API credentials.');
      }
      if (error.response?.status === 429) {
        throw new Error('CDP API rate limit exceeded. Please try again later.');
      }
      throw new Error(`CDP API error: ${error.response?.data?.message || error.message}`);
    }
  }

  async getTokenPrice(symbol: string): Promise<{
    price: number;
    volume24h?: number;
    marketCap?: number;
    change24h?: number;
  }> {
    const tokenMappings: { [key: string]: { address: string; network: string } } = {
      'ETH': { address: '0x0000000000000000000000000000000000000000', network: 'ethereum' }, // Native ETH
      'BTC': { address: '0x0000000000000000000000000000000000000000', network: 'bitcoin' }, // Native BTC
      'USDC': { address: '0xa0b86a33e6c2c1e3c8de3e8e5a3e8f1c6c7b2c8e', network: 'ethereum' },
      'USDT': { address: '0xdac17f958d2ee523a2206206994597c13d831ec7', network: 'ethereum' },
      'ADA': { address: '0x0000000000000000000000000000000000000000', network: 'cardano' },
      'SOL': { address: '0x0000000000000000000000000000000000000000', network: 'solana' },
      'DOT': { address: '0x0000000000000000000000000000000000000000', network: 'polkadot' },
      'AVAX': { address: '0x0000000000000000000000000000000000000000', network: 'avalanche' },
      'MATIC': { address: '0x0000000000000000000000000000000000001010', network: 'polygon' },
      'LINK': { address: '0x514910771af9ca656af840dff83e8264ecf986ca', network: 'ethereum' },
    };

    const mapping = tokenMappings[symbol.toUpperCase()];
    if (!mapping) {
      throw new Error(`Token ${symbol} not supported. Supported tokens: ${Object.keys(tokenMappings).join(', ')}`);
    }

    const sql = `
      SELECT
        AVG(price) as current_price,
        SUM(volume) as volume_24h
      FROM token_prices
      WHERE token_address = '${mapping.address}'
        AND network = '${mapping.network}'
        AND timestamp >= NOW() - INTERVAL '24 hours'
      GROUP BY token_address
    `;

    const result = await this.query(sql);

    if (!result.data || result.data.length === 0) {
      throw new Error(`No price data available for ${symbol}`);
    }

    const data = result.data[0];
    return {
      price: parseFloat(data.current_price),
      volume24h: parseFloat(data.volume_24h) || undefined,
    };
  }

  async getHistoricalPrices(symbol: string, hours: number): Promise<Array<{ timestamp: number; price: number }>> {
    const tokenMappings: { [key: string]: { address: string; network: string } } = {
      'ETH': { address: '0x0000000000000000000000000000000000000000', network: 'ethereum' },
      'BTC': { address: '0x0000000000000000000000000000000000000000', network: 'bitcoin' },
      'USDC': { address: '0xa0b86a33e6c2c1e3c8de3e8e5a3e8f1c6c7b2c8e', network: 'ethereum' },
      'USDT': { address: '0xdac17f958d2ee523a2206206994597c13d831ec7', network: 'ethereum' },
      'ADA': { address: '0x0000000000000000000000000000000000000000', network: 'cardano' },
      'SOL': { address: '0x0000000000000000000000000000000000000000', network: 'solana' },
      'DOT': { address: '0x0000000000000000000000000000000000000000', network: 'polkadot' },
      'AVAX': { address: '0x0000000000000000000000000000000000000000', network: 'avalanche' },
      'MATIC': { address: '0x0000000000000000000000000000000000001010', network: 'polygon' },
      'LINK': { address: '0x514910771af9ca656af840dff83e8264ecf986ca', network: 'ethereum' },
    };

    const mapping = tokenMappings[symbol.toUpperCase()];
    if (!mapping) {
      throw new Error(`Token ${symbol} not supported for historical data`);
    }

    const sql = `
      SELECT
        EXTRACT(epoch from timestamp) as timestamp,
        price
      FROM token_prices
      WHERE token_address = '${mapping.address}'
        AND network = '${mapping.network}'
        AND timestamp >= NOW() - INTERVAL '${hours} hours'
      ORDER BY timestamp ASC
    `;

    const result = await this.query(sql);

    if (!result.data) {
      return [];
    }

    return result.data.map((row: any) => ({
      timestamp: parseInt(row.timestamp),
      price: parseFloat(row.price)
    }));
  }
}

export const cdpClient = new CDPClient();
