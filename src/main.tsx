import {installTextPolicy} from './utils/displayText';
installTextPolicy(document.body);
import { migrateMobileData } from './platform/tauri/migrate';
import { androidCall, tauriAndroid } from './platform/tauri/android';

async function start() {
    const root = document.getElementById('root')!;
    const migrationNotice = window.setTimeout(() => {
        root.setAttribute('aria-label', 'Memulihkan koleksi');
    }, 800);
    try {
        await migrateMobileData();
    } catch (error) {
        console.error('Library import failed', error);
        root.textContent = 'Gagal menyalin koleksi, data sebelumnya tetap tersimpan';
        const retry = document.createElement('button');
        retry.textContent = 'Retry';
        retry.onclick = () => window.location.reload();
        root.append(retry);
        return;
    } finally {
        window.clearTimeout(migrationNotice);
    }
    await import('./bootstrap');
    if (tauriAndroid()) void androidCall('ready');
}

void start();
