import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.stockmaster.app',
  appName: 'StockMaster Pro',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  },
  plugins: {
    GoogleAuth: {
      scopes: ['profile', 'email'],
      serverClientId: '627729765959-6i1k22sbvh1fonojlvcol3ftqhvh48po.apps.googleusercontent.com',
      forceCodeForRefreshToken: true,
    },
  },
};

export default config;
