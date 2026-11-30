import {defineConfig} from '@playwright/test';
import {existsSync} from 'node:fs';

const edge='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const port=Number(process.env.NEXORA_TEST_PORT??4177);
const url='http://127.0.0.1:'+port;
export default defineConfig({
  testDir:'tests/browser',fullyParallel:true,workers:2,reporter:'list',
  use:{baseURL:url,headless:true,trace:'retain-on-failure',
    launchOptions: existsSync(edge)?{executablePath:edge}:{},
  },
  webServer:{command:'npm run preview -- --port '+port+' --strictPort',url,reuseExistingServer:false,timeout:30000},
});
