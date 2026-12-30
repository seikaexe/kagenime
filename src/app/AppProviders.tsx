import {Welcome} from '../components/shared/Welcome'
import {SocialPanel} from '../components/shared/SocialPanel'
import type { ReactNode } from 'react';
import { BrowserRouter, HashRouter } from 'react-router-dom';
import { AnimeProvider } from '../context/AnimeContext';
import { AuthProvider } from '../context/AuthContext';
import { TitleLanguageProvider } from '../context/TitleLanguageContext';
import { isNativeMobile, isTauri } from '../platform/runtime';


export function AppProviders({ children }: { children: ReactNode }) {
    const Router = isNativeMobile() || isTauri() ? HashRouter : BrowserRouter;

    return (
        <Router unstable_useTransitions={isNativeMobile() ? false : undefined}>
            <AuthProvider>
                <Welcome>
                <TitleLanguageProvider>
                    <AnimeProvider>{children}</AnimeProvider>
                </TitleLanguageProvider>
                <SocialPanel/>
                </Welcome>
            </AuthProvider>
        </Router>
    );
}
