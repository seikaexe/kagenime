export default function KageLoader({label='Sedang memuat anime'}:{label?:string}) {
    return <div className="kg-loader" role="status" aria-live="polite">
        <img width="82" height="82" alt="" src="/cid.webp"/>
        <strong>{label}</strong>
        <img className="kg-progress" width="128" height="14" alt="" src="/kagenime-loading.gif"/>
    </div>
}
