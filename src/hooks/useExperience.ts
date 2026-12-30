import {useEffect,useState} from 'react'
import {useAuth} from '../context/AuthContext'
import {deviceScore,listenScore} from '../services/experience'
import type {Score} from '../utils/watchExperience'

export function useExperience(){
    const {user:{uid},server,social,loggedIn}=useAuth()
    const [score,setScore]=useState<Score>(()=>server?{xp:0,minutes:0}:deviceScore(uid))
    useEffect(()=>{
        let live=true
        const receive=(value:Score)=>{if(live)setScore(value)}
        const off=listenScore(uid,receive)
        if(server&&loggedIn)void social<Score>({action:'profile',target:uid}).then(receive).catch(()=>{})
        else receive(deviceScore(uid))
        return ()=>{live=false;off()}
    },[server,social,uid,loggedIn])
    return score
}
