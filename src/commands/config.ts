import chalk from 'chalk';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { cdpClient } from '../services/cdpClient';

interface Config {
  coinbaseApiKey?: string;
  coinbaseApiSecret?: string;
  coingeckoApiKey?: string;
  defaultCurrency?: string;
}

const CONFIG_DIR = path.join(os.homedir(), '.alter');
const CONFIG_FILE = path.join(CONFIG_DIR, 'config.json');

export function configCommand() {
  console.log(chalk.cyan('Alter Configuration'));
  console.log(chalk.gray('─'.repeat(30)));

  console.log(chalk.bold('\nCurrent Settings:'));

  const hasCoinGeckoKey = !!cdpClient.getCoinGeckoApiKey();
  console.log(`CoinGecko API Key: ${hasCoinGeckoKey ? chalk.green('Configured (High Rate Limits)') : chalk.yellow('Not configured (Free Tier)')}`);

  console.log(chalk.bold('\nConfiguration Options:'));

  if (hasCoinGeckoKey) {
    console.log(chalk.green('✅ CoinGecko API key configured! Full rate limits available.'));
    console.log(chalk.gray('Using high-speed CoinGecko API with no throttling.'));
  } else {
    console.log(chalk.yellow('⚠️  No CoinGecko API key. Using free tier (rate limited).'));
    console.log(chalk.cyan('\nTo remove rate limits, configure CoinGecko API key:'));
    console.log(chalk.gray('1. Get free API key from: https://www.coingecko.com/en/api'));
    console.log(chalk.gray('2. Set environment variable:'));
    console.log(chalk.gray('   export COINGECKO_API_KEY=your_api_key'));
    console.log(chalk.gray('\n3. Or add to config file:'), CONFIG_FILE);
    console.log(chalk.gray('Example config.json:'));
    console.log(chalk.gray(`{
  "coingeckoApiKey": "your_coingecko_key",
  "defaultCurrency": "USD"
}`));
  }

  console.log(chalk.cyan('\nSupported tokens: BTC, ETH, USDT, ADA, SOL, DOT, DOGE, AVAX, MATIC, LINK, and many more!'));
  console.log(chalk.gray('All data powered by CoinGecko - the most reliable crypto data API.'));
}
