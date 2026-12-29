import {language,translate} from './language.ts'
// Keep machine-readable values intact. Only normalize the rendered copy.
export function displayText(value:string) {
    if (!value.includes('.')) return value
    return value.replace(/\S+/gu, token=>{
        if(!token.endsWith('.') || /^(?:https?:|www\.|mailto:|@|\/)/i.test(token) ||
           token.includes('@') || /^(?:[a-z]\.){2,}$/i.test(token)) return token
        return token.replace(/\.{2,}$/u,'…').replace(/\.$/u,'')
    })
}

export function installTextPolicy(root:HTMLElement){
    let lang=language()
    document.documentElement.lang=lang
    const localize=(s:string)=>translate(displayText(s),lang)
    const skip='script,style,noscript,code,pre,kbd,samp,input,textarea,option,svg,[contenteditable],[data-verbatim],.vjs-text-track-display'
    const attrs=['title','aria-label','placeholder','alt']
    const clean=(node:Node)=>{
        const element=node.nodeType===Node.TEXT_NODE?node.parentElement:node as Element
        if(!element?.closest || element.closest(skip))return
        if(node.nodeType===Node.TEXT_NODE){
            const original=node.nodeValue||''
            const next=localize(original)
            if(next!==original)node.nodeValue=next
        }else if(node instanceof HTMLElement){
            for(const name of attrs){
                const v=node.getAttribute(name)
                if(v && v!==localize(v))node.setAttribute(name,localize(v))
            }
        }
    }
    function apply(node:Node){
        clean(node)
        if(node.nodeType!==Node.ELEMENT_NODE)return
        const it=document.createTreeWalker(node,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT)
        while(it.nextNode())clean(it.currentNode)
    }
    apply(root)
    const observer=new MutationObserver(records=>{
        for(const m of records){
            if(m.type==='childList')m.addedNodes.forEach(apply)
            else clean(m.target)
        }
    })
    observer.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:attrs})
    const refresh=()=>{
        if(lang===language())return
        lang=language()
        document.documentElement.lang=lang
        apply(root)
    }
    window.addEventListener('kagenime-language',refresh)
    return ()=>{observer.disconnect();window.removeEventListener('kagenime-language',refresh)}
}
