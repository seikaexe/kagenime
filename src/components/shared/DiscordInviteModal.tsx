import { androidCall, tauriAndroid } from '../../platform/tauri/android'
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { isNativeMobile, isTauri } from '../../platform/runtime';

const TELEGRAM_INVITE_URL = 'https://t.me/kagenime';

export function TelegramIcon({className}:{className?:string}) {
    return <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M21.9 3.3c-.4-.4-1-.3-1.6-.1L2.5 10.1c-1.2.5-1.2 1.2-.1 1.5l4.5 1.5 10.7-6.7c.5-.3.8-.1.4.3L9.4 14l-.3 4.4c.4 0 .6-.2.9-.5l2.2-2.1 4.6 3.4c.9.5 1.5.3 1.8-.8l3.3-13.9c.1-.5.1-.9 0-1.2Z"/></svg>
}

interface DiscordInviteModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export default function DiscordInviteModal({ isOpen, onClose }: DiscordInviteModalProps) {
    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isOpen, onClose]);

    if (!isOpen || typeof document === 'undefined') return null;

    const handleJoinTelegram = async () => {
        onClose();
        try {
            if(tauriAndroid())return await androidCall('joinTelegram')
            if (isTauri()) {
                const { openUrl } = await import('@tauri-apps/plugin-opener');
                await openUrl(TELEGRAM_INVITE_URL);
                return;
            }
            if (isNativeMobile()) {
                const { Browser } = await import('@capacitor/browser');
                await Browser.open({ url: TELEGRAM_INVITE_URL });
                return;
            }
        } catch (err) {
            console.warn('[DiscordInviteModal] Native open failed, falling back to window.open:', err);
        }
        window.open(TELEGRAM_INVITE_URL, '_blank', 'noopener,noreferrer');
    };

    return createPortal(
        <div
            className="fixed inset-0 z-[2147483630] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm select-none"
            onClick={onClose}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="discord-invite-title"
                onClick={(e) => e.stopPropagation()}
                className="w-[360px] max-w-[calc(100vw-32px)] rounded-[24px] overflow-hidden bg-[#141417] shadow-2xl shadow-black/75 border border-white/[0.08]"
            >
                {/* Top Anime Night Banner */}
                <div className="relative aspect-video w-full overflow-hidden bg-[#141417]">
                    <img
                        src="/telegram.webp"
                        alt="Kagenime Telegram"
                        className="w-full h-full object-cover object-center"
                    />
                    <div
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-32"
                        style={{
                            background:
                                'linear-gradient(to top, #141417 0%, #141417 16%, rgba(20,20,23,0.85) 38%, rgba(20,20,23,0.35) 68%, transparent 100%)',
                        }}
                    />
                </div>

                {/* Body */}
                <div className="relative z-10 px-6 pb-6 -mt-8">
                    <h2
                        id="discord-invite-title"
                        className="text-[22px] font-extrabold tracking-tight text-white"
                    >
                        Komunitas Kagenime
                    </h2>
                    <p className="mt-2 text-[14px] leading-relaxed text-white/70">
                        Ikuti kabar terbaru dan bagikan saranmu di grup Telegram Kagenime
                    </p>

                    <div className="mt-6 grid grid-cols-2 gap-3">
                        <button
                            type="button"
                            onClick={onClose}
                            className="h-11 rounded-full bg-white/[0.12] hover:bg-white/[0.18] active:scale-[0.98] text-white text-sm font-bold transition-all cursor-pointer"
                        >
                            Nanti saja
                        </button>
                        <button
                            type="button"
                            onClick={() => void handleJoinTelegram()}
                            className="h-11 rounded-full bg-white hover:bg-white/90 active:scale-[0.98] text-neutral-950 text-sm font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
                        >
                            <TelegramIcon className="w-4 h-4" />
                            <span>Join Telegram</span>
                        </button>
                    </div>
                </div>
            </div>
        </div>,
        document.body
    );
}
