import type { CapacitorConfig } from '@capacitor/cli';

const liveReloadUrl = String(process.env.CAPACITOR_SERVER_URL || '').trim();

const config: CapacitorConfig = {
    appId: 'com.kagenime.app',
    appName: 'Kagenime',
    webDir: 'dist',
    backgroundColor: '#09090b',
    android: {
        allowMixedContent: false,
    },
    ios: {
        contentInset: 'never',
        allowsLinkPreview: false,
    },
    server: {
        androidScheme: 'https',
        cleartext: false,
        ...(liveReloadUrl.startsWith('https://') ? {
            url: liveReloadUrl,
        } : {}),
    },
    plugins: {
        CapacitorHttp: {
            enabled: true,
        },
    },
};

export default config;
