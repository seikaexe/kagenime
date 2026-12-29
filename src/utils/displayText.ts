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
    const skip='script,style,noscript,code,pre,kbd,samp,input,textarea,svg,[contenteditable],[data-verbatim],.vjs-text-track-display'
    const attrs=['title','aria-label','placeholder','alt']
    const clean=(node:Node)=>{
        const element=node.nodeType===Node.TEXT_NODE?node.parentElement:node as Element
        if(!element?.closest || element.closest(skip))return
        if(node.nodeType===Node.TEXT_NODE){
            const original=node.nodeValue||''
            const next=displayText(original)
            if(next!==original)node.nodeValue=next
        }else if(node instanceof HTMLElement){
            for(const name of attrs){
                const v=node.getAttribute(name)
                if(v && v!==displayText(v))node.setAttribute(name,displayText(v))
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
    return ()=>observer.disconnect()
}
