type EpisodeHistoryMap = Record<string, Array<number | string>>;

export interface PublicUserProfile {
    admin?:boolean;
    uid: string;
    displayName: string;
    email: string;
    avatar: string | null;
    banner: string | null;
    profileCardBackground: string | null;
    creationTime: string | null;
    watchList: any[];
    readList: any[];
    lnReadList?: any[];
    continueWatching: any[];
    continueReading: any[];
    continueLN?: any[];
    episodeHistory: EpisodeHistoryMap;
    chapterHistory: Record<string, string[]>;
    animeWatchTime: Record<string, number>;
    animeWatchTimeTotalSeconds: number;
    animeGenreCache: Record<string, string[]>;
    animeCompletionCache: Record<string, { title?: string; totalCount?: number; mediaStatus?: string }>;
    mangaCompletionCache: Record<string, { title?: string; totalCount?: number; mediaStatus?: string }>;
    mangaGenreCache: Record<string, string[]>;
    activityHistory: Record<string, number>;
    favoriteAnime: any[];
    favoriteManga: any[];
    favoriteLN?: any[];
    libraryCategories?: {
        anime: Array<{ id: string; name: string; itemIds: string[] }>;
        manga: Array<{ id: string; name: string; itemIds: string[] }>;
        ln: Array<{ id: string; name: string; itemIds: string[] }>;
    };
}

// User search only returns the public identity. Private libraries stay on the owning account.
import {androidCall,tauriAndroid} from '../platform/tauri/android'
async function profiles(query:string,limit:number,uid?:string):Promise<PublicUserProfile[]>{
    const server=localStorage.getItem('kagenime.community')||import.meta.env.VITE_KAGENIME_API
    if(!server || !tauriAndroid())return []
    try{
        const result=await androidCall<{users:PublicUserProfile[]}>('findUsers',{server,query,limit,uid})
        return result.users
    }catch{return []}
}
export const userSearchService = {
    searchUsers: async (query:string,max=12)=>query.trim()?profiles(query.trim(),max):[],
    getDiscoverUsers: async (max=20)=>profiles('',max),
    getUserProfile: async (uid:string)=>(await profiles('',1,uid))[0]??null
}
