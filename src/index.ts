#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import { priceCommand } from './commands/price';
import { chartCommand } from './commands/chart';
import { watchCommand } from './commands/watch';
import { configCommand } from './commands/config';

const program = new Command();

program
  .name('alter')
  .description('A CLI tool to view cryptocurrency data using Coinbase CDP API')
  .version('1.0.0');

program
  .command('price <symbol>')
  .description('Get current price for a cryptocurrency')
  .option('-c, --currency <currency>', 'Quote currency (default: USD)', 'USD')
  .action(priceCommand);

program
  .command('chart <symbol>')
  .description('Display candlestick chart for a cryptocurrency')
  .option('-p, --period <period>', 'Time period (1h, 2h, 4h, 6h, 24h, 7d, 30d)', '24h')
  .option('-c, --currency <currency>', 'Quote currency (default: USD)', 'USD')
  .option('--line', 'Display as line chart instead of candlesticks')
  .option('-i, --interval <interval>', 'Candle interval (e.g., 5m, 1h, 30) for candlestick charts (default: 15m for 24h)', '15m')
  .action(chartCommand);

program
  .command('watch <symbol>')
  .description('Watch real-time price updates for a cryptocurrency')
  .option('-c, --currency <currency>', 'Quote currency (default: USD)', 'USD')
  .option('-i, --interval <seconds>', 'Update interval in seconds (default: 5)', '5')
  .action(watchCommand);

program
  .command('config')
  .description('Configure API keys and settings')
  .action(configCommand);

process.on('unhandledRejection', (error) => {
  console.error(chalk.red('Unhandled error:'), error);
  process.exit(1);
});

process.on('uncaughtException', (error) => {
  console.error(chalk.red('Uncaught error:'), error);
  process.exit(1);
});

program.parse();
