import os from 'node:os';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function detectLanIp(): string {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    const entries = nets[name] ?? [];
    for (const net of entries) {
      if (net.family === 'IPv4' && !net.internal) {
        if (
          net.address.startsWith('192.168.') ||
          net.address.startsWith('10.') ||
          net.address.startsWith('172.')
        ) {
          return net.address;
        }
      }
    }
  }
  return 'localhost';
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    __LAN_IP__: JSON.stringify(detectLanIp()),
  },
  server: {
    host: true,
    port: 5173,
  },
});
