import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.stock.app',
  appName: 'StockMaster Pro',
  webDir: 'dist',
  server: {
    androidScheme: 'https'
  },
  plugins: {
    GoogleAuth: {
      scopes: ['profile', 'email'],
      serverClientId: '627729765959-6i1k22sbvh1fonojlvcol3ftqhvh48po.apps.googleusercontent.com',
      clientId: '627729765959-i5l6edsklkn52lqhhte8drqidggte6eg.apps.googleusercontent.com',
      forceCodeForRefreshToken: true,
    },
  },
};

export default config;
