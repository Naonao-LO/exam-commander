import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.study.examcommander',
  appName: '期末复习指挥官',
  webDir: 'dist',
  android: {
    allowMixedContent: true,
    backgroundColor: '#F7F5EF',
  },
};

export default config;
